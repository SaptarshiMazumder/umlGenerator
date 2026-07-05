import type { FileEntry, FileLister } from './fileLister.js';
import type { FileReader } from './fileReader.js';
import type { SourceFileOutliner } from './sourceFileOutliner.js';

export class SchemaBuilder {
  public constructor(
    private readonly lister: FileLister,
    private readonly reader: FileReader,
    private readonly outliner: SourceFileOutliner,
    private readonly maxChars: number,
  ) {}

  public async build(): Promise<string> {
    const files = await this.lister.list();
    const header = this.composeHeader(files.length);
    const body = await this.composeBody(files, this.maxChars - header.length - 1);
    return `${header}\n${body}`;
  }

  private composeHeader(fileCount: number): string {
    return [
      'CODEBASE SCHEMA',
      `${fileCount} file(s) - the complete repository. Paths are relative to the project root.`,
      'Indented lines under a file are its top-level symbols.',
      '',
    ].join('\n');
  }

  private async composeBody(files: readonly FileEntry[], budget: number): Promise<string> {
    const pathLines = files.map((file) => `${file.relativePath} (${formatSize(file.sizeBytes)})`);
    const pathsTotal = totalLength(pathLines);
    if (pathsTotal > budget) {
      throw new SchemaTooLargeError(files.length, pathsTotal, this.maxChars);
    }
    return this.withOutlines(files, pathLines, budget - pathsTotal);
  }

  private async withOutlines(
    files: readonly FileEntry[],
    pathLines: readonly string[],
    outlineBudget: number,
  ): Promise<string> {
    const lines: string[] = [];
    let remaining = outlineBudget;
    for (let index = 0; index < files.length; index++) {
      lines.push(pathLines[index]);
      remaining = await this.appendOutline(files[index], lines, remaining);
    }
    return lines.join('\n');
  }

  private async appendOutline(file: FileEntry, sink: string[], remaining: number): Promise<number> {
    if (remaining <= 0) {
      return 0;
    }
    const symbols = await this.outlineFor(file);
    return this.appendSymbols(symbols, sink, remaining);
  }

  private appendSymbols(symbols: string[], sink: string[], remaining: number): number {
    let left = remaining;
    for (const symbol of symbols) {
      const line = `    - ${symbol}`;
      if (line.length + 1 > left) {
        return 0;
      }
      sink.push(line);
      left -= line.length + 1;
    }
    return left;
  }

  private async outlineFor(file: FileEntry): Promise<string[]> {
    if (!this.outliner.supports(file.relativePath)) {
      return [];
    }
    const read = await this.reader.read(file.relativePath);
    return read.ok ? this.outliner.outline(file.relativePath, read.content) : [];
  }
}

export class SchemaTooLargeError extends Error {
  public constructor(fileCount: number, pathsChars: number, maxChars: number) {
    super(
      `The repository's file list (${fileCount} files, ~${pathsChars} chars) exceeds the schema ` +
        `budget (${maxChars}). Use a larger-context Bedrock model and raise the limit.`,
    );
    this.name = 'SchemaTooLargeError';
  }
}

function formatSize(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

function totalLength(lines: readonly string[]): number {
  return lines.reduce((sum, line) => sum + line.length + 1, 0);
}
