import {
  assistantMessage,
  userMessage,
  type ConversationMessage,
} from '../domain/conversation-message.js';
import type { PromptComposer } from '../protocol/prompt-composer.js';
import type { TaskOrchestratorOptions } from './taskOrchestrator.js';

export class Conversation {
  readonly system: string;
  private readonly transcript: ConversationMessage[];

  private constructor(system: string, first: ConversationMessage) {
    this.system = system;
    this.transcript = [first];
  }

  static start(composer: PromptComposer, options: TaskOrchestratorOptions, schema: string): Conversation {
    const system = composer.systemPrompt(options.maxFilesPerRequest);
    const first = userMessage(composer.initialUserMessage(schema, options.task));
    return new Conversation(system, first);
  }

  get messages(): readonly ConversationMessage[] {
    return this.transcript;
  }

  addAssistant(text: string): void {
    this.transcript.push(assistantMessage(text));
  }

  addUser(text: string): void {
    this.transcript.push(userMessage(text));
  }
}
