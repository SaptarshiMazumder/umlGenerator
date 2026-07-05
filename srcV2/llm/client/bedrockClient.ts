import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ContentBlock,
  type Message,
} from '@aws-sdk/client-bedrock-runtime';
import type { ChatMessage } from '../messageTranscript.js';
import type { LlmClient } from './llmClient.js';

export class BedrockClient implements LlmClient {
  private readonly client: BedrockRuntimeClient;

  public constructor(
    private readonly modelId: string,
    private readonly maxOutputTokens: number,
    region: string,
  ) {
    this.client = new BedrockRuntimeClient({ region });
  }

  public async ask(system: string, messages: readonly ChatMessage[]): Promise<string> {
    const command = new ConverseCommand({
      modelId: this.modelId,
      system: [{ text: system }],
      messages: messages.map(toConverseMessage),
      inferenceConfig: { maxTokens: this.maxOutputTokens, temperature: 0 },
    });
    const response = await this.client.send(command);
    return extractText(response.output!.message!.content!);
  }
}

function toConverseMessage(message: ChatMessage): Message {
  return { role: message.role, content: [{ text: message.text }] };
}

function extractText(content: ContentBlock[]): string {
  return content.map((block) => ('text' in block ? block.text! : '')).join('').trim();
}
