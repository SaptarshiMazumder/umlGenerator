# umlGenerator — Project Handoff

## What this project is

A CLI that generates a **UML class diagram of a codebase** by driving an LLM the
same way Codex / Claude Code work:

1. Build a **schema** of the repo (file tree + top-level symbols of each file).
2. Send the schema to an LLM with a task ("class diagram of the payments module").
3. The LLM **requests files** it wants to see (≤10 per turn).
4. An orchestrator reads those files and **feeds their contents back**.
5. Loop until the LLM emits a final **structured JSON diagram model**.
6. Deterministically **render** that JSON to a Mermaid `classDiagram` (`.mmd`).

Written entirely in **TypeScript / Node**, run with **`tsx`** (no build step).
Two LLM providers behind one interface: **AWS Bedrock (Converse API)** and
**OpenAI (Chat Completions)** — swap by one line in `app/index.ts`.

## IMPORTANT: `srcV2/` is the live code

The real, current implementation is **`srcV2/`**. The old `src/` is dead legacy —
ignore it. Note `package.json` scripts still point at old `src/` (`"dev": "tsx
src/index.ts"`); they are stale. The actual run path is `npx tsx srcV2/app/index.ts`
(see `render.sh`).

## How to run

```bash
# via the helper script (hardcoded ROOT inside it):
./render.sh .                 "class diagram of the whole project"   # . = the ROOT itself
./render.sh payments/stripe   "uml of the stripe module"             # arg1 appended to ROOT

# or directly:
npx tsx srcV2/app/index.ts --root ./someRepo --out umls/out.mmd --verbose "a class diagram of X"
```

- `render.sh` hardcodes `ROOT=.../pc-torrent`, writes to `umls/<basename>.mmd`.
- `.env` (project root, loaded by dotenv from cwd) holds `AWS_REGION`,
  `BEDROCK_MODEL_ID`, `OPENAI_API_KEY`, `OPENAI_MODEL`.
- Provider selection is **manual** in `srcV2/app/index.ts` `buildOrchestrator()`:
  currently **OpenAiClient is active**, BedrockClient line is commented out.
  (When Bedrock is commented, its `import` is unused → harmless strict-tsc warning;
  `tsx` ignores it.)

## Data flow (one pass)

```
app/index.ts  main()
  ├─ buildConfig(parseArguments())            → config/config.ts   (env + constants)
  ├─ buildSchema(config)                      → SchemaBuilder
  │     FileLister.list()  (git ls-files)     → up to MAX_FILES paths
  │     SourceFileOutliner.outline()          → top-level symbols per .ts/.js file
  │     → throws SchemaTooLargeError if paths alone > MAX_SCHEMA_CHARS
  └─ LlmOrchestrator.generateDiagram(schema)  → the agentic loop
        PromptComposer  builds system + messages
        LlmClient.ask() (Bedrock | OpenAI)
        ReplyParser.parse() → requestFiles | diagram | unparseable
          requestFiles → FileFetcher.fetchRequestedFiles() → feed back, loop
          diagram      → return DiagramModel
          unparseable  → repair message (3 strikes → throw)
  → MermaidRenderer.render(model) → .mmd string → writeDiagram()
```

## Module-by-module (all under `srcV2/`)

### `config/config.ts`
`AppConfig` + `buildConfig(CliInputs)`. Constants at top (the tuning knobs):
- `MAX_ITERATIONS = 12` — loop cap.
- `MAX_FILES_PER_REQUEST = 10` — files the **model** may request per turn.
- `MAX_FILES = 5000` — cap on files **indexed** into the schema.
- `MAX_FILE_BYTES = 131072` — per-file read cap (128KB), larger files truncated.
- `MAX_SCHEMA_CHARS = 220000` — schema size budget; over this → `SchemaTooLargeError`.
- `MAX_CONTEXT_CHARS = 150000` — running budget for fetched file contents.
- `MAX_OUTPUT_TOKENS = 8192` — LLM output cap.
- Reads env **directly** (`process.env.AWS_REGION!` etc.) — no defensive checks by design.

### `codebase/fileLister.ts`
Lists repo files via `git ls-files --cached --others --exclude-standard -z`.
- `--exclude-standard` applies `.gitignore` / `.git/info/exclude` / global excludes.
- `--cached` = tracked files (ALWAYS included, even if now gitignored — committed
  `node_modules` leaks in this way). `--others` = untracked-and-not-gitignored.
- Dedups, sorts, `slice(0, maxFiles)`, then `fs.stat`s each for size.
- **Gitignore filtering lives entirely here.** No curated ignore list (deliberately removed).
- Requires the root to be inside a git repo.

### `codebase/fileReader.ts`
`read(relativePath)` → `{ok:true, content, truncated}` or `{ok:false, error}`.
Reads capped at `maxFileBytes`. try/catch is real error handling (ENOENT / hallucinated
paths), not defensive fluff.

### `codebase/sourceFileOutliner.ts`
Uses the **TypeScript compiler API** to extract top-level symbols (class / interface /
function / type / enum / exported const) from `.ts/.tsx/.js/...` files. Feeds the
schema's per-file symbol lines.

### `codebase/schemaBuilder.ts`
Assembles the schema string: header + for each file, `path (size)` then indented
symbols. **`composeBody` throws `SchemaTooLargeError` when the path lines alone exceed
the budget** (`maxSchemaChars − header`). Symbols are added only while budget remains
(paths are mandatory, symbols best-effort). **Never truncates the file list — fails loud.**

### `llm/client/llmClient.ts`
`interface LlmClient { ask(system, messages): Promise<string> }`. The strategy seam.
(An interface is required because TS classes with private members are nominal, so
structural swapping wouldn't work.)

### `llm/client/bedrockClient.ts`
`implements LlmClient` via Bedrock **Converse API** (`ConverseCommand`, temp 0).
Model IDs need cross-region inference-profile prefixes (`us.` / `eu.` / `apac.`).

### `llm/client/openAiClient.ts`
`implements LlmClient` via Chat Completions over `fetch`. Uses **JSON mode**
(`response_format: {type:'json_object'}`, why the prompts say "JSON"), temp 0,
`max_tokens = maxOutputTokens`.

### `llm/messageTranscript.ts`
Holds `system` + the running `user`/`assistant` message array. `addModelReply`,
`addUserMessage`, `history` getter.

### `llm/prompt/promptComposer.ts`
Builds all prompt text: `systemPrompt` (the two allowed JSON reply shapes + rules),
`initialUserMessage` (task + schema), `repairMessage` (on unparseable), and
`fileResultMessage` (fetched contents + notes on failed/duplicate requests).

### `llm/reply/replyParser.ts`
`parse(raw)` → `LlmReply` union: `requestFiles` | `diagram` | `unparseable`.
A brace-matching scanner (`extractJsonObject`/`findMatchingBrace`) pulls the first
balanced `{...}`, then `JSON.parse`, then **zod** `replySchema` (discriminated union on
`action`: `request_files` | `answer`). "not valid JSON" = braces found but parse failed
(truncation / fences).

### `llm/contextBudget.ts`
`ContextBudget`: a Set of loaded paths (dedup) + a running char count vs `maxChars`.
`isAlreadyLoaded`, `hasRoomFor`, `record`. Prevents re-sending files and bounds context.

### `llm/fileFetcher.ts`
`fetchRequestedFiles(paths)` → `FetchResult {provided, failed, duplicates}`.
Per path: already loaded → **duplicate**; read fails (ENOENT / bad path) OR over budget
→ **failed**; else → **provided** (recorded in budget). This is what the verbose logs'
`provided N, failed N, duplicate N` mean.

### `llm/llmOrchestrator.ts`
The agentic loop. `generateDiagram(schema)` loops ≤`maxIterations`:
`runIteration` asks the client, parses, `actOnModelReply` dispatches —
unparseable → `recordRepairRequestOrThrow` (3 in a row → throw),
diagram → return it, requestFiles → `fetchAndContinue` (fetch, append as a user message,
return null = "loop again"). `client: LlmClient` (provider-agnostic).

### `diagram/diagramModel.ts`
The target types + **zod** schemas. `ClassNode {name, module, kind, attributes,
methods}` (`kind`: class|interface|abstract|enum), `Relationship {from, to, kind,
label?}` (`kind`: extends|implements|composition|aggregation|association|dependency),
`DiagramModel {title?, nodes, relationships}`. `module` groups + colors nodes.

### `diagram/mermaidRenderer.ts`
Deterministically renders `DiagramModel` → Mermaid `classDiagram` text:
- `namespace <module> { class ... }` boxes per module.
- `<<interface>>`/`<<abstract>>`/`<<enumeration>>` annotations + `Id : member` bodies.
- `classDef m0 fill:...` + `class Id:::m0` for per-module colors (8-color `PALETTE`).
- Relationship arrows (uncolored; dangling ones dropped).
- Heavy sanitization (`sanitizeMember`, `sanitizeIdentifier`, `sanitizeLabel`) so output
  always parses — strips `:` `|` `[]` `{}`, balances `~`, ensures methods end in `()`.
- **Mermaid classDiagram CANNOT color edges/arrows** (verified — `linkStyle` and edge
  style-classes fail to parse). Boxes/nodes only. PlantUML could color arrows; user chose
  to stay Mermaid.

## The `SchemaTooLargeError` / "5000 files" issue (recurring pain point)

- **5000 ≠ 10.** `MAX_FILES=5000` = how many files get **indexed** into the schema.
  `MAX_FILES_PER_REQUEST=10` = how many the **model** asks for per loop turn. Different stages.
- `SchemaTooLargeError` fires at **schema-build time, before the LLM is ever called**,
  when the file-path list exceeds `MAX_SCHEMA_CHARS=220000` chars.
- Small/normal repos (pc-torrent) fit → loop runs → ~10 files/turn. Huge monorepos blow
  the path budget → error immediately.
- Causes of a bloated list: genuinely huge repo; committed/vendored/generated files
  (`--cached` always includes tracked files); or `node_modules`/build dirs **not
  gitignored** (`--others` includes them).
- Diagnose at the repo root:
  `git ls-files --cached --others --exclude-standard | wc -l`  and  `| grep -c node_modules`.
- Fixes: scope `--root` to a subfolder (best for monorepos); raise `MAX_SCHEMA_CHARS`
  (Bedrock/Claude has ~200k-token ≈ 700k-char window, so 3–4× is safe) + bump
  `MAX_OUTPUT_TOKENS`; optionally add a hard `node_modules/` `dist/` filter in `FileLister`
  for the committed-junk case. **Design intentionally never truncates the file list.**

## Binding coding rules (enforced — see `AGENTS.md` + memory)

- Functions ≤10 lines; SRP / SOLID; "read like a book"; very descriptive names
  (no `classify`/`keep`/`describe`-style vague names — long is fine).
- **camelCase filenames** (note: user's global CLAUDE.md says filename mirrors class name;
  this project settled on camelCase — follow `AGENTS.md`).
- Explicit `public`/`private` + `this.` everywhere; braces on all if/else/for/while.
- **No defensive coding** — no fallback defaults, no guard/validation throws for imaginary
  cases, no if/else/try/catch for scenarios that can't happen. Read env directly; fail
  loudly at the point of use.
- **No inline/nested call chains** — store the inner result in a named variable first.
- Plan → self-review → user approval → execute (per user's global CLAUDE.md).

## Current state / open items

- Active provider: **OpenAI** (`app/index.ts`; Bedrock commented out).
- Old `src/` still on disk (git status shows churn there) — legacy, not used.
- `package.json` scripts reference stale `src/` paths — the real entry is `srcV2/app/index.ts`.
- No pending code changes requested. Last topic was the `SchemaTooLargeError` diagnosis
  above (company monorepo on Bedrock vs local repos) — user has the diagnostic commands;
  no fix applied yet. Candidate next step if asked: add a hard ignore filter in
  `FileLister` and/or raise `MAX_SCHEMA_CHARS`/`MAX_OUTPUT_TOKENS` for Bedrock.
