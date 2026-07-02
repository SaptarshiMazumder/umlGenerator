import {
  assistantMessage,
  userMessage,
  type ConversationMessage,
} from '../domain/conversation-message.js';
import type { LanguageModelClient } from '../domain/language-model-client.js';
import type { DiagramModel } from '../domain/diagram-model.js';
import { isAnswerAction, type RequestFilesAction } from '../domain/orchestrator-action.js';
import type { FileContentReader } from '../infrastructure/file-content-reader.js';
import type {
  FailedFile,
  PromptComposer,
  ProvidedFile,
} from '../protocol/prompt-composer.js';
import type { ModelResponseParser } from '../protocol/model-response-parser.js';
import type { ContextAccumulator } from './context-accumulator.js';

export type ProgressReporter = (message: string) => void;

export interface TaskOrchestratorOptions {
  readonly task: string;
  readonly maxIterations: number;
  readonly maxFilesPerRequest: number;
}

const MAX_CONSECUTIVE_PARSE_FAILURES = 3;

/**
 * TaskOrchestrator — drives the request-files / answer loop.
 *
 * It orchestrates the collaborators (model, reader, composer, parser,
 * accumulator) and owns the loop's safety invariants: iteration cap, parse
 * repair with its own cap, path dedupe, and budget enforcement. It reaches
 * into no infrastructure directly — only through injected abstractions.
 */
export class TaskOrchestrator {
  constructor(
    private readonly model: LanguageModelClient,
    private readonly reader: FileContentReader,
    private readonly composer: PromptComposer,
    private readonly parser: ModelResponseParser,
    private readonly accumulator: ContextAccumulator,
    private readonly options: TaskOrchestratorOptions,
    private readonly reportProgress: ProgressReporter,
  ) {}

  /** Runs the loop against the prepared schema and returns the diagram model. */
  async run(schema: string): Promise<DiagramModel> {
    const system = this.composer.systemPrompt(this.options.maxFilesPerRequest);
    const messages: ConversationMessage[] = [
      userMessage(this.composer.initialUserMessage(schema, this.options.task)),
    ];

    let consecutiveParseFailures = 0;

    for (let iteration = 1; iteration <= this.options.maxIterations; iteration++) {
      this.reportProgress(`Iteration ${iteration}/${this.options.maxIterations}: asking the model…`);
      const raw = await this.model.complete(system, messages);
      messages.push(assistantMessage(raw));

      const parsed = this.parser.parse(raw);
      if (!parsed.ok) {
        consecutiveParseFailures++;
        this.reportProgress(`  ! unparseable reply (${parsed.error})`);
        if (consecutiveParseFailures >= MAX_CONSECUTIVE_PARSE_FAILURES) {
          throw new Error(
            `Model failed to produce valid protocol JSON ${consecutiveParseFailures} times in a row.`,
          );
        }
        messages.push(userMessage(this.composer.repairMessage(parsed.error)));
        continue;
      }
      consecutiveParseFailures = 0;

      if (isAnswerAction(parsed.action)) {
        const { nodes, relationships } = parsed.action.diagram;
        this.reportProgress(
          `  → model produced the diagram (${nodes.length} nodes, ${relationships.length} relationships).`,
        );
        return parsed.action.diagram;
      }

      const followUp = await this.handleFileRequest(parsed.action);
      messages.push(userMessage(followUp));
    }

    throw new Error(
      `Reached the ${this.options.maxIterations}-iteration limit without a final answer.`,
    );
  }

  /** Reads the requested files (with dedupe + budget) and builds the reply. */
  private async handleFileRequest(action: RequestFilesAction): Promise<string> {
    const requested = action.files.slice(0, this.options.maxFilesPerRequest);
    this.reportProgress(`  → model requested ${requested.length} file(s): ${requested.join(', ')}`);

    const provided: ProvidedFile[] = [];
    const failed: FailedFile[] = [];
    const duplicates: string[] = [];

    for (const path of requested) {
      if (this.accumulator.isProvided(path)) {
        duplicates.push(path);
        continue;
      }
      const read = await this.reader.read(path);
      if (!read.ok) {
        failed.push({ path, error: read.error });
        continue;
      }
      if (!this.accumulator.canFit(read.content.length)) {
        failed.push({ path, error: 'context budget exceeded; cannot include this file' });
        continue;
      }
      this.accumulator.markProvided(path, read.content.length);
      provided.push({ path, content: read.content, truncated: read.truncated });
    }

    this.reportProgress(
      `    provided ${provided.length}, failed ${failed.length}, duplicate ${duplicates.length}` +
        ` (context ~${this.accumulator.usedCharCount} chars)`,
    );

    const parts: string[] = [];
    if (provided.length > 0) {
      parts.push(this.composer.fileContentsMessage(provided));
    }
    if (failed.length > 0 || duplicates.length > 0) {
      parts.push(this.composer.problemsMessage(failed, duplicates));
    }
    if (parts.length === 0) {
      // Nothing usable came back at all — nudge the model to proceed.
      parts.push(this.composer.problemsMessage(failed, duplicates));
    }
    return parts.join('\n\n');
  }
}
