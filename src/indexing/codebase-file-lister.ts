export interface CodebaseFileEntry {
  readonly relativePath: string;
  readonly sizeBytes: number;
}

export interface CodebaseFileLister {
  list(): Promise<CodebaseFileEntry[]>;
}
