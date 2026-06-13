/**
 * ConversationMessage — a provider-agnostic chat message.
 *
 * The orchestration layer speaks in these terms; the Bedrock infrastructure
 * adapter translates them to/from the Converse API wire format. Keeping this
 * abstraction means the orchestrator never imports the AWS SDK.
 */
export type ConversationRole = 'user' | 'assistant';

export interface ConversationMessage {
  readonly role: ConversationRole;
  readonly text: string;
}

export function userMessage(text: string): ConversationMessage {
  return { role: 'user', text };
}

export function assistantMessage(text: string): ConversationMessage {
  return { role: 'assistant', text };
}
