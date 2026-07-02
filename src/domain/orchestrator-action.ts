import type { DiagramModel } from './diagram-model.js';

export interface RequestFilesAction {
  readonly action: 'request_files';
  readonly reasoning: string;
  readonly files: readonly string[];
}

export interface AnswerAction {
  readonly action: 'answer';
  readonly diagram: DiagramModel;
}

export type OrchestratorAction = RequestFilesAction | AnswerAction;

export function isRequestFilesAction(action: OrchestratorAction): action is RequestFilesAction {
  return action.action === 'request_files';
}

export function isAnswerAction(action: OrchestratorAction): action is AnswerAction {
  return action.action === 'answer';
}
