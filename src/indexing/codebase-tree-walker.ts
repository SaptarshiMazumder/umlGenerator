import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { CodebaseFileEntry, CodebaseFileLister } from './codebase-file-lister.js';

export interface TreeWalkerOptions {
  readonly ignoredDirectories: ReadonlySet<string>;
  readonly maxFiles: number;
}

const DEFAULT_IGNORED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.turbo',
  'coverage',
  '.cache',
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
  'vendor',
  'target',
  '.gradle',
  '.git',
  '.hg',
  '.svn',
  '.idea',
  '.vscode',
]);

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
