const MAX_ITERATIONS = 12;
const MAX_FILES_PER_REQUEST = 10;
const MAX_FILES = 5000;
const MAX_FILE_BYTES = 131072;
const MAX_SCHEMA_CHARS = 220000;
const MAX_CONTEXT_CHARS = 150000;
const MAX_OUTPUT_TOKENS = 4096;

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

export function buildApplicationConfig(inputs: RawConfigInputs): ApplicationConfig {
  return {
    rootPath: inputs.rootPath,
    task: inputs.task,
    verbose: inputs.verbose,
    awsRegion: process.env.AWS_REGION!,
    bedrockModelId: process.env.BEDROCK_MODEL_ID!,
    maxIterations: MAX_ITERATIONS,
    maxFilesPerRequest: MAX_FILES_PER_REQUEST,
    maxFiles: MAX_FILES,
    maxFileBytes: MAX_FILE_BYTES,
    maxSchemaChars: MAX_SCHEMA_CHARS,
    maxContextChars: MAX_CONTEXT_CHARS,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  };
}
