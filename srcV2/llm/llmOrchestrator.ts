import type { DiagramModel } from "../diagram/diagramModel.js";
import type { LlmClient } from "./client/llmClient.js";
import type { FetchResult, FileFetcher } from "./fileFetcher.js";
import { MessageTranscript } from "./messageTranscript.js";
import type { PromptComposer } from "./prompt/promptComposer.js";
import type { LlmReply, ReplyParser } from "./reply/replyParser.js";

const MAX_CONSECUTIVE_UNPARSEABLE = 3;

export interface LlmOrchestratorOptions {
  readonly task: string;
  readonly maxIterations: number;
  readonly maxFilesPerRequest: number;
}

export class LlmOrchestrator {
  private unparseableStreak = 0;

  public constructor(
    private readonly client: LlmClient,
    private readonly composer: PromptComposer,
    private readonly parser: ReplyParser,
    private readonly fileFetcher: FileFetcher,
    private readonly options: LlmOrchestratorOptions,
    private readonly reportProgress: (message: string) => void,
  ) {}

  public async generateDiagram(schema: string): Promise<DiagramModel> {
    const transcript = this.startTranscript(schema);
    this.unparseableStreak = 0;
    for (let iteration = 1; iteration <= this.options.maxIterations; iteration++) {
      const diagram = await this.runIteration(transcript, iteration);
      if (diagram) {
        return diagram;
      }
    }
    throw new Error(`Reached the ${this.options.maxIterations}-iteration limit without a diagram.`);
  }

  private startTranscript(schema: string): MessageTranscript {
    const system = this.composer.systemPrompt(this.options.maxFilesPerRequest);
    const firstMessage = this.composer.initialUserMessage(schema, this.options.task);
    return new MessageTranscript(system, firstMessage);
  }

  private async runIteration(transcript: MessageTranscript, iteration: number): Promise<DiagramModel | null> {
    this.reportProgress(`Iteration ${iteration}/${this.options.maxIterations}: asking the model…`);
    const raw = await this.client.ask(transcript.system, transcript.history);
    transcript.addModelReply(raw);
    const reply = this.parser.parse(raw);
    return this.actOnModelReply(transcript, reply);
  }

  private async actOnModelReply(transcript: MessageTranscript, reply: LlmReply): Promise<DiagramModel | null> {
    if (reply.kind === "unparseable") {
      return this.recordRepairRequestOrThrow(transcript, reply.error);
    }
    this.unparseableStreak = 0;
    if (reply.kind === "diagram") {
      return this.announceFinishedDiagram(reply.diagram);
    }
    return this.fetchAndContinue(transcript, reply.files);
  }

  private recordRepairRequestOrThrow(transcript: MessageTranscript, error: string): null {
    this.unparseableStreak++;
    this.reportProgress(`  ! unparseable reply (${error})`);
    if (this.unparseableStreak >= MAX_CONSECUTIVE_UNPARSEABLE) {
      throw this.repeatedFailureError();
    }
    const repairMessage = this.composer.repairMessage(error);
    transcript.addUserMessage(repairMessage);
    return null;
  }

  private announceFinishedDiagram(diagram: DiagramModel): DiagramModel {
    const { nodes, relationships } = diagram;
    this.reportProgress(
      `  → model produced the diagram (${nodes.length} nodes, ${relationships.length} relationships).`,
    );
    return diagram;
  }

  private async fetchAndContinue(transcript: MessageTranscript, files: string[]): Promise<null> {
    this.reportProgress(`  → model requested ${files.length} file(s): ${files.join(", ")}`);
    const result = await this.fileFetcher.fetchRequestedFiles(files);
    this.reportFetchResult(result);
    const fileMessage = this.composer.fileResultMessage(result);
    transcript.addUserMessage(fileMessage);
    return null;
  }

  private reportFetchResult(result: FetchResult): void {
    const { provided, failed, duplicates } = result;
    this.reportProgress(`    provided ${provided.length}, failed ${failed.length}, duplicate ${duplicates.length}`);
  }

  private repeatedFailureError(): Error {
    return new Error(`Model produced ${this.unparseableStreak} unparseable replies in a row.`);
  }
}
