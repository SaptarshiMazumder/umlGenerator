import type { DiagramModel } from '../../domain/diagram-model.js';
import { isAnswerAction, type RequestFilesAction } from '../../domain/orchestrator-action.js';
import type { ParseResult } from '../../protocol/model-response-parser.js';

export type ReplyDecision =
  | { readonly kind: 'repair'; readonly error: string }
  | { readonly kind: 'answer'; readonly diagram: DiagramModel }
  | { readonly kind: 'requestFiles'; readonly action: RequestFilesAction };

export class ReplyInterpreter {
  interpret(parsed: ParseResult): ReplyDecision {
    if (!parsed.ok) return { kind: 'repair', error: parsed.error };
    if (isAnswerAction(parsed.action)) return { kind: 'answer', diagram: parsed.action.diagram };
    return { kind: 'requestFiles', action: parsed.action };
  }
}
