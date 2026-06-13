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
      'You are a software architecture agent. Your job is to produce a UML diagram in',
      'PlantUML syntax for a codebase you cannot see directly.',
      '',
      'You are given a SCHEMA: the file tree plus the top-level symbols of each file.',
      'You request the files you need; an orchestrator reads them and returns their contents.',
      'You repeat until you understand the structure, then you emit the diagram.',
      '',
      'You MUST reply with exactly ONE JSON object and nothing else — no prose, no',
      'markdown, no code fences. The object is one of these two shapes:',
      '',
      '1) Request files (only paths that appear in the schema):',
      '   {"action": "request_files", "reasoning": "<why you need them>", "files": ["path/a.ts", "path/b.ts"]}',
      '',
      '2) Emit the final diagram (when you understand enough):',
      '   {"action": "answer", "answer": "@startuml\\n...\\n@enduml"}',
      '',
      'Rules:',
      `- Request at most ${maxFilesPerRequest} files per turn; prefer the most relevant first.`,
      '- Only request paths that exist in the schema. Do not invent paths.',
      '- Do not request a file you have already been given.',
      '- Prefer emitting the diagram once you understand the structure; do not request files endlessly.',
      '- The "answer" must be ONE valid PlantUML document: it starts with @startuml and',
      '  ends with @enduml, with no commentary outside the diagram.',
      '- Pick the diagram type that fits the request: a class diagram for code structure,',
      '  a component diagram for module/service relationships, a sequence diagram for a flow.',
      '  Default to a class diagram of the relevant types and their relationships.',
      '- Show meaningful relationships (inheritance, composition, dependency, calls) — not',
      '  just disconnected boxes. Use packages to group related types where it helps.',
      '- Base the diagram only on files you were actually shown.',
    ].join('\n');
  }

  initialUserMessage(schema: string, task: string): string {
    return [
      `DIAGRAM REQUEST: ${task}`,
      '',
      'Produce a PlantUML diagram for the request above, exploring the codebase as needed.',
      'Use the schema below to decide which files you need. Reply with a single JSON object.',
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
      `Your previous reply could not be parsed: ${parseError}`,
      'Reply with EXACTLY one JSON object and nothing else — no prose, no code fences.',
      'It must be either {"action":"request_files","reasoning":"...","files":[...]}',
      'or {"action":"answer","answer":"..."}.',
    ].join('\n');
  }
}
