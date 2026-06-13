import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { CodebaseFileEntry, CodebaseFileLister } from './codebase-file-lister.js';

const execFileAsync = promisify(execFile);

/**
 * GitTrackedFileLister — lists the files git does NOT ignore, by delegating to
 * `git ls-files`. This respects .gitignore exactly (including nested gitignore
 * files, negations, and the user's global excludes) because git's own matcher
 * does the work — we never reimplement gitignore semantics.
 *
 *   --cached            tracked files
 *   --others            untracked files (e.g. new source not yet committed)
 *   --exclude-standard  apply .gitignore / .git/info/exclude / global excludes
 *   -z                  NUL-delimited (safe for paths with spaces/newlines)
 */
export class GitTrackedFileLister implements CodebaseFileLister {
  constructor(
    private readonly rootPath: string,
    private readonly maxFiles: number,
  ) {}

  async list(): Promise<CodebaseFileEntry[]> {
    const { stdout } = await execFileAsync(
      'git',
      ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
      { cwd: this.rootPath, maxBuffer: 64 * 1024 * 1024 },
    );

    const relativePaths = Array.from(new Set(stdout.split('\0').filter((p) => p.length > 0))).sort(
      (a, b) => a.localeCompare(b),
    );

    const entries: CodebaseFileEntry[] = [];
    for (const relativePath of relativePaths) {
      if (entries.length >= this.maxFiles) break;
      try {
        const stat = await fs.stat(path.join(this.rootPath, relativePath));
        if (stat.isFile()) {
          entries.push({ relativePath, sizeBytes: stat.size });
        }
      } catch {
        // Tracked-but-deleted on disk — skip it.
      }
    }
    return entries;
  }

  /** Whether `rootPath` is inside a git work tree (so this lister is usable). */
  static async isGitRepository(rootPath: string): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync('git', ['rev-parse', '--is-inside-work-tree'], {
        cwd: rootPath,
      });
      return stdout.trim() === 'true';
    } catch {
      return false;
    }
  }
}
