import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const GIT_LS_ARGS = ['ls-files', '--cached', '--others', '--exclude-standard', '-z'];

export interface FileEntry {
  readonly relativePath: string;
  readonly sizeBytes: number;
}

export class FileLister {
  public constructor(
    private readonly rootPath: string,
    private readonly maxFiles: number,
  ) {}

  public async list(): Promise<FileEntry[]> {
    const relativePaths = await this.listTrackedPaths();
    const cappedPaths = relativePaths.slice(0, this.maxFiles);
    const entries = cappedPaths.map((relativePath) => this.statFileEntry(relativePath));
    return Promise.all(entries);
  }

  private async listTrackedPaths(): Promise<string[]> {
    const { stdout } = await execFileAsync('git', GIT_LS_ARGS, {
      cwd: this.rootPath,
      maxBuffer: 64 * 1024 * 1024,
    });
    const paths = stdout.split('\0').filter((entry) => entry.length > 0);
    const uniquePaths = [...new Set(paths)];
    return uniquePaths.sort((a, b) => a.localeCompare(b));
  }

  private async statFileEntry(relativePath: string): Promise<FileEntry> {
    const fullPath = path.join(this.rootPath, relativePath);
    const stat = await fs.stat(fullPath);
    return { relativePath, sizeBytes: stat.size };
  }
}
