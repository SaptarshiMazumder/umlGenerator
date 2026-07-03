#!/usr/bin/env node
import 'dotenv/config';
import path from 'node:path';
import { Command } from 'commander';
import { buildApplicationConfig, type RawConfigInputs } from './config/application-config.js';
import { runOrchestration } from './orchestration/orchestrationRunner.js';
import { MermaidRenderer } from './output/mermaid-renderer.js';
import { writeDiagram } from './output/diagramWriter.js';

const DESCRIPTION =
  'Generate a Mermaid class diagram of a codebase. An LLM iteratively requests ' +
  'the files it needs and returns a structured model, which is rendered to Mermaid.';
const TASK_HELP = 'what to diagram, e.g. "a class diagram of the payment module"';

interface CliOptions {
  readonly root: string;
  readonly out?: string;
  readonly verbose: boolean;
}

interface CliInputs extends RawConfigInputs {
  readonly out?: string;
}

async function main(): Promise<void> {
  const cli = parseCommandLine();
  const config = buildApplicationConfig(cli);
  const diagram = await runOrchestration(config);
  const mermaid = new MermaidRenderer().render(diagram);
  await writeDiagram(mermaid, cli.out);
}

function parseCommandLine(): CliInputs {
  const program = buildCommand();
  program.parse();
  const opts = program.opts<CliOptions>();
  return toCliInputs(opts, program.args);
}

function buildCommand(): Command {
  return new Command()
    .name('bco')
    .description(DESCRIPTION)
    .argument('<task...>', TASK_HELP)
    .option('-r, --root <path>', 'path to the codebase root', process.cwd())
    .option('-o, --out <file>', 'write the .mmd here instead of stdout')
    .option('-v, --verbose', 'print per-iteration progress to stderr', false);
}

function toCliInputs(opts: CliOptions, args: string[]): CliInputs {
  return {
    rootPath: path.resolve(opts.root),
    task: args.join(' ').trim(),
    verbose: opts.verbose,
    out: opts.out,
  };
}

main();
