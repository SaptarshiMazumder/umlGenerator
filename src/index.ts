#!/usr/bin/env node
import 'dotenv/config';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { Command } from 'commander';

import { buildApplicationConfig, type ApplicationConfig } from './config/application-config.js';
import { LanguageModelClientFactory } from './infrastructure/language-model-client-factory.js';
import { FileContentReader } from './infrastructure/file-content-reader.js';
import { CodebaseFileListerFactory } from './indexing/codebase-file-lister-factory.js';
import { CodebaseSchemaBuilder } from './indexing/codebase-schema-builder.js';
import { TypeScriptSymbolOutlineExtractor } from './indexing/typescript-symbol-outline-extractor.js';
import { PromptComposer } from './protocol/prompt-composer.js';
import { ModelResponseParser } from './protocol/model-response-parser.js';
import { ContextAccumulator } from './orchestration/context-accumulator.js';
import { TaskOrchestrator, type ProgressReporter } from './orchestration/task-orchestrator.js';
import { PlantUmlExtractor } from './output/plant-uml-extractor.js';

/**
 * CLI entry point. Its only job is HTTP-equivalent boundary work: parse args,
 * build config, wire the object graph, invoke the orchestrator, render output.
 * No business logic lives here.
 */
async function main(): Promise<void> {
  const program = new Command();
  program
    .name('bco')
    .description(
      'Generate a PlantUML (UML) diagram of a codebase. An LLM iteratively requests ' +
        'the files it needs, then emits a .puml document.',
    )
    .argument('<task...>', 'what to diagram, e.g. "a class diagram of the payment module"')
    .option('-r, --root <path>', 'path to the codebase root', process.cwd())
    .option('-o, --out <file>', 'write the .puml here instead of stdout')
    .option('-v, --verbose', 'print per-iteration progress to stderr', false)
    .parse();

  const opts = program.opts<{ root: string; out?: string; verbose: boolean }>();
  const task = program.args.join(' ').trim();
  const rootPath = path.resolve(opts.root);

  await assertDirectory(rootPath);

  const config = buildApplicationConfig({ rootPath, task, verbose: opts.verbose });
  const answer = await runOrchestration(config);

  const result = new PlantUmlExtractor().extract(answer);
  if (!result.wellFormed) {
    process.stderr.write(
      'Warning: model output had no @startuml/@enduml markers; writing it verbatim.\n',
    );
  }
  await emitDiagram(result.puml, opts.out);
}

async function emitDiagram(puml: string, outFile: string | undefined): Promise<void> {
  if (outFile) {
    await fs.writeFile(path.resolve(outFile), `${puml}\n`, 'utf8');
    process.stderr.write(`Wrote diagram to ${path.resolve(outFile)}\n`);
  } else {
    process.stdout.write(`${puml}\n`);
  }
}

async function runOrchestration(config: ApplicationConfig): Promise<string> {
  const reportProgress: ProgressReporter = config.verbose
    ? (message) => process.stderr.write(`${message}\n`)
    : () => {};

  const reader = new FileContentReader(config.rootPath, config.maxFileBytes);
  const { lister, strategy } = await new CodebaseFileListerFactory().create(
    config.rootPath,
    config.maxFiles,
  );
  reportProgress(
    strategy === 'git'
      ? 'File listing: git (respects .gitignore)'
      : 'File listing: filesystem walk (not a git repo; using curated ignore list)',
  );
  const schemaBuilder = new CodebaseSchemaBuilder(
    lister,
    reader,
    [new TypeScriptSymbolOutlineExtractor()],
    config.maxSchemaChars,
  );

  reportProgress(`Using LLM provider: ${config.provider}`);
  const model = new LanguageModelClientFactory().create(config);

  const orchestrator = new TaskOrchestrator(
    model,
    reader,
    new PromptComposer(),
    new ModelResponseParser(),
    new ContextAccumulator(config.maxContextChars),
    {
      task: config.task,
      maxIterations: config.maxIterations,
      maxFilesPerRequest: config.maxFilesPerRequest,
    },
    reportProgress,
  );

  reportProgress(`Indexing codebase at ${config.rootPath} …`);
  const schema = await schemaBuilder.build();

  return orchestrator.run(schema);
}

async function assertDirectory(candidate: string): Promise<void> {
  let stat;
  try {
    stat = await fs.stat(candidate);
  } catch {
    throw new Error(`Codebase root does not exist: ${candidate}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`Codebase root is not a directory: ${candidate}`);
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Error: ${message}\n`);
  process.exitCode = 1;
});
