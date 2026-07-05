import { promises as fs } from 'node:fs';
import path from 'node:path';

export type FileReadResult =
  | { readonly ok: true; readonly content: string; readonly truncated: boolean }
  | { readonly ok: false; readonly error: string };

export class FileReader {
  public constructor(
    private readonly rootPath: string,
    private readonly maxFileBytes: number,
  ) {}

  public async read(relativePath: string): Promise<FileReadResult> {
    try {
      const resolvedPath = path.resolve(this.rootPath, relativePath);
      return await this.readCapped(resolvedPath);
    } catch (cause) {
      return { ok: false, error: (cause as Error).message };
    }
  }

  private async readCapped(resolvedPath: string): Promise<FileReadResult> {
    const buffer = await fs.readFile(resolvedPath);
    const truncated = buffer.byteLength > this.maxFileBytes;
    const slice = truncated ? buffer.subarray(0, this.maxFileBytes) : buffer;
    return { ok: true, content: slice.toString('utf8'), truncated };
  }
}
