import type { ConversationMessage } from '../domain/conversation-message.js';
import type { LanguageModelClient } from '../domain/language-model-client.js';

export interface OpenAiModelClientOptions {
  readonly apiKey: string;
  readonly model: string;
  /** Base URL without trailing slash, e.g. https://api.openai.com/v1 */
  readonly baseUrl: string;
  readonly maxOutputTokens: number;
}

interface OpenAiChatMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

interface OpenAiChatResponse {
  readonly choices?: ReadonlyArray<{ readonly message?: { readonly content?: string } }>;
}

/**
 * OpenAiModelClient — LanguageModelClient strategy backed by OpenAI's
 * Chat Completions API, called directly over HTTP (no vendor SDK).
 *
 * Dumb infrastructure: it maps the provider-neutral message shape to the
 * OpenAI wire format, makes the request, and extracts the reply text. It holds
 * no orchestration logic and knows nothing about the JSON protocol.
 */
export class OpenAiModelClient implements LanguageModelClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly endpoint: string;
  private readonly maxOutputTokens: number;

  constructor(options: OpenAiModelClientOptions) {
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.endpoint = `${options.baseUrl}/chat/completions`;
    this.maxOutputTokens = options.maxOutputTokens;
  }

  async complete(system: string, messages: readonly ConversationMessage[]): Promise<string> {
    const body = {
      model: this.model,
      temperature: 0,
      max_tokens: this.maxOutputTokens,
      messages: this.toChatMessages(system, messages),
    };

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`OpenAI request failed (${response.status} ${response.statusText}): ${detail}`);
    }

    const payload = (await response.json()) as OpenAiChatResponse;
    const text = payload.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error('OpenAI returned a response with no text content.');
    }
    return text;
  }

  private toChatMessages(
    system: string,
    messages: readonly ConversationMessage[],
  ): OpenAiChatMessage[] {
    return [
      { role: 'system', content: system },
      ...messages.map((message): OpenAiChatMessage => ({ role: message.role, content: message.text })),
    ];
  }
}
