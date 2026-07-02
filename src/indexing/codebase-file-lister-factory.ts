import type { CodebaseFileLister } from './codebase-file-lister.js';
import { CodebaseTreeWalker } from './codebase-tree-walker.js';
import { GitTrackedFileLister } from './git-tracked-file-lister.js';

export interface FileListerSelection {
  readonly lister: CodebaseFileLister;
  readonly strategy: 'git' | 'walk';
}

export class CodebaseFileListerFactory {
  async create(rootPath: string, maxFiles: number): Promise<FileListerSelection> {
    if (await GitTrackedFileLister.isGitRepository(rootPath)) {
      return { lister: new GitTrackedFileLister(rootPath, maxFiles), strategy: 'git' };
    }
    return { lister: new CodebaseTreeWalker(rootPath, { maxFiles }), strategy: 'walk' };
  }
}
