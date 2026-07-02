import { promises as fs } from 'node:fs';
import path from 'node:path';

export type FileReadResult =
  | { readonly ok: true; readonly content: string; readonly truncated: boolean }
  | { readonly ok: false; readonly error: string };

export class FileContentReader {
  private readonly rootPath: string;
  private readonly maxFileBytes: number;

  constructor(rootPath: string, maxFileBytes: number) {
    this.rootPath = path.resolve(rootPath);
    this.maxFileBytes = maxFileBytes;
  }

  async read(relativePath: string): Promise<FileReadResult> {
    const resolved = this.resolveWithinRoot(relativePath);
    if (resolved === null) {
      return { ok: false, error: 'path escapes the project root and was rejected' };
    }
    let stat;
    try {
      stat = await fs.stat(resolved);
    } catch {
      return { ok: false, error: 'file does not exist' };
    }
    if (!stat.isFile()) {
      return { ok: false, error: 'path is not a regular file' };
    }
    try {
      const buffer = await fs.readFile(resolved);
      const truncated = buffer.byteLength > this.maxFileBytes;
      const slice = truncated ? buffer.subarray(0, this.maxFileBytes) : buffer;
      return { ok: true, content: slice.toString('utf8'), truncated };
    } catch (cause) {
      return { ok: false, error: `could not read file: ${(cause as Error).message}` };
    }
  }

  private resolveWithinRoot(relativePath: string): string | null {
    const resolved = path.resolve(this.rootPath, relativePath);
    const relative = path.relative(this.rootPath, resolved);
    const escapes = relative === '' || relative.startsWith('..') || path.isAbsolute(relative);
    return escapes ? null : resolved;
  }
}
