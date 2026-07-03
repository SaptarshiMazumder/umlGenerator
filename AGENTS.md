# Agent instructions — umlGenerator

These are hard rules for all code in this project. Follow them exactly.

## Function size
- **Every function is at most 10 lines** (body, excluding signature and braces).
- The moment a function would exceed 10 lines, extract the excess into well-named helper functions. No exceptions.

## Clean code / SRP / SOLID
- One function, one concern. One module, one concern (SRP).
- Code must read top-to-bottom like prose: the public function first, small named helpers below it.
- Follow SOLID: depend on abstractions/interfaces, inject dependencies via constructors/params, keep infrastructure dumb, never reach across layers.
- Prefer many small, named functions over one big one. Naming carries the meaning.

## No defensive code
- No fallback defaults, no guard/validation throws for env vars, config, or inputs.
- Read values directly and use them; let bad state fail loudly at the natural point of use.
- Only add a check when genuinely necessary.

## Naming
- **Source filenames use camelCase** (e.g. `orchestrationRunner.ts`, `diagramWriter.ts`).
- Descriptive names only. Never generic ones like `handler`, `manager`, `utils`, `helpers`.

## Comments
- No comments in code. Code must be self-explanatory. (The README is the only place for prose.)
