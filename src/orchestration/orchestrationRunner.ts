import type { ApplicationConfig } from '../config/application-config.js';
import type { DiagramModel } from '../domain/diagram-model.js';
import type { LanguageModelClient } from '../domain/language-model-client.js';
import { BedrockModelClient } from '../infrastructure/bedrock-model-client.js';
import { FileContentReader } from '../infrastructure/file-content-reader.js';
import { GitTrackedFileLister } from '../indexing/git-tracked-file-lister.js';
import { CodebaseSchemaBuilder } from '../indexing/codebase-schema-builder.js';
import { TypeScriptSymbolOutlineExtractor } from '../indexing/typescript-symbol-outline-extractor.js';
import { PromptComposer } from '../protocol/prompt-composer.js';
import { ModelResponseParser } from '../protocol/model-response-parser.js';
import { ContextAccumulator } from './context-accumulator.js';
import {
  TaskOrchestrator,
  type ProgressReporter,
  type TaskOrchestratorOptions,
} from './task-orchestrator.js';

export async function runOrchestration(config: ApplicationConfig): Promise<DiagramModel> {
  const reportProgress = createProgressReporter(config.verbose);
  const reader = new FileContentReader(config.rootPath, config.maxFileBytes);
  const schemaBuilder = createSchemaBuilder(config, reader);
  const orchestrator = createOrchestrator(config, reader, reportProgress);
  reportProgress(`Indexing codebase at ${config.rootPath} …`);
  const schema = await schemaBuilder.build();
  return orchestrator.run(schema);
}

function createProgressReporter(verbose: boolean): ProgressReporter {
  return verbose ? (message) => process.stderr.write(`${message}\n`) : () => {};
}

function createSchemaBuilder(
  config: ApplicationConfig,
  reader: FileContentReader,
): CodebaseSchemaBuilder {
  const lister = new GitTrackedFileLister(config.rootPath, config.maxFiles);
  const extractors = [new TypeScriptSymbolOutlineExtractor()];
  return new CodebaseSchemaBuilder(lister, reader, extractors, config.maxSchemaChars);
}

function createOrchestrator(
  config: ApplicationConfig,
  reader: FileContentReader,
  reportProgress: ProgressReporter,
): TaskOrchestrator {
  const model = createModelClient(config);
  const accumulator = new ContextAccumulator(config.maxContextChars);
  const options = createOrchestratorOptions(config);
  return new TaskOrchestrator(
    model, reader, new PromptComposer(), new ModelResponseParser(),
    accumulator, options, reportProgress,
  );
}

function createModelClient(config: ApplicationConfig): LanguageModelClient {
  return new BedrockModelClient({
    region: config.awsRegion,
    modelId: config.bedrockModelId,
    maxOutputTokens: config.maxOutputTokens,
  });
}

function createOrchestratorOptions(config: ApplicationConfig): TaskOrchestratorOptions {
  return {
    task: config.task,
    maxIterations: config.maxIterations,
    maxFilesPerRequest: config.maxFilesPerRequest,
  };
}
