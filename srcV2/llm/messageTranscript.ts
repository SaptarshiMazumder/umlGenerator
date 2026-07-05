export type MessageRole = 'user' | 'assistant';

export interface ChatMessage {
  readonly role: MessageRole;
  readonly text: string;
}

export class MessageTranscript {
  private readonly messages: ChatMessage[] = [];

  public constructor(
    public readonly system: string,
    firstUserMessage: string,
  ) {
    this.messages.push({ role: 'user', text: firstUserMessage });
  }

  public get history(): readonly ChatMessage[] {
    return this.messages;
  }

  public addModelReply(text: string): void {
    this.messages.push({ role: 'assistant', text });
  }

  public addUserMessage(text: string): void {
    this.messages.push({ role: 'user', text });
  }
}
