import type { PromptComposer } from '../../protocol/prompt-composer.js';
import type { FileRequestResult } from '../fileRequestResult.js';

export function buildFollowUpMessage(result: FileRequestResult, composer: PromptComposer): string {
  const parts: string[] = [];
  if (result.provided.length > 0) parts.push(composer.fileContentsMessage(result.provided));
  if (hasProblems(result) || parts.length === 0) {
    parts.push(composer.problemsMessage(result.failed, result.duplicates));
  }
  return parts.join('\n\n');
}

function hasProblems(result: FileRequestResult): boolean {
  return result.failed.length > 0 || result.duplicates.length > 0;
}
