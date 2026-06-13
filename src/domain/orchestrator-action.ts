/**
 * OrchestratorAction — the closed set of actions the model may take each turn.
 *
 * This is the protocol contract, expressed as a pure discriminated union with
 * no dependencies. The model emits exactly one of these (as JSON); the
 * orchestrator dispatches on `action`.
 */

/** The model wants to see the contents of one or more files before continuing. */
export interface RequestFilesAction {
  readonly action: 'request_files';
  /** Why these files are needed — useful for logging and debugging. */
  readonly reasoning: string;
  /** Repository-relative paths drawn from the codebase schema. */
  readonly files: readonly string[];
}

/** The model has enough context and is delivering the final answer. */
export interface AnswerAction {
  readonly action: 'answer';
  /** The final response to the user's task. */
  readonly answer: string;
}

export type OrchestratorAction = RequestFilesAction | AnswerAction;

export function isRequestFilesAction(action: OrchestratorAction): action is RequestFilesAction {
  return action.action === 'request_files';
}

export function isAnswerAction(action: OrchestratorAction): action is AnswerAction {
  return action.action === 'answer';
}
