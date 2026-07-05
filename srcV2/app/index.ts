#!/usr/bin/env node
import "dotenv/config";
import path from "node:path";
import { promises as fs } from "node:fs";
import { Command } from "commander";
import { buildConfig, type AppConfig, type CliInputs } from "../config/config.js";
import { FileReader } from "../codebase/fileReader.js";
import { FileLister } from "../codebase/fileLister.js";
import { SourceFileOutliner } from "../codebase/sourceFileOutliner.js";
import { SchemaBuilder } from "../codebase/schemaBuilder.js";
import { BedrockClient } from "../llm/client/bedrockClient.js";
import { OpenAiClient } from "../llm/client/openAiClient.js";
import { PromptComposer } from "../llm/prompt/promptComposer.js";
import { ReplyParser } from "../llm/reply/replyParser.js";
import { ContextBudget } from "../llm/contextBudget.js";
import { FileFetcher } from "../llm/fileFetcher.js";
import { LlmOrchestrator } from "../llm/llmOrchestrator.js";
import { MermaidRenderer } from "../diagram/mermaidRenderer.js";

async function main(): Promise<void> {
  const config = buildConfig(parseArguments());
  const schema = await buildSchema(config);
  const diagram = await buildOrchestrator(config).generateDiagram(schema);
  const mermaid = new MermaidRenderer().render(diagram);
  await writeDiagram(mermaid, config.outFile);
}

function buildSchema(config: AppConfig): Promise<string> {
  const reader = new FileReader(config.rootPath, config.maxFileBytes);
  const lister = new FileLister(config.rootPath, config.maxFiles);
  const builder = new SchemaBuilder(lister, reader, new SourceFileOutliner(), config.maxSchemaChars);
  return builder.build();
}

function buildOrchestrator(config: AppConfig): LlmOrchestrator {
  // const client = new BedrockClient(config.bedrockModelId, config.maxOutputTokens, config.awsRegion);
  const client = new OpenAiClient(config.openAiApiKey, config.openAiModel, config.maxOutputTokens);
  const options = {
    task: config.task,
    maxIterations: config.maxIterations,
    maxFilesPerRequest: config.maxFilesPerRequest,
  };
  return new LlmOrchestrator(
    client,
    new PromptComposer(),
    new ReplyParser(),
    buildFetcher(config),
    options,
    reporter(config.verbose),
  );
}

function buildFetcher(config: AppConfig): FileFetcher {
  const reader = new FileReader(config.rootPath, config.maxFileBytes);
  const budget = new ContextBudget(config.maxContextChars);
  return new FileFetcher(reader, budget, config.maxFilesPerRequest);
}

function reporter(verbose: boolean): (message: string) => void {
  return verbose ? (message) => process.stderr.write(`${message}\n`) : () => {};
}

function parseArguments(): CliInputs {
  const program = new Command()
    .name("bco")
    .description("Generate a Mermaid class diagram of a codebase using an LLM.")
    .argument("<task...>", 'what to diagram, e.g. "a class diagram of the payment module"')
    .option("-r, --root <path>", "codebase root", process.cwd())
    .option("-o, --out <file>", "write the .mmd here instead of stdout")
    .option("-v, --verbose", "print progress to stderr", false)
    .parse();
  const opts = program.opts<{ root: string; out?: string; verbose: boolean }>();
  return {
    rootPath: path.resolve(opts.root),
    task: program.args.join(" ").trim(),
    outFile: opts.out,
    verbose: opts.verbose,
  };
}

async function writeDiagram(mermaid: string, outFile: string | undefined): Promise<void> {
  if (outFile) {
    const resolved = path.resolve(outFile);
    await fs.writeFile(resolved, `${mermaid}\n`, "utf8");
    process.stderr.write(`Wrote diagram to ${resolved}\n`);
  } else {
    process.stdout.write(`${mermaid}\n`);
  }
}

main();
