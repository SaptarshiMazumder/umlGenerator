export interface CodebaseFileEntry {
  /** Path relative to the codebase root, using forward slashes. */
  readonly relativePath: string;
  readonly sizeBytes: number;
}

/**
 * CodebaseFileLister — the port that produces the set of source files under a
 * root. Implementations decide what counts as "source":
 *   - GitTrackedFileLister: whatever git does not ignore (respects .gitignore).
 *   - CodebaseTreeWalker: a filesystem walk with a curated ignore set (fallback).
 *
 * The schema builder depends on this interface, not a concrete strategy.
 */
export interface CodebaseFileLister {
  list(): Promise<CodebaseFileEntry[]>;
}
