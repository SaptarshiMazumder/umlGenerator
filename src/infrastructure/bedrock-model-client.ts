import {
  BedrockRuntimeClient,
  ConverseCommand,
  type Message,
  type ContentBlock,
} from '@aws-sdk/client-bedrock-runtime';
import type { ConversationMessage } from '../domain/conversation-message.js';
import type { LanguageModelClient } from '../domain/language-model-client.js';

export interface BedrockModelClientOptions {
  readonly region: string;
  readonly modelId: string;
  readonly maxOutputTokens: number;
}

/**
 * BedrockModelClient — adapts the AWS Bedrock Converse API to the
 * LanguageModelClient port. This is the only file that imports the AWS SDK.
 *
 * Dumb infrastructure: it translates message shapes and makes the call. It
 * holds no orchestration logic and knows nothing about the JSON protocol.
 */
export class BedrockModelClient implements LanguageModelClient {
  private readonly client: BedrockRuntimeClient;
  private readonly modelId: string;
  private readonly maxOutputTokens: number;

  constructor(options: BedrockModelClientOptions) {
    this.client = new BedrockRuntimeClient({ region: options.region });
    this.modelId = options.modelId;
    this.maxOutputTokens = options.maxOutputTokens;
  }

  async complete(system: string, messages: readonly ConversationMessage[]): Promise<string> {
    const command = new ConverseCommand({
      modelId: this.modelId,
      system: [{ text: system }],
      messages: messages.map(this.toConverseMessage),
      inferenceConfig: {
        maxTokens: this.maxOutputTokens,
        temperature: 0,
      },
    });

    const response = await this.client.send(command);
    return this.extractText(response.output?.message);
  }

  private toConverseMessage(message: ConversationMessage): Message {
    return {
      role: message.role,
      content: [{ text: message.text }],
    };
  }

  private extractText(message: Message | undefined): string {
    if (!message?.content) {
      throw new Error('Bedrock returned an empty response (no message content).');
    }
    const text = message.content
      .map((block: ContentBlock) => ('text' in block ? block.text ?? '' : ''))
      .join('')
      .trim();
    if (text === '') {
      throw new Error('Bedrock returned a response with no text content.');
    }
    return text;
  }
}
