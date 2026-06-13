/**
 * ApplicationConfig — immutable, validated runtime configuration.
 *
 * One concern: turn raw inputs (env vars + CLI args) into a single typed,
 * validated config object. Nothing else in the system reads `process.env`.
 *
 * The LLM provider is selectable (strategy pattern): only the active
 * provider's settings are validated, so an OpenAI user need not set Bedrock
 * vars and vice-versa.
 */
export type LlmProvider = 'openai' | 'bedrock';

export interface OpenAiSettings {
  readonly apiKey: string;
  readonly model: string;
  readonly baseUrl: string;
}

export interface BedrockSettings {
  readonly region: string;
  readonly modelId: string;
}

export interface ApplicationConfig {
  /** Absolute path to the root of the codebase being explored. */
  readonly rootPath: string;
  /** The task/question to accomplish (e.g. "explain the payment module"). */
  readonly task: string;

  readonly provider: LlmProvider;
  /** Populated only when provider === 'openai'. */
  readonly openai: OpenAiSettings | null;
  /** Populated only when provider === 'bedrock'. */
  readonly bedrock: BedrockSettings | null;

  readonly maxIterations: number;
  readonly maxFilesPerRequest: number;
  /** Hard cap on number of files indexed, to bound very large repos. */
  readonly maxFiles: number;
  readonly maxFileBytes: number;
  /** Upper bound on the schema (first message) size, in characters. */
  readonly maxSchemaChars: number;
  /** Upper bound on accumulated file-content size across the run, in characters. */
  readonly maxContextChars: number;
  readonly maxOutputTokens: number;

  /** When true, emit per-iteration diagnostics to stderr. */
  readonly verbose: boolean;
}

export interface RawConfigInputs {
  readonly rootPath: string;
  readonly task: string;
  readonly verbose: boolean;
}

function readIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer, got: ${raw}`);
  }
  return parsed;
}

function readRequiredEnv(name: string): string {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    throw new Error(`Required environment variable ${name} is not set. See .env.example.`);
  }
  return raw.trim();
}

function readProvider(): LlmProvider {
  const raw = (process.env.LLM_PROVIDER?.trim() || 'openai').toLowerCase();
  if (raw !== 'openai' && raw !== 'bedrock') {
    throw new Error(`LLM_PROVIDER must be 'openai' or 'bedrock', got: ${raw}`);
  }
  return raw;
}

/**
 * Builds the validated config from CLI inputs + the process environment.
 * Throws a descriptive error if anything required is missing or invalid.
 */
export function buildApplicationConfig(inputs: RawConfigInputs): ApplicationConfig {
  const provider = readProvider();

  return {
    rootPath: inputs.rootPath,
    task: inputs.task,
    verbose: inputs.verbose,

    provider,
    openai: provider === 'openai' ? readOpenAiSettings() : null,
    bedrock: provider === 'bedrock' ? readBedrockSettings() : null,

    maxIterations: readIntEnv('BCO_MAX_ITERATIONS', 12),
    maxFilesPerRequest: readIntEnv('BCO_MAX_FILES_PER_REQUEST', 10),
    maxFiles: readIntEnv('BCO_MAX_FILES', 5000),
    maxFileBytes: readIntEnv('BCO_MAX_FILE_BYTES', 131072),
    maxSchemaChars: readIntEnv('BCO_MAX_SCHEMA_CHARS', 220000),
    maxContextChars: readIntEnv('BCO_MAX_CONTEXT_CHARS', 150000),
    maxOutputTokens: readIntEnv('BCO_MAX_OUTPUT_TOKENS', 4096),
  };
}

function readOpenAiSettings(): OpenAiSettings {
  return {
    apiKey: readRequiredEnv('OPENAI_API_KEY'),
    model: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
    baseUrl: (process.env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, ''),
  };
}

function readBedrockSettings(): BedrockSettings {
  return {
    region: process.env.AWS_REGION?.trim() || 'us-east-1',
    modelId: readRequiredEnv('BEDROCK_MODEL_ID'),
  };
}
