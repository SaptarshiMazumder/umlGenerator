# umlGenerator

Generates a **UML class diagram (Mermaid `.mmd`)** of a codebase using an LLM.

You point it at a project and say what to diagram. The LLM is given a *schema*
of the codebase (file tree + top-level symbols), then **iteratively requests the
specific files it needs** until it understands the structure. It then returns a
**structured JSON model** of the diagram (classes + relationships), which is
validated and **deterministically rendered to Mermaid** — so the output is
always syntactically valid (the model never writes diagram syntax itself). The
orchestrator runs that request/response loop; the LLM is AWS Bedrock (Converse
API), behind a small `LanguageModelClient` interface.

---

## Prerequisites

- **Node.js 18+**
- **AWS Bedrock access** — model access enabled for your chosen model, in a
  region that offers it, plus AWS credentials on the standard SDK chain.
- **git** on your PATH (used to respect each repo's `.gitignore`; optional —
  falls back to a built-in ignore list if the target isn't a git repo).

---

## Setup

```bash
npm install
```

Create your environment file from the template and fill it in:

```bash
# macOS / Linux
cp .env.example .env
# Windows (PowerShell)
copy .env.example .env
```

Minimum config:

```ini
AWS_REGION=us-east-1
BEDROCK_MODEL_ID=us.anthropic.claude-3-5-sonnet-20241022-v2:0
```

AWS credentials come from the standard AWS SDK chain (env vars,
`~/.aws/credentials`, SSO, or an instance role). Then build:

```bash
npm run build
```

---

## Run

```bash
node dist/index.js --root <path-to-codebase> --out <file.mmd> "<what to diagram>"
```

Examples:

```bash
# Class diagram of one module, written to a file
node dist/index.js --root ../Market-ai --out market-ai.mmd "class diagram of the payment module"

# Whole-system class diagram, printed to stdout
node dist/index.js --root ../Pet-generator "class diagram of the whole system"

# Diagram this project itself, with progress shown
node dist/index.js --root . --out self.mmd --verbose "class diagram of the orchestration layer"
```

The `<what to diagram>` argument is free text — the model picks the diagram type
that fits (class diagram by default).

### Options

| Option | Description | Default |
|---|---|---|
| `--root <path>` | Codebase to analyze | current directory |
| `--out <file>` | Write the `.mmd` to this file | print to stdout |
| `--verbose` | Print per-iteration progress to stderr | off |

---

## Model configuration

Set the model in `.env` via `BEDROCK_MODEL_ID` (AWS Bedrock, Converse API):

```ini
AWS_REGION=us-east-1
BEDROCK_MODEL_ID=us.anthropic.claude-3-5-sonnet-20241022-v2:0
# Other examples:
#   openai.gpt-oss-120b-1:0        (region: us-west-2)
#   us.anthropic.claude-3-7-sonnet-20250219-v1:0
```

Notes:
- Newer Claude models require a **cross-region inference profile** — the model
  ID is prefixed with the region group: `us.` / `eu.` / `apac.`.
- **Enable model access** for your chosen model in the Bedrock console for that
  region, or calls fail with `AccessDeniedException`.
- Large models have a fixed context window. If a repo's file list alone is too
  big to fit, the run errors instead of truncating — use a larger-context model
  and raise `BCO_MAX_SCHEMA_CHARS`. See all tunables in `.env.example`.

---

## Rendering the diagram

The output is a Mermaid `.mmd` file. Render it with any Mermaid tool:

- **GitHub / Markdown** — paste into a ` ```mermaid ` fenced code block
- **Web** — paste into <https://mermaid.live>
- **VS Code** — the *Markdown Preview Mermaid Support* or *Mermaid* extension
- **CLI** — `mmdc -i diagram.mmd -o diagram.svg` (`@mermaid-js/mermaid-cli`)

---

## How it works

```
codebase ──▶ schema (file tree + symbols) ──▶ LLM
                                               │  "request_files: [...]"
            orchestrator reads files ◀─────────┤
            and feeds them back ──────────────▶│  (repeat until it understands)
                                               │
                                               ▼
                        "answer": { nodes, relationships }  (validated JSON)
                                               │
                                    MermaidRenderer (deterministic) ──▶ .mmd
```

The model client, file listing (git vs. walk), and indexing are all behind
small interfaces, so each can be swapped without touching the loop.

node dist/index.js --root ../Market-ai --out market-ai.mmd "class diagram of the payment module"
render.sh payments/stripe "class diagram of the payment module"
