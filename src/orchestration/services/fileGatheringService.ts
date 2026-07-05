import type { FileContentReader, FileReadResult } from '../../infrastructure/file-content-reader.js';
import type { ProvidedFile } from '../../protocol/prompt-composer.js';
import type { ContextAccumulator } from '../contextAccumulator.js';
import type { FileRequestResult } from '../fileRequestResult.js';
import type { ProgressReporter } from '../progressReporter.js';
import { classifyFileOutcome } from '../pipes/fileOutcomeClassifier.js';

export class FileGatheringService {
  constructor(
    private readonly reader: FileContentReader,
    private readonly accumulator: ContextAccumulator,
    private readonly maxFilesPerRequest: number,
    private readonly reportProgress: ProgressReporter,
  ) {}

  async gatherRequestedFiles(requestedPaths: readonly string[]): Promise<FileRequestResult> {
    const cappedPaths = requestedPaths.slice(0, this.maxFilesPerRequest);
    this.reportRequestedPaths(cappedPaths);
    const result: FileRequestResult = { provided: [], failed: [], duplicates: [] };
    for (const path of cappedPaths) await this.gatherOneFileIntoResult(path, result);
    this.reportGatheringOutcome(result);
    return result;
  }

  private async gatherOneFileIntoResult(path: string, result: FileRequestResult): Promise<void> {
    if (this.accumulator.isProvided(path)) {
      result.duplicates.push(path);
      return;
    }
    const read = await this.reader.read(path);
    const outcome = classifyFileOutcome(path, read, this.fileFitsWithinRemainingBudget(read));
    if ('error' in outcome) result.failed.push(outcome);
    else this.recordProvidedFile(result, outcome);
  }

  private fileFitsWithinRemainingBudget(read: FileReadResult): boolean {
    return read.ok && this.accumulator.canFit(read.content.length);
  }

  private recordProvidedFile(result: FileRequestResult, file: ProvidedFile): void {
    this.accumulator.markProvided(file.path, file.content.length);
    result.provided.push(file);
  }

  private reportRequestedPaths(paths: readonly string[]): void {
    this.reportProgress(`  → model requested ${paths.length} file(s): ${paths.join(', ')}`);
  }

  private reportGatheringOutcome(result: FileRequestResult): void {
    const { provided, failed, duplicates } = result;
    this.reportProgress(
      `    provided ${provided.length}, failed ${failed.length}, duplicate ${duplicates.length} (context ~${this.accumulator.usedCharCount} chars)`,
    );
  }
}
