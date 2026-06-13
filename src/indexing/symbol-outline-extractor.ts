/**
 * SymbolOutlineExtractor — pluggable extraction of top-level symbols from a
 * source file, used to enrich the codebase schema beyond bare filenames.
 *
 * Implementations are language-specific (the TypeScript/JS one is provided).
 * The schema builder depends on this interface, so adding Python/Go later is
 * a new implementation, not a change to existing code (OCP).
 */
export interface SymbolOutlineExtractor {
  /** Whether this extractor can handle the given file. */
  supports(relativePath: string): boolean;
  /**
   * Returns a short list of human-readable symbol descriptors
   * (e.g. "class ChargeService", "function refund"). Returns an empty array
   * for files it cannot meaningfully parse.
   */
  extract(relativePath: string, content: string): string[];
}
