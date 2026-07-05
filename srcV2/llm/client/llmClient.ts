import type { ChatMessage } from '../messageTranscript.js';

export interface LlmClient {
  ask(system: string, messages: readonly ChatMessage[]): Promise<string>;
}
