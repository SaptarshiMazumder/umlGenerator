# umlGenerator — Presentation

A small, slightly-technical deck on **how umlGenerator draws a codebase with an LLM** — the concept, and how the agentic orchestration loop works.

- **Live deck:** https://claude.ai/code/artifact/85ae32cd-5026-46a3-9f45-0b9badeefc1c
- **Local deck:** [uml-generator-deck.html](uml-generator-deck.html) — self-contained; open in any browser, go full-screen, present. No install.

**Navigation:** `←` / `→` (or click anywhere) to move · `T` toggles light/dark · dots jump to any slide.

This README is the text version of every slide — read it, or use it as speaker notes.

---

## Slide 1 — Drawing a codebase with an LLM

> _CLI · TypeScript · Agentic LLM_

**umlGenerator** turns a repository into a UML class diagram — not by pasting code into a prompt, but by driving the model the way an **AI coding agent** drives itself: hand it a **map**, let it ask for the files it needs, loop.

```
npx tsx srcV2/app/index.ts --root ./repo --out umls/out.mmd "a class diagram of the payment module"
```

---

## Slide 2 — You can't paste a whole repo into one prompt

> _The problem_

- **Codebases are huge; context windows are finite.** A real project is millions of characters — dumping it all in is impossible and wasteful.
- **Most files are irrelevant to any one diagram.** "The payment module" needs a handful of files, not the entire tree.
- **The fix is the coding-agent trick.** Don't send the code — send a **map**, and let the model **pull** the few files it actually wants to read.

The same loop that lets Claude Code and Codex work across a repo they can't hold in memory — repurposed to produce one thing: a structured class diagram.

---

## Slide 3 — Four stages, one pass

> _The shape of one run_

```
  Schema  →  Agentic loop ⟳  →  DiagramModel  →  Mermaid .mmd
  (input)    (the engine)       (model output)   (render)
```

| Stage | What it is |
|-------|------------|
| **Schema** | A map of the repo: file tree + top-level symbols. |
| **Agentic loop ⟳** | Model requests files, reads them, repeats — until it answers. |
| **DiagramModel** | Structured JSON: nodes + relationships. Never diagram syntax. |
| **Mermaid .mmd** | Deterministic, colored, always parses. |

The LLM only appears in the middle two stages. The map and the drawing are plain, testable code — no model in the loop.

---

## Slide 4 — Stage ① Build a map, not a dump

> _Stage one · the map_

- **`git ls-files`** lists the repo (respecting `.gitignore`) — up to 5,000 files.
- For each `.ts/.js` file, the **TypeScript compiler API** extracts only the **top-level symbols** — classes, interfaces, functions, types, enums.
- Paths are mandatory; symbols are best-effort within a budget. If the map itself is too big → **`SchemaTooLargeError`**. It **never truncates** — it fails loud.

```
# PaymentService lives here — but we send
# its shape, not its 800 lines of code.

payments/paymentService.ts (6.1kb)
  class PaymentService
  interface PaymentGateway
  function normalizeAmount
payments/stripeGateway.ts (3.4kb)
  class StripeGateway
orders/order.ts (2.0kb)
  class Order  enum OrderState
```

---

## Slide 5 — Stage ② The agentic loop  *(the centerpiece)*

> _Stage two · the engine_

Every turn is the same four moves. The orchestrator holds the transcript; the model holds the decisions.

```
  ┌──────────────────────────────────────────────────────────┐
  │                                                          ↑ │
  ▼                                                          │ │
Orchestrator ──►  Model ──►  ReplyParser ──►  FileFetcher ───┘ │
ask the model     reply      extract JSON,    request_files →  │
(system + tran-   with ONE    validate with    read (dedup +   │
script so far)    JSON object zod, dispatch    budget), append │
                              on `action`      to transcript ──┘
                                               (feed back & loop)
```

The parser dispatches on `action`:

- **`action: request_files`** → fetch the files, feed them back, go around again.
- **`action: answer`** → the DiagramModel arrived — leave the loop.
- **unparseable** → send a repair note. Three strikes in a row → abort.

---

## Slide 6 — The model may say exactly two things

> _The contract_

One JSON object per turn — no prose, no markdown fences. Temperature **0**, so the same repo gives the same diagram.

**① Ask for files**
```json
{
  "action": "request_files",
  "reasoning": "need the gateway impl",
  "files": ["payments/stripeGateway.ts"]
}
```
_≤ 10 files/turn · only paths in the schema._

**② Emit the diagram**
```json
{
  "action": "answer",
  "diagram": {
    "nodes": [{ "name": "PaymentService", "module": "payments", "kind": "class",
      "methods": ["+ charge(o: Order): Receipt"] }],
    "relationships": [{ "from": "PaymentService", "to": "PaymentGateway",
      "kind": "dependency" }]
  }
}
```

A brace-matching scanner pulls the first balanced `{…}` out of the reply, then `JSON.parse`, then a **zod** discriminated union on `action` decides which shape it is.

---

## Slide 7 — Bounded, deduped, and hard to derail

> _What keeps the loop honest_

The model drives, but every knob has a ceiling — so a confused or looping model can't run forever or re-read the same files.

| Limit | Value |
|-------|-------|
| Files per turn | **≤ 10** |
| Iterations per run | **≤ 12** |
| Context budget | **150k chars** |
| Bad replies in a row → abort | **3** |

- **A ContextBudget dedups.** Already-loaded files come back as **"duplicate"**, over-budget ones as **"failed"** — and the model is told, so it adjusts.
- **Hallucinated paths fail gracefully.** A file that doesn't exist is reported back, not fatal — the model tries a real one next turn.

---

## Slide 8 — The model reasons. The code draws.

> _The key split_

- **The LLM only ever outputs a *model*** — nodes and relationships — never Mermaid syntax. It does architecture, not typography.
- **zod validates at the boundary.** A malformed diagram is caught before it reaches the renderer.
- **The renderer is pure, deterministic code.** No model, no randomness — the same JSON always yields the same `.mmd`.

**Why it matters:** Asking a model to emit valid diagram syntax is fragile — one stray `:` or unbalanced `~` breaks the render. Instead it emits **data**, and the renderer **sanitizes** every identifier, member, and label so the output **always parses**.

---

## Slide 9 — Stage ③ Render & providers

> _Stage three · the drawing & the seam_

- **Modules become colored boxes.** Each node's `module` maps to a Mermaid `namespace` + a color from an 8-hue palette.
- **One interface, two providers.** `LlmClient.ask()` is the seam — **Bedrock** (Converse) or **OpenAI** (Chat Completions), swapped in **one line**.
- The orchestrator, parser, and renderer never know which model answered.

```
classDiagram
namespace payments {
  class PaymentService {
    +charge(o Order) Receipt
  }
}
PaymentService ..> PaymentGateway : uses
classDef m0 fill:#4fc4e8
class PaymentService:::m0
```

_Mermaid can color nodes but not edges — a verified constraint the design lives with._

---

## Slide 10 — Three ideas, end to end

> _Recap_

- **Map, don't dump.** A schema of paths + symbols lets a model reason about a repo far bigger than any context window.
- **Let the model pull.** An agentic loop — request files, read, repeat — gathers exactly what's needed, bounded by hard limits.
- **Split reasoning from rendering.** The model emits validated JSON; deterministic code turns it into a diagram that always parses.

**Schema → loop → DiagramModel → Mermaid.** The same pattern behind AI coding agents, aimed at a single, deterministic artifact.
