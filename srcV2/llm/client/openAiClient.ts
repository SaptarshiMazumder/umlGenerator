import type { ChatMessage } from '../messageTranscript.js';
import type { LlmClient } from './llmClient.js';

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

interface OpenAiChatMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

interface OpenAiRequestBody {
  readonly model: string;
  readonly temperature: number;
  readonly max_tokens: number;
  readonly response_format: { readonly type: 'json_object' };
  readonly messages: OpenAiChatMessage[];
}

interface OpenAiResponse {
  readonly choices: { readonly message: { readonly content: string } }[];
}

export class OpenAiClient implements LlmClient {
  public constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly maxOutputTokens: number,
  ) {}

  public async ask(system: string, messages: readonly ChatMessage[]): Promise<string> {
    const requestBody = this.buildRequestBody(system, messages);
    const options = this.postOptions(requestBody);
    const response = await fetch(OPENAI_URL, options);
    const payload = (await response.json()) as OpenAiResponse;
    return extractText(payload);
  }

  private buildRequestBody(system: string, messages: readonly ChatMessage[]): OpenAiRequestBody {
    const chatMessages = toChatMessages(system, messages);
    return {
      model: this.model,
      temperature: 0,
      max_tokens: this.maxOutputTokens,
      response_format: { type: 'json_object' },
      messages: chatMessages,
    };
  }

  private postOptions(requestBody: OpenAiRequestBody): RequestInit {
    const serialized = JSON.stringify(requestBody);
    return {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
      body: serialized,
    };
  }
}

function toChatMessages(system: string, messages: readonly ChatMessage[]): OpenAiChatMessage[] {
  const systemMessage: OpenAiChatMessage = { role: 'system', content: system };
  const priorMessages = messages.map((message) => ({ role: message.role, content: message.text }));
  return [systemMessage, ...priorMessages];
}

function extractText(payload: OpenAiResponse): string {
  const content = payload.choices[0].message.content;
  return content.trim();
}
