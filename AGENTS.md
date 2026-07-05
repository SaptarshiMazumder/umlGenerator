# Agent instructions — umlGenerator

These are hard rules for all code in this project. Follow them exactly.

## Function size
- **Every function is at most 10 lines** (body, excluding signature and braces).
- The moment a function would exceed 10 lines, extract the excess into well-named helper functions. No exceptions.

## Read like a book
- **Each file should read like a book: one primary function plus a couple of small helpers at most.**
- If a file grows more than that, the work belongs in a separate, well-named service or pipe — delegate the whole chunk, don't pile up private methods.
- The primary function should narrate the flow at a high level; the reader understands it without drilling in.

## Clean code / SRP / SOLID
- One function, one concern. One module, one concern (SRP).
- Code must read top-to-bottom like prose: the public function first, small named helpers below it.
- Follow SOLID: depend on abstractions/interfaces, inject dependencies via constructors/params, keep infrastructure dumb, never reach across layers.
- Prefer many small, named functions over one big one. Naming carries the meaning.

## No defensive code
- No fallback defaults, no guard/validation throws for env vars, config, or inputs.
- **No if/else (or try/catch) for imaginary scenarios** — cases that cannot occur given how the code is actually called (e.g. path-escape checks on paths that only ever come from a git file list). Only handle scenarios that genuinely happen (e.g. the LLM requesting a nonexistent file).
- Read values directly and use them; let bad state fail loudly at the natural point of use.
- Only add a check when genuinely necessary.

## Access modifiers
- **Every class member and constructor carries an explicit `public` or `private`. No exceptions** — including public methods, getters, and constructors.
- Always access members through `this.` — never rely on implicit scope.

## Braces
- **Every `if`/`else`/`for`/`while` body uses curly braces on their own lines. Never a brace-less one-liner.** `if (x) return;` is banned — write it as `if (x) {` / `  return;` / `}`.
- If bracing pushes a function past 10 lines, refactor (a lookup table, or split into helpers) rather than drop the braces.

## No nested calls
- **Never pass the result of a function/method call directly as an argument to another call.** `outer(inner(x))` is banned. Store the inner call in a well-named variable first, then pass the variable: `const y = inner(x);` then `outer(y);`.
- Applies to the loop position too — extract `list.slice(...)`/`.map(...)` into a variable instead of iterating an inline call.

## Naming
- **Source filenames use camelCase** (e.g. `orchestrationRunner.ts`, `diagramWriter.ts`).
- **Names must be very descriptive — length is fine, long is better than cryptic.** This applies to files and *especially* to function names (e.g. `applyReplyAndReturnDiagramWhenComplete`, not `handle`).
- Never generic names like `handler`, `manager`, `utils`, `helpers`.

## Comments
- No comments in code. Code must be self-explanatory. (The README is the only place for prose.)
