import type { DiagramModel } from '../../domain/diagram-model.js';
import type { RequestFilesAction } from '../../domain/orchestrator-action.js';
import type { ModelResponseParser } from '../../protocol/model-response-parser.js';
import type { PromptComposer } from '../../protocol/prompt-composer.js';
import type { Conversation } from '../conversation.js';
import type { ProgressReporter } from '../progressReporter.js';
import { buildFollowUpMessage } from '../pipes/followUpMessage.js';
import type { ReplyInterpreter } from './replyInterpreter.js';
import type { FileGatheringService } from './fileGatheringService.js';

const MAX_CONSECUTIVE_PARSE_FAILURES = 3;

export interface ModelReplyProcessorDeps {
  readonly parser: ModelResponseParser;
  readonly interpreter: ReplyInterpreter;
  readonly gatherer: FileGatheringService;
  readonly composer: PromptComposer;
  readonly reportProgress: ProgressReporter;
}

export class ModelReplyProcessor {
  private readonly parser: ModelResponseParser;
  private readonly interpreter: ReplyInterpreter;
  private readonly gatherer: FileGatheringService;
  private readonly composer: PromptComposer;
  private readonly reportProgress: ProgressReporter;
  private consecutiveParseFailures = 0;

  constructor(deps: ModelReplyProcessorDeps) {
    this.parser = deps.parser;
    this.interpreter = deps.interpreter;
    this.gatherer = deps.gatherer;
    this.composer = deps.composer;
    this.reportProgress = deps.reportProgress;
  }

  async applyReplyAndReturnDiagramWhenComplete(
    reply: string,
    conversation: Conversation,
  ): Promise<DiagramModel | null> {
    const decision = this.interpreter.interpret(this.parser.parse(reply));
    if (decision.kind === 'repair') return this.recordRepairRequestOrThrow(conversation, decision.error);
    this.consecutiveParseFailures = 0;
    if (decision.kind === 'answer') return this.announceAndReturnFinishedDiagram(decision.diagram);
    return this.gatherRequestedFilesIntoConversation(conversation, decision.action);
  }

  private recordRepairRequestOrThrow(conversation: Conversation, parseError: string): null {
    this.consecutiveParseFailures++;
    this.reportProgress(`  ! unparseable reply (${parseError})`);
    if (this.consecutiveParseFailures >= MAX_CONSECUTIVE_PARSE_FAILURES) throw this.buildRepeatedParseFailureError();
    conversation.addUser(this.composer.repairMessage(parseError));
    return null;
  }

  private announceAndReturnFinishedDiagram(diagram: DiagramModel): DiagramModel {
    const { nodes, relationships } = diagram;
    this.reportProgress(
      `  → model produced the diagram (${nodes.length} nodes, ${relationships.length} relationships).`,
    );
    return diagram;
  }

  private async gatherRequestedFilesIntoConversation(
    conversation: Conversation,
    action: RequestFilesAction,
  ): Promise<null> {
    const gathered = await this.gatherer.gatherRequestedFiles(action.files);
    conversation.addUser(buildFollowUpMessage(gathered, this.composer));
    return null;
  }

  private buildRepeatedParseFailureError(): Error {
    return new Error(`Model failed to produce valid protocol JSON ${this.consecutiveParseFailures} times in a row.`);
  }
}
