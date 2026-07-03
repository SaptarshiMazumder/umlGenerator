#!/usr/bin/env node
import 'dotenv/config';
import path from 'node:path';
import { Command } from 'commander';
import { buildApplicationConfig } from './config/application-config.js';
import { runOrchestration } from './orchestration/orchestrationRunner.js';
import { MermaidRenderer } from './output/mermaid-renderer.js';
import { writeDiagram } from './output/diagramWriter.js';

async function main(): Promise<void> {
  const program = new Command();
  program
    .name('bco')
    .description(
      'Generate a Mermaid class diagram of a codebase. An LLM iteratively requests ' +
        'the files it needs and returns a structured model, which is rendered to Mermaid.',
    )
    .argument('<task...>', 'what to diagram, e.g. "a class diagram of the payment module"')
    .option('-r, --root <path>', 'path to the codebase root', process.cwd())
    .option('-o, --out <file>', 'write the .mmd here instead of stdout')
    .option('-v, --verbose', 'print per-iteration progress to stderr', false)
    .parse();
  const opts = program.opts<{ root: string; out?: string; verbose: boolean }>();
  const task = program.args.join(' ').trim();
  const rootPath = path.resolve(opts.root);
  const config = buildApplicationConfig({ rootPath, task, verbose: opts.verbose });
  const diagram = await runOrchestration(config);
  const mermaid = new MermaidRenderer().render(diagram);
  await writeDiagram(mermaid, opts.out);
}

main();
