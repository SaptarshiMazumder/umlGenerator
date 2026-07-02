# umlGenerator

Generates a **UML class diagram (Mermaid `.mmd`)** of a codebase using an LLM.

You point it at a project and say what to diagram. The LLM is given a *schema*
of the codebase (file tree + top-level symbols), then **iteratively requests the
specific files it needs** until it understands the structure. It then returns a
**structured JSON model** of the diagram (classes + relationships), which is
validated and **deterministically rendered to Mermaid** — so the output is
always syntactically valid (the model never writes diagram syntax itself). The
orchestrator runs that request/response loop; the LLM is just an API behind a
swappable provider interface (OpenAI or AWS Bedrock).

---

## Prerequisites

- **Node.js 18+**
- An **OpenAI API key** (default provider) — or AWS Bedrock access if you switch.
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

Minimum for OpenAI (the default):

```ini
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
```

Then build:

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

## Switching LLM provider

The provider is chosen by `LLM_PROVIDER` in `.env` — no code change needed.

**OpenAI** (or any OpenAI-compatible endpoint via `OPENAI_BASE_URL` — Azure,
OpenRouter, a local server):

```ini
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
# OPENAI_BASE_URL=https://api.openai.com/v1
```

Common `OPENAI_MODEL` values for the GPT-4 / GPT-4o families:

| `OPENAI_MODEL` | Family | Notes |
|---|---|---|
| `gpt-4o` | GPT-4o | Flagship multimodal |
| `gpt-4o-mini` | GPT-4o | Small, cheap — the project default |
| `gpt-4-turbo` | GPT-4 | 128k context |
| `gpt-4` | GPT-4 | Original (8k/32k) |

Dated snapshots also exist (e.g. `gpt-4o-2024-08-06`, `gpt-4o-mini-2024-07-18`,
`gpt-4-turbo-2024-04-09`); newer families like `gpt-4.1` / `gpt-4.1-mini` work too.
Check OpenAI's model list for the current set.

> ⚠️ **These GPT-4 / GPT-4o models run only through the OpenAI API
> (`LLM_PROVIDER=openai`). They are NOT available on Amazon Bedrock.** Bedrock's
> OpenAI-branded models are the open-weight `gpt-oss-120b` / `gpt-oss-20b` only.

**AWS Bedrock** (Converse API):

```ini
LLM_PROVIDER=bedrock
AWS_REGION=us-west-2
BEDROCK_MODEL_ID=openai.gpt-oss-120b-1:0
# Other Bedrock model IDs:
#   openai.gpt-oss-20b-1:0
#   us.anthropic.claude-3-5-sonnet-20241022-v2:0
# AWS credentials come from the standard AWS SDK chain (env, ~/.aws, SSO, role)
```

> Large models have a fixed context window. If a repo's file list alone is too
> big to fit, the run errors instead of truncating — use a larger-context model
> and raise `BCO_MAX_SCHEMA_CHARS`. See all tunables in `.env.example`.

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

Provider selection, file listing (git vs. walk), and indexing are all behind
small interfaces, so each can be swapped without touching the loop.
