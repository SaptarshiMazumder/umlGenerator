import type { DiagramModel } from '../domain/diagram-model.js';
import type { LanguageModelClient } from '../domain/language-model-client.js';
import type { PromptComposer } from '../protocol/prompt-composer.js';
import { Conversation } from './conversation.js';
import type { ProgressReporter } from './progressReporter.js';
import type { ModelReplyProcessor } from './services/modelReplyProcessor.js';

export interface TaskOrchestratorOptions {
  readonly task: string;
  readonly maxIterations: number;
  readonly maxFilesPerRequest: number;
}

export interface TaskOrchestratorDeps {
  readonly model: LanguageModelClient;
  readonly replyProcessor: ModelReplyProcessor;
  readonly composer: PromptComposer;
  readonly options: TaskOrchestratorOptions;
  readonly reportProgress: ProgressReporter;
}

export class TaskOrchestrator {
  private readonly model: LanguageModelClient;
  private readonly replyProcessor: ModelReplyProcessor;
  private readonly composer: PromptComposer;
  private readonly options: TaskOrchestratorOptions;
  private readonly reportProgress: ProgressReporter;

  constructor(deps: TaskOrchestratorDeps) {
    this.model = deps.model;
    this.replyProcessor = deps.replyProcessor;
    this.composer = deps.composer;
    this.options = deps.options;
    this.reportProgress = deps.reportProgress;
  }

  async generateDiagramFromCodebaseSchema(schema: string): Promise<DiagramModel> {
    const conversation = Conversation.start(this.composer, this.options, schema);
    for (let iteration = 1; iteration <= this.options.maxIterations; iteration++) {
      const reply = await this.askModelForItsNextReply(conversation, iteration);
      const diagram = await this.replyProcessor.applyReplyAndReturnDiagramWhenComplete(reply, conversation);
      if (diagram) return diagram;
    }
    throw this.buildRanOutOfIterationsError();
  }

  private async askModelForItsNextReply(conversation: Conversation, iteration: number): Promise<string> {
    this.reportProgress(`Iteration ${iteration}/${this.options.maxIterations}: asking the model…`);
    const reply = await this.model.complete(conversation.system, conversation.messages);
    conversation.addAssistant(reply);
    return reply;
  }

  private buildRanOutOfIterationsError(): Error {
    return new Error(`Reached the ${this.options.maxIterations}-iteration limit without a final answer.`);
  }
}
