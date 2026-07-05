const MAX_ITERATIONS = 12;
const MAX_FILES_PER_REQUEST = 10;
const MAX_FILES = 5000;
const MAX_FILE_BYTES = 131072;
const MAX_SCHEMA_CHARS = 220000;
const MAX_CONTEXT_CHARS = 150000;
const MAX_OUTPUT_TOKENS = 8192;

export interface AppConfig {
  readonly rootPath: string;
  readonly task: string;
  readonly outFile: string | undefined;
  readonly verbose: boolean;
  readonly awsRegion: string;
  readonly bedrockModelId: string;
  readonly openAiApiKey: string;
  readonly openAiModel: string;
  readonly maxIterations: number;
  readonly maxFilesPerRequest: number;
  readonly maxFiles: number;
  readonly maxFileBytes: number;
  readonly maxSchemaChars: number;
  readonly maxContextChars: number;
  readonly maxOutputTokens: number;
}

export interface CliInputs {
  readonly rootPath: string;
  readonly task: string;
  readonly outFile: string | undefined;
  readonly verbose: boolean;
}

export function buildConfig(inputs: CliInputs): AppConfig {
  return {
    rootPath: inputs.rootPath,
    task: inputs.task,
    outFile: inputs.outFile,
    verbose: inputs.verbose,
    awsRegion: process.env.AWS_REGION!,
    bedrockModelId: process.env.BEDROCK_MODEL_ID!,
    openAiApiKey: process.env.OPENAI_API_KEY!,
    openAiModel: process.env.OPENAI_MODEL!,
    maxIterations: MAX_ITERATIONS,
    maxFilesPerRequest: MAX_FILES_PER_REQUEST,
    maxFiles: MAX_FILES,
    maxFileBytes: MAX_FILE_BYTES,
    maxSchemaChars: MAX_SCHEMA_CHARS,
    maxContextChars: MAX_CONTEXT_CHARS,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  };
}
