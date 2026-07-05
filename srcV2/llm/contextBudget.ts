export class ContextBudget {
  private readonly loadedPaths = new Set<string>();
  private usedChars = 0;

  public constructor(private readonly maxChars: number) {}

  public isAlreadyLoaded(path: string): boolean {
    return this.loadedPaths.has(path);
  }

  public hasRoomFor(chars: number): boolean {
    return this.usedChars + chars <= this.maxChars;
  }

  public record(path: string, chars: number): void {
    this.loadedPaths.add(path);
    this.usedChars += chars;
  }
}
