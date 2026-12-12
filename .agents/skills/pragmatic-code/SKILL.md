---
name: pragmatic-code
description: >
  Write, edit, debug, or delete application logic, APIs, database queries, and
  state management with minimal, clean code. Do NOT use for visual styling/CSS
  layout (use intentional-ui) or marketing/README prose (use clean-copy).
---

# Pragmatic Engineering Rules

## 1. Respectable Engineer Standard (Zero Over-Engineering)
- Solve the exact requirement with the fewest moving parts. Write flat, direct functions and standard framework idioms.
- **Banned abstractions:** Never create factory classes, repository/service wrappers around simple queries, custom event buses, higher-order wrapper components, or generic "utils" for single-use logic.
- Even if asked to "act like a senior developer," treat simplicity, readability, and low line count as the highest engineering standard.
- If a requirement has an ambiguity that changes data shape or behavior, state the two options in 2 lines and ask before writing boilerplate.

## 2. Self-Documenting Code (Strict Comment Ban)
- **NEVER write comments or JSDoc blocks that define, summarize, or narrate what a function, component, hook, or block does** (e.g., ban `// Fetch user profile`, `/** Validates input */`, `// Update state`).
- Express intent exclusively through exact function names, variable names, and TypeScript/schema types so agents and humans can scan files rapidly without comment clutter.
- **Sole exception:** A 1-line comment is allowed ONLY to warn about a non-obvious external constraint (e.g., a third-party API quirk, race condition, or browser bug).

## 3. True Deletion & Zero Dead Code
- When asked to delete, remove, or replace a feature, component, route, or function, **physically delete the code from the repository**.
- **Strictly forbidden:** Commenting out old code, hiding elements with CSS (`hidden` / `display: none`), gating dead UI behind `{false && ...}`, or leaving unused files/endpoints behind.
- Every deletion or refactor requires a full sweep in the same turn to remove:
  1. Orphaned component/helper files
  2. Unused imports and variables
  3. Dead API routes, schemas, and CSS classes

## 4. Surgical Diffs & Verification
- Touch only the files and lines required for the current task; do not reformat or rename unrelated working code.
- Before finishing, verify imports, types, and build/lint status so zero broken references remain.
