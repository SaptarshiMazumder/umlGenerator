import type { CodebaseFileLister } from './codebase-file-lister.js';
import { CodebaseTreeWalker } from './codebase-tree-walker.js';
import { GitTrackedFileLister } from './git-tracked-file-lister.js';

export interface FileListerSelection {
  readonly lister: CodebaseFileLister;
  /** Which strategy was chosen — for diagnostics. */
  readonly strategy: 'git' | 'walk';
}

/**
 * CodebaseFileListerFactory — picks how to enumerate the codebase.
 *
 * Prefers git (which honors .gitignore exactly) when the root is a git work
 * tree; otherwise falls back to the curated-ignore filesystem walk. This is
 * the single place that decides; nothing downstream knows which is in use.
 */
export class CodebaseFileListerFactory {
  async create(rootPath: string, maxFiles: number): Promise<FileListerSelection> {
    if (await GitTrackedFileLister.isGitRepository(rootPath)) {
      return { lister: new GitTrackedFileLister(rootPath, maxFiles), strategy: 'git' };
    }
    return { lister: new CodebaseTreeWalker(rootPath, { maxFiles }), strategy: 'walk' };
  }
}
