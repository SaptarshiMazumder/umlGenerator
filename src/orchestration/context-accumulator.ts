/**
 * ContextAccumulator — run-scoped bookkeeping for files already delivered to
 * the model and the running character budget.
 *
 * Single concern: answer "have we shown this file?" and "can we afford to show
 * more?". It stores no file contents (the conversation history holds those) —
 * only paths and a char total.
 */
export class ContextAccumulator {
  private readonly providedPaths = new Set<string>();
  private usedChars = 0;
  private readonly maxContextChars: number;

  constructor(maxContextChars: number) {
    this.maxContextChars = maxContextChars;
  }

  isProvided(path: string): boolean {
    return this.providedPaths.has(path);
  }

  /** Whether `additionalChars` of content still fits within the budget. */
  canFit(additionalChars: number): boolean {
    return this.usedChars + additionalChars <= this.maxContextChars;
  }

  /** Records a file as provided and charges its size against the budget. */
  markProvided(path: string, contentChars: number): void {
    this.providedPaths.add(path);
    this.usedChars += contentChars;
  }

  get usedCharCount(): number {
    return this.usedChars;
  }

  get providedCount(): number {
    return this.providedPaths.size;
  }
}
