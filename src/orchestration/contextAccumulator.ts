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

  canFit(additionalChars: number): boolean {
    return this.usedChars + additionalChars <= this.maxContextChars;
  }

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
