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
