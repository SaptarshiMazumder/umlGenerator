import type { FetchResult, ProvidedFile } from '../fileFetcher.js';

export class PromptComposer {
  public systemPrompt(maxFilesPerRequest: number): string {
    return [
      'You are a software architecture agent. You model a codebase as a class diagram and',
      'output it as a STRUCTURED JSON object - never as diagram syntax.',
      '',
      'You are given a SCHEMA: the file tree plus the top-level symbols of each file.',
      'You request the files you need; an orchestrator reads them and returns their contents.',
      'You repeat until you understand the structure, then you emit the diagram model.',
      '',
      'Reply with exactly ONE JSON object and nothing else - no prose, no markdown, no fences.',
      'It is one of these two shapes:',
      '',
      '1) Request files (only paths that appear in the schema):',
      '   {"action": "request_files", "reasoning": "<why>", "files": ["path/a.ts"]}',
      '',
      '2) Emit the diagram model:',
      '   {"action": "answer", "diagram": {',
      '     "title": "<short title>",',
      '     "nodes": [{"name": "PaymentService", "module": "payments", "kind": "class",',
      '                "attributes": ["- gateway: PaymentGateway"],',
      '                "methods": ["+ charge(order: Order): Receipt"]}],',
      '     "relationships": [{"from": "PaymentService", "to": "PaymentGateway",',
      '                        "kind": "dependency", "label": "uses"}]}}',
      '',
      'Rules:',
      `- Request at most ${maxFilesPerRequest} files per turn; most relevant first.`,
      '- Only request paths that exist in the schema; do not invent paths or re-request files.',
      '- "kind" for a node is class/interface/abstract/enum.',
      '- "module" is a short name for the folder/package the class belongs to (e.g. "payments", "modal").',
      '  Every node MUST have a "module"; classes sharing a module are grouped in a colored box.',
      '- "kind" for a relationship is extends/implements/composition/aggregation/association/dependency.',
      '- Every relationship "from" and "to" MUST be a name that appears in "nodes".',
      '- Base the model only on files you were actually shown.',
    ].join('\n');
  }

  public initialUserMessage(schema: string, task: string): string {
    return [
      `DIAGRAM REQUEST: ${task}`,
      '',
      'Model this as a class diagram, exploring the codebase as needed, and return the',
      'structured JSON diagram model. Use the schema below to decide which files you need.',
      '',
      schema,
    ].join('\n');
  }

  public repairMessage(error: string): string {
    return [
      `Your previous reply was invalid: ${error}`,
      'Reply with EXACTLY one JSON object and nothing else - no prose, no code fences.',
      'Either {"action":"request_files","reasoning":"...","files":[...]}',
      'or {"action":"answer","diagram":{"nodes":[...],"relationships":[...]}}.',
    ].join('\n');
  }

  public fileResultMessage(result: FetchResult): string {
    const contents = this.contentsBlock(result.provided);
    const problems = this.problemsBlock(result);
    const parts = [contents, problems].filter((part) => part.length > 0);
    return parts.length > 0 ? parts.join('\n\n') : 'No files were returned. Continue with a single JSON object.';
  }

  private contentsBlock(provided: readonly ProvidedFile[]): string {
    if (provided.length === 0) {
      return '';
    }
    const files = provided.map((file) => `${headerFor(file)}\n${file.content}`);
    return ['Here are the requested files. Reply with a single JSON object.', '', ...files].join('\n\n');
  }

  private problemsBlock(result: FetchResult): string {
    if (!hasProblems(result)) {
      return '';
    }
    const lines = problemLines(result);
    return ['Note on the last request:', ...lines].join('\n');
  }
}

function problemLines(result: FetchResult): string[] {
  const lines: string[] = [];
  for (const file of result.failed) {
    lines.push(`- ${file.path}: ${file.error}`);
  }
  for (const path of result.duplicates) {
    lines.push(`- ${path}: already provided earlier`);
  }
  return lines;
}

function hasProblems(result: FetchResult): boolean {
  return result.failed.length > 0 || result.duplicates.length > 0;
}

function headerFor(file: ProvidedFile): string {
  const suffix = file.truncated ? ' (truncated to fit size limit)' : '';
  return `===== FILE: ${file.path}${suffix} =====`;
}
