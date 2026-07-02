export interface SymbolOutlineExtractor {
  supports(relativePath: string): boolean;
  extract(relativePath: string, content: string): string[];
}
