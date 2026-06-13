import type { FileContentReader } from '../infrastructure/file-content-reader.js';
import type { CodebaseFileEntry, CodebaseFileLister } from './codebase-file-lister.js';
import type { SymbolOutlineExtractor } from './symbol-outline-extractor.js';

/**
 * CodebaseSchemaBuilder — assembles the "schema" string sent to the model:
 * the file tree plus a per-file outline of top-level symbols.
 *
 * It is budget-aware: the schema is the first (and largest fixed) message, so
 * it must fit the model context window. The builder guarantees the output
 * stays within `maxChars` by degrading gracefully:
 *   1. Full (every path + every outline) when it fits.
 *   2. Otherwise every path, with outlines added only while budget remains.
 *   3. Otherwise a truncated path list with an explicit "N files omitted" note.
 *
 * I/O is delegated to the injected reader; symbol parsing to the extractors.
 */
export class CodebaseSchemaBuilder {
  private readonly fileLister: CodebaseFileLister;
  private readonly reader: FileContentReader;
  private readonly extractors: readonly SymbolOutlineExtractor[];
  private readonly maxChars: number;

  constructor(
    fileLister: CodebaseFileLister,
    reader: FileContentReader,
    extractors: readonly SymbolOutlineExtractor[],
    maxChars: number,
  ) {
    this.fileLister = fileLister;
    this.reader = reader;
    this.extractors = extractors;
    this.maxChars = maxChars;
  }

  async build(): Promise<string> {
    const files = await this.fileLister.list();
    const pathLines = files.map((file) => `${file.relativePath} (${formatSize(file.sizeBytes)})`);

    const header = this.composeHeader(files.length);
    const budget = this.maxChars - header.length - 1;

    const pathsTotal = totalLength(pathLines);
    if (pathsTotal > budget) {
      throw new SchemaTooLargeError(files.length, pathsTotal, this.maxChars);
    }

    // Every path fits; spend the remainder on symbol outlines, top-down.
    let outlineBudget = budget - pathsTotal;
    const body: string[] = [];
    for (let i = 0; i < files.length; i++) {
      body.push(pathLines[i]);
      if (outlineBudget <= 0) continue;
      outlineBudget = await this.appendOutline(files[i], body, outlineBudget);
    }

    return `${header}\n${body.join('\n')}`;
  }

  private composeHeader(fileCount: number): string {
    return [
      'CODEBASE SCHEMA',
      `${fileCount} file(s) — the complete repository. Paths are relative to the project root.`,
      'Indented lines under a file are its top-level symbols. Symbol outlines for',
      'some files may be omitted to fit size limits, but every file is listed.',
      '',
    ].join('\n');
  }

  /** Appends as many of a file's symbol lines as fit; returns remaining budget. */
  private async appendOutline(
    file: CodebaseFileEntry,
    sink: string[],
    remaining: number,
  ): Promise<number> {
    const symbols = await this.outlineFor(file);
    let left = remaining;
    for (const symbol of symbols) {
      const line = `    - ${symbol}`;
      if (line.length + 1 > left) return 0;
      sink.push(line);
      left -= line.length + 1;
    }
    return left;
  }

  private async outlineFor(file: CodebaseFileEntry): Promise<string[]> {
    const extractor = this.extractors.find((candidate) => candidate.supports(file.relativePath));
    if (!extractor) return [];

    const result = await this.reader.read(file.relativePath);
    if (!result.ok) return [];

    try {
      return extractor.extract(file.relativePath, result.content);
    } catch {
      // A parse failure on one file must never abort schema construction.
      return [];
    }
  }
}

/**
 * Raised when the bare file list (no outlines) exceeds the schema budget.
 * We never truncate the repo, so this is surfaced to the user instead.
 */
export class SchemaTooLargeError extends Error {
  constructor(fileCount: number, pathsChars: number, maxChars: number) {
    super(
      `The repository's file list (${fileCount} files, ~${pathsChars} chars) exceeds the ` +
        `schema budget (BCO_MAX_SCHEMA_CHARS=${maxChars}). The schema is never truncated, so ` +
        `to index the whole repo use a larger-context model (e.g. set OPENAI_MODEL to a ` +
        `1M-context model) and raise BCO_MAX_SCHEMA_CHARS accordingly.`,
    );
    this.name = 'SchemaTooLargeError';
  }
}

function totalLength(lines: readonly string[]): number {
  return lines.reduce((sum, line) => sum + line.length + 1, 0);
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}
