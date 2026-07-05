import type { FailedFile, ProvidedFile } from '../protocol/prompt-composer.js';

export interface FileRequestResult {
  readonly provided: ProvidedFile[];
  readonly failed: FailedFile[];
  readonly duplicates: string[];
}
