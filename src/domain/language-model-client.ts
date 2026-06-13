import type { ConversationMessage } from './conversation-message.js';

/**
 * LanguageModelClient — the port through which the orchestrator talks to an LLM.
 *
 * Stateless: callers pass the full system prompt and message history every
 * call. The concrete adapter (BedrockModelClient) lives in infrastructure;
 * orchestration depends only on this abstraction.
 */
export interface LanguageModelClient {
  /**
   * Sends the system prompt + conversation and returns the assistant's raw
   * text response. Implementations should throw on transport/API errors.
   */
  complete(system: string, messages: readonly ConversationMessage[]): Promise<string>;
}
