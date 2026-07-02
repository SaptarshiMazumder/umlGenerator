import { z } from 'zod';
import type { OrchestratorAction } from '../domain/orchestrator-action.js';
import { diagramModelSchema } from './diagram-model-schema.js';

export type ParseResult =
  | { readonly ok: true; readonly action: OrchestratorAction }
  | { readonly ok: false; readonly error: string };

const requestFilesSchema = z.object({
  action: z.literal('request_files'),
  reasoning: z.string().default(''),
  files: z.array(z.string().min(1)).min(1),
});

const answerSchema = z.object({
  action: z.literal('answer'),
  diagram: diagramModelSchema,
});

const actionSchema = z.discriminatedUnion('action', [requestFilesSchema, answerSchema]);

/**
 * ModelResponseParser — turns the model's raw text into a typed
 * OrchestratorAction, or a descriptive parse error.
 *
 * This is what makes the hand-rolled JSON protocol survivable: it tolerates
 * markdown fences and surrounding prose by extracting the first balanced JSON
 * object, then validates the shape strictly with zod. Errors are returned as
 * values so the orchestrator can issue a repair turn.
 */
export class ModelResponseParser {
  parse(rawText: string): ParseResult {
    const jsonText = this.extractJsonObject(rawText);
    if (jsonText === null) {
      return { ok: false, error: 'no JSON object was found in the response' };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (cause) {
      return { ok: false, error: `JSON did not parse (${(cause as Error).message})` };
    }

    const validated = actionSchema.safeParse(parsed);
    if (!validated.success) {
      return { ok: false, error: this.describeZodError(validated.error) };
    }
    return { ok: true, action: validated.data };
  }

  /**
   * Extracts the first complete, brace-balanced JSON object from text,
   * ignoring braces that appear inside string literals. Handles responses
   * wrapped in ```json fences or surrounded by stray prose.
   */
  private extractJsonObject(text: string): string | null {
    const start = text.indexOf('{');
    if (start === -1) return null;

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < text.length; i++) {
      const char = text[i];

      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (char === '\\') {
          escaped = true;
        } else if (char === '"') {
          inString = false;
        }
        continue;
      }

      if (char === '"') {
        inString = true;
      } else if (char === '{') {
        depth++;
      } else if (char === '}') {
        depth--;
        if (depth === 0) {
          return text.slice(start, i + 1);
        }
      }
    }
    return null;
  }

  private describeZodError(error: z.ZodError): string {
    return error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
  }
}
