import type { ConversationMessage } from './conversation-message.js';

export interface LanguageModelClient {
  complete(system: string, messages: readonly ConversationMessage[]): Promise<string>;
}
