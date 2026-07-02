export interface ProvidedFile {
  readonly path: string;
  readonly content: string;
  readonly truncated: boolean;
}

export interface FailedFile {
  readonly path: string;
  readonly error: string;
}

/**
 * PromptComposer — pure construction of the prompt text exchanged with the
 * model. No I/O, no parsing. It owns the wording of the JSON protocol and the
 * formatting of file payloads, repair nudges, and dedupe notes.
 */
export class PromptComposer {
  systemPrompt(maxFilesPerRequest: number): string {
    return [
      'You are a software architecture agent. Your job is to model a codebase as a',
      'class diagram and output it as a STRUCTURED JSON object — never as diagram syntax.',
      '',
      'You are given a SCHEMA: the file tree plus the top-level symbols of each file.',
      'You request the files you need; an orchestrator reads them and returns their contents.',
      'You repeat until you understand the structure, then you emit the diagram model.',
      '',
      'You MUST reply with exactly ONE JSON object and nothing else — no prose, no',
      'markdown, no code fences. The object is one of these two shapes:',
      '',
      '1) Request files (only paths that appear in the schema):',
      '   {"action": "request_files", "reasoning": "<why you need them>", "files": ["path/a.ts", "path/b.ts"]}',
      '',
      '2) Emit the diagram model (when you understand enough):',
      '   {"action": "answer", "diagram": {',
      '     "title": "<short title>",',
      '     "nodes": [',
      '       {"name": "PaymentService", "kind": "class",',
      '        "attributes": ["- gateway: PaymentGateway"],',
      '        "methods": ["+ charge(order: Order): Receipt"]}',
      '     ],',
      '     "relationships": [',
      '       {"from": "PaymentService", "to": "PaymentGateway", "kind": "dependency", "label": "uses"}',
      '     ]',
      '   }}',
      '',
      'Rules for requesting files:',
      `- Request at most ${maxFilesPerRequest} files per turn; prefer the most relevant first.`,
      '- Only request paths that exist in the schema. Do not invent paths.',
      '- Do not request a file you have already been given.',
      '- Prefer emitting the diagram once you understand the structure; do not request endlessly.',
      '',
      'Rules for the diagram model:',
      '- "nodes": one per class/interface/enum. "name" is unique and is referenced by relationships.',
      '- "kind": one of "class", "interface", "abstract", "enum".',
      '- "attributes"/"methods": short member strings; you may include visibility (+, -, #).',
      '- "relationships[].kind" is one of:',
      '    "extends"     — from is a subclass of to',
      '    "implements"  — from implements interface to',
      '    "composition" — from owns to (strong)',
      '    "aggregation" — from has to (weak)',
      '    "association" — from references to',
      '    "dependency"  — from uses/depends on to',
      '- Every "from" and "to" MUST be a name that appears in "nodes".',
      '- Show meaningful relationships, not just disconnected boxes.',
      '- Do NOT output PlantUML, Mermaid, or any diagram syntax — only this JSON model.',
      '- Base the model only on files you were actually shown.',
    ].join('\n');
  }

  initialUserMessage(schema: string, task: string): string {
    return [
      `DIAGRAM REQUEST: ${task}`,
      '',
      'Model this as a class diagram, exploring the codebase as needed, and return it as',
      'the structured JSON diagram model. Use the schema below to decide which files you',
      'need. Reply with a single JSON object.',
      '',
      schema,
    ].join('\n');
  }

  fileContentsMessage(files: readonly ProvidedFile[]): string {
    const blocks = files.map((file) => {
      const header = file.truncated
        ? `===== FILE: ${file.path} (truncated to fit size limit) =====`
        : `===== FILE: ${file.path} =====`;
      return `${header}\n${file.content}`;
    });
    return [
      'Here are the requested files. Continue: request more files or give the answer.',
      'Reply with a single JSON object.',
      '',
      ...blocks,
    ].join('\n\n');
  }

  /** Built when some requested paths could not be read or were duplicates. */
  problemsMessage(failed: readonly FailedFile[], alreadyProvided: readonly string[]): string {
    const lines: string[] = [];
    if (failed.length > 0) {
      lines.push('These requested files could not be provided:');
      for (const f of failed) lines.push(`- ${f.path}: ${f.error}`);
    }
    if (alreadyProvided.length > 0) {
      lines.push('These files were already provided earlier (do not request them again):');
      for (const p of alreadyProvided) lines.push(`- ${p}`);
    }
    lines.push('');
    lines.push('Continue with the files you do have. Reply with a single JSON object.');
    return lines.join('\n');
  }

  /** Built when the model's previous reply was not valid protocol JSON. */
  repairMessage(parseError: string): string {
    return [
      `Your previous reply was invalid: ${parseError}`,
      'Reply with EXACTLY one JSON object and nothing else — no prose, no code fences.',
      'It must be either {"action":"request_files","reasoning":"...","files":[...]}',
      'or {"action":"answer","diagram":{"nodes":[...],"relationships":[...]}}.',
      'For the diagram: each node needs a "name" and "kind"; every relationship\'s',
      '"from"/"to" must match a node "name"; "kind" is extends/implements/composition/',
      'aggregation/association/dependency.',
    ].join('\n');
  }
}
