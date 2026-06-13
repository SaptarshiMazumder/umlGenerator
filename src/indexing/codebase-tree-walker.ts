import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { CodebaseFileEntry, CodebaseFileLister } from './codebase-file-lister.js';

export interface TreeWalkerOptions {
  /** Directory names to skip entirely, anywhere in the tree. */
  readonly ignoredDirectories: ReadonlySet<string>;
  /** Hard cap on the number of files returned, to bound very large repos. */
  readonly maxFiles: number;
}

const DEFAULT_IGNORED_DIRECTORIES = new Set([
  // JS/TS
  'node_modules',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.turbo',
  'coverage',
  '.cache',
  // Python virtual environments & caches
  'venv',
  '.venv',
  'env',
  '.env.d',
  'virtualenv',
  '__pycache__',
  '.mypy_cache',
  '.pytest_cache',
  '.tox',
  'site-packages',
  // Other build/dep dirs
  'vendor',
  'target',
  '.gradle',
  // VCS & editor
  '.git',
  '.hg',
  '.svn',
  '.idea',
  '.vscode',
]);

/**
 * CodebaseTreeWalker — produces the flat list of source files under a root via
 * a filesystem walk with a curated ignore set. This is the fallback lister for
 * folders that are not git repositories.
 *
 * Single concern: filesystem traversal with ignore rules and a file cap. It
 * does not read file contents (the schema builder does that selectively).
 */
export class CodebaseTreeWalker implements CodebaseFileLister {
  private readonly rootPath: string;
  private readonly options: TreeWalkerOptions;

  constructor(rootPath: string, options?: Partial<TreeWalkerOptions>) {
    this.rootPath = path.resolve(rootPath);
    this.options = {
      ignoredDirectories: options?.ignoredDirectories ?? DEFAULT_IGNORED_DIRECTORIES,
      maxFiles: options?.maxFiles ?? 5000,
    };
  }

  async list(): Promise<CodebaseFileEntry[]> {
    const entries: CodebaseFileEntry[] = [];
    await this.walkDirectory(this.rootPath, entries);
    entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    return entries;
  }

  private async walkDirectory(absoluteDir: string, sink: CodebaseFileEntry[]): Promise<void> {
    if (sink.length >= this.options.maxFiles) return;

    const dirents = await fs.readdir(absoluteDir, { withFileTypes: true });
    for (const dirent of dirents) {
      if (sink.length >= this.options.maxFiles) return;

      const absolutePath = path.join(absoluteDir, dirent.name);
      if (dirent.isDirectory()) {
        if (this.options.ignoredDirectories.has(dirent.name)) continue;
        await this.walkDirectory(absolutePath, sink);
      } else if (dirent.isFile()) {
        const stat = await fs.stat(absolutePath);
        sink.push({
          relativePath: this.toRelativePath(absolutePath),
          sizeBytes: stat.size,
        });
      }
    }
  }

  private toRelativePath(absolutePath: string): string {
    return path.relative(this.rootPath, absolutePath).split(path.sep).join('/');
  }
}
