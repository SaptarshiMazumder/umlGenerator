export interface ApplicationConfig {
  readonly rootPath: string;
  readonly task: string;
  readonly awsRegion: string;
  readonly bedrockModelId: string;
  readonly maxIterations: number;
  readonly maxFilesPerRequest: number;
  readonly maxFiles: number;
  readonly maxFileBytes: number;
  readonly maxSchemaChars: number;
  readonly maxContextChars: number;
  readonly maxOutputTokens: number;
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

export function buildApplicationConfig(inputs: RawConfigInputs): ApplicationConfig {
  return {
    rootPath: inputs.rootPath,
    task: inputs.task,
    verbose: inputs.verbose,
    awsRegion: process.env.AWS_REGION?.trim() || 'us-east-1',
    bedrockModelId: readRequiredEnv('BEDROCK_MODEL_ID'),
    maxIterations: readIntEnv('BCO_MAX_ITERATIONS', 12),
    maxFilesPerRequest: readIntEnv('BCO_MAX_FILES_PER_REQUEST', 10),
    maxFiles: readIntEnv('BCO_MAX_FILES', 5000),
    maxFileBytes: readIntEnv('BCO_MAX_FILE_BYTES', 131072),
    maxSchemaChars: readIntEnv('BCO_MAX_SCHEMA_CHARS', 220000),
    maxContextChars: readIntEnv('BCO_MAX_CONTEXT_CHARS', 150000),
    maxOutputTokens: readIntEnv('BCO_MAX_OUTPUT_TOKENS', 4096),
  };
}
