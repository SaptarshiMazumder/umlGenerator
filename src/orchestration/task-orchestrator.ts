import {
  assistantMessage,
  userMessage,
  type ConversationMessage,
} from '../domain/conversation-message.js';
import type { LanguageModelClient } from '../domain/language-model-client.js';
import type { DiagramModel } from '../domain/diagram-model.js';
import {
  isAnswerAction,
  type OrchestratorAction,
  type RequestFilesAction,
} from '../domain/orchestrator-action.js';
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

export interface TaskOrchestratorDeps {
  readonly model: LanguageModelClient;
  readonly reader: FileContentReader;
  readonly composer: PromptComposer;
  readonly parser: ModelResponseParser;
  readonly accumulator: ContextAccumulator;
  readonly options: TaskOrchestratorOptions;
  readonly reportProgress: ProgressReporter;
}

interface RunState {
  readonly system: string;
  readonly messages: ConversationMessage[];
  parseFailures: number;
}

interface FileRequestResult {
  readonly provided: ProvidedFile[];
  readonly failed: FailedFile[];
  readonly duplicates: string[];
}

const MAX_CONSECUTIVE_PARSE_FAILURES = 3;
const BUDGET_ERROR = 'context budget exceeded; cannot include this file';

export class TaskOrchestrator {
  private readonly model: LanguageModelClient;
  private readonly reader: FileContentReader;
  private readonly composer: PromptComposer;
  private readonly parser: ModelResponseParser;
  private readonly accumulator: ContextAccumulator;
  private readonly options: TaskOrchestratorOptions;
  private readonly reportProgress: ProgressReporter;

  constructor(deps: TaskOrchestratorDeps) {
    this.model = deps.model;
    this.reader = deps.reader;
    this.composer = deps.composer;
    this.parser = deps.parser;
    this.accumulator = deps.accumulator;
    this.options = deps.options;
    this.reportProgress = deps.reportProgress;
  }

  async run(schema: string): Promise<DiagramModel> {
    const state = this.initState(schema);
    for (let iteration = 1; iteration <= this.options.maxIterations; iteration++) {
      const diagram = await this.runIteration(state, iteration);
      if (diagram) return diagram;
    }
    throw this.iterationLimitError();
  }

  private initState(schema: string): RunState {
    const system = this.composer.systemPrompt(this.options.maxFilesPerRequest);
    const first = userMessage(this.composer.initialUserMessage(schema, this.options.task));
    return { system, messages: [first], parseFailures: 0 };
  }

  private async runIteration(state: RunState, iteration: number): Promise<DiagramModel | null> {
    this.reportIteration(iteration);
    const raw = await this.model.complete(state.system, state.messages);
    state.messages.push(assistantMessage(raw));
    const parsed = this.parser.parse(raw);
    if (!parsed.ok) return this.handleParseFailure(state, parsed.error);
    state.parseFailures = 0;
    return this.handleAction(state, parsed.action);
  }

  private reportIteration(iteration: number): void {
    this.reportProgress(`Iteration ${iteration}/${this.options.maxIterations}: asking the model…`);
  }

  private handleParseFailure(state: RunState, error: string): null {
    state.parseFailures++;
    this.reportProgress(`  ! unparseable reply (${error})`);
    if (state.parseFailures >= MAX_CONSECUTIVE_PARSE_FAILURES) {
      throw this.parseFailureError(state.parseFailures);
    }
    state.messages.push(userMessage(this.composer.repairMessage(error)));
    return null;
  }

  private async handleAction(state: RunState, action: OrchestratorAction): Promise<DiagramModel | null> {
    if (isAnswerAction(action)) return this.finishWithDiagram(action.diagram);
    const followUp = await this.handleFileRequest(action);
    state.messages.push(userMessage(followUp));
    return null;
  }

  private finishWithDiagram(diagram: DiagramModel): DiagramModel {
    const { nodes, relationships } = diagram;
    this.reportProgress(
      `  → model produced the diagram (${nodes.length} nodes, ${relationships.length} relationships).`,
    );
    return diagram;
  }

  private async handleFileRequest(action: RequestFilesAction): Promise<string> {
    const requested = action.files.slice(0, this.options.maxFilesPerRequest);
    this.reportRequested(requested);
    const result = await this.readRequestedFiles(requested);
    this.reportReadResult(result);
    return this.composeFollowUp(result);
  }

  private reportRequested(requested: string[]): void {
    this.reportProgress(`  → model requested ${requested.length} file(s): ${requested.join(', ')}`);
  }

  private async readRequestedFiles(requested: string[]): Promise<FileRequestResult> {
    const result: FileRequestResult = { provided: [], failed: [], duplicates: [] };
    for (const path of requested) await this.readOneFile(path, result);
    return result;
  }

  private async readOneFile(path: string, result: FileRequestResult): Promise<void> {
    if (this.accumulator.isProvided(path)) {
      result.duplicates.push(path);
      return;
    }
    const outcome = await this.readWithinBudget(path);
    if ('error' in outcome) result.failed.push(outcome);
    else result.provided.push(outcome);
  }

  private async readWithinBudget(path: string): Promise<FailedFile | ProvidedFile> {
    const read = await this.reader.read(path);
    if (!read.ok) return { path, error: read.error };
    if (!this.accumulator.canFit(read.content.length)) return { path, error: BUDGET_ERROR };
    this.accumulator.markProvided(path, read.content.length);
    return { path, content: read.content, truncated: read.truncated };
  }

  private reportReadResult(result: FileRequestResult): void {
    const { provided, failed, duplicates } = result;
    this.reportProgress(
      `    provided ${provided.length}, failed ${failed.length}, duplicate ${duplicates.length} (context ~${this.accumulator.usedCharCount} chars)`,
    );
  }

  private composeFollowUp(result: FileRequestResult): string {
    const parts: string[] = [];
    if (result.provided.length > 0) parts.push(this.composer.fileContentsMessage(result.provided));
    if (this.hasProblems(result) || parts.length === 0) {
      parts.push(this.composer.problemsMessage(result.failed, result.duplicates));
    }
    return parts.join('\n\n');
  }

  private hasProblems(result: FileRequestResult): boolean {
    return result.failed.length > 0 || result.duplicates.length > 0;
  }

  private iterationLimitError(): Error {
    return new Error(`Reached the ${this.options.maxIterations}-iteration limit without a final answer.`);
  }

  private parseFailureError(count: number): Error {
    return new Error(`Model failed to produce valid protocol JSON ${count} times in a row.`);
  }
}
