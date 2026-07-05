import type { FileReadResult } from '../../infrastructure/file-content-reader.js';
import type { FailedFile, ProvidedFile } from '../../protocol/prompt-composer.js';

const BUDGET_ERROR = 'context budget exceeded; cannot include this file';

export function classifyFileOutcome(
  path: string,
  read: FileReadResult,
  fitsBudget: boolean,
): FailedFile | ProvidedFile {
  if (!read.ok) return { path, error: read.error };
  if (!fitsBudget) return { path, error: BUDGET_ERROR };
  return { path, content: read.content, truncated: read.truncated };
}
