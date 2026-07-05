import { z } from 'zod';
import { diagramModelSchema, type DiagramModel } from '../../diagram/diagramModel.js';

export type LlmReply =
  | { readonly kind: 'requestFiles'; readonly files: string[] }
  | { readonly kind: 'diagram'; readonly diagram: DiagramModel }
  | { readonly kind: 'unparseable'; readonly error: string };

const requestFilesSchema = z.object({
  action: z.literal('request_files'),
  reasoning: z.string().default(''),
  files: z.array(z.string().min(1)).min(1),
});

const answerSchema = z.object({ action: z.literal('answer'), diagram: diagramModelSchema });
const replySchema = z.discriminatedUnion('action', [requestFilesSchema, answerSchema]);
type ValidReply = z.infer<typeof replySchema>;

export class ReplyParser {
  public parse(raw: string): LlmReply {
    const json = extractJsonObject(raw);
    if (json === null) {
      return { kind: 'unparseable', error: 'no JSON object found in the reply' };
    }
    return this.validate(json);
  }

  private validate(json: string): LlmReply {
    const parsed = parseJson(json);
    if (parsed === undefined) {
      return { kind: 'unparseable', error: 'the reply was not valid JSON' };
    }
    const result = replySchema.safeParse(parsed);
    return result.success ? toLlmReply(result.data) : { kind: 'unparseable', error: describeError(result.error) };
  }
}

function toLlmReply(data: ValidReply): LlmReply {
  return data.action === 'answer'
    ? { kind: 'diagram', diagram: data.diagram }
    : { kind: 'requestFiles', files: data.files };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function describeError(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');
}

interface BraceScan {
  depth: number;
  inString: boolean;
  escaped: boolean;
}

function extractJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) {
    return null;
  }
  const end = findMatchingBrace(text, start);
  return end === -1 ? null : text.slice(start, end + 1);
}

function findMatchingBrace(text: string, start: number): number {
  const scan: BraceScan = { depth: 0, inString: false, escaped: false };
  for (let index = start; index < text.length; index++) {
    consumeChar(scan, text[index]);
    if (!scan.inString && scan.depth === 0) {
      return index;
    }
  }
  return -1;
}

function consumeChar(scan: BraceScan, char: string): void {
  if (scan.inString) {
    consumeStringChar(scan, char);
    return;
  }
  consumeStructuralChar(scan, char);
}

function consumeStructuralChar(scan: BraceScan, char: string): void {
  if (char === '"') {
    scan.inString = true;
  } else if (char === '{') {
    scan.depth++;
  } else if (char === '}') {
    scan.depth--;
  }
}

function consumeStringChar(scan: BraceScan, char: string): void {
  if (scan.escaped) {
    scan.escaped = false;
  } else if (char === '\\') {
    scan.escaped = true;
  } else if (char === '"') {
    scan.inString = false;
  }
}
