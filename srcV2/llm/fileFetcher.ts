import type { FileReadResult, FileReader } from '../codebase/fileReader.js';
import type { ContextBudget } from './contextBudget.js';

export interface ProvidedFile {
  readonly path: string;
  readonly content: string;
  readonly truncated: boolean;
}

export interface FailedFile {
  readonly path: string;
  readonly error: string;
}

export interface FetchResult {
  readonly provided: ProvidedFile[];
  readonly failed: FailedFile[];
  readonly duplicates: string[];
}

type FileOutcome = ProvidedFile | FailedFile;

const BUDGET_ERROR = 'context budget exceeded; cannot include this file';

export class FileFetcher {
  public constructor(
    private readonly reader: FileReader,
    private readonly budget: ContextBudget,
    private readonly maxFilesPerRequest: number,
  ) {}

  public async fetchRequestedFiles(requestedPaths: readonly string[]): Promise<FetchResult> {
    const result: FetchResult = { provided: [], failed: [], duplicates: [] };
    const cappedPaths = requestedPaths.slice(0, this.maxFilesPerRequest);
    for (const path of cappedPaths) {
      await this.fetchOneFileIntoResult(path, result);
    }
    return result;
  }

  private async fetchOneFileIntoResult(path: string, result: FetchResult): Promise<void> {
    if (this.budget.isAlreadyLoaded(path)) {
      result.duplicates.push(path);
      return;
    }
    const read = await this.reader.read(path);
    const outcome = this.resolveFileOutcome(path, read);
    this.recordOutcome(result, outcome);
  }

  private recordOutcome(result: FetchResult, outcome: FileOutcome): void {
    if ('error' in outcome) {
      result.failed.push(outcome);
    } else {
      this.recordProvidedFile(result, outcome);
    }
  }

  private resolveFileOutcome(path: string, read: FileReadResult): FileOutcome {
    if (!read.ok) {
      return { path, error: read.error };
    }
    if (!this.budget.hasRoomFor(read.content.length)) {
      return { path, error: BUDGET_ERROR };
    }
    return { path, content: read.content, truncated: read.truncated };
  }

  private recordProvidedFile(result: FetchResult, file: ProvidedFile): void {
    this.budget.record(file.path, file.content.length);
    result.provided.push(file);
  }
}
