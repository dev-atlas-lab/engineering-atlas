# Phase 6 — Independent Verification, Security/Performance & Code Review

**Owners:** `qa-verification`, `security-performance` (when relevant), `independent-reviewer`, plus domain specialists (`educational-content-reviewer`, `simulation-engineer`) when applicable.
**Input:** Integrated working tree + accepted `AC-*` and architecture decisions in `.context/runs/<task-id>.md`.
**Output:** Independent verification reports and structured findings table.

## Independence Invariant

- QA and independent review must **never** be performed solely by the same `implementer` instance that authored the changes.
- `independent-reviewer`, `security-performance`, `educational-content-reviewer`, and `simulation-engineer` are strictly **read-only** during review.
- `qa-verification` is read-only on source/test/doc files and executes validation commands independently.

## Launching the Review Panel (Parallel)

In a single `invoke_subagent` call (`Model: "inherit"`), `orchestrator` launches the applicable independent reviewers concurrently:

| Agent | When to invoke |
|---|---|
| `qa-verification` | **Always** — verifies every `AC-*`, runs focused Vitest / lint / typecheck / build / `git diff --check` (or docs-only checks for docs/governance-only changes) |
| `independent-reviewer` | **Always** — challenges architecture, verifies correctness, maintainability, regressions, and `AC-*` fidelity |
| `security-performance` | **When relevant** — changes touching dependencies, user input parsing, YAML/JSON validators, file downloads, auth/MCP/Git config, lazy-loading/bundle boundaries, rendering loops, or persistence |
| `educational-content-reviewer` | **When `src/content/**` changes** — reviews technical accuracy, depth, provider honesty, scenes, and knowledge checks |
| `simulation-engineer` | **When `src/engines/simulation/**`, `src/engines/lab/**`, or `*-simulations.*` change** — audits determinism, step-back immutability, failure scenarios, and bindings |

## Engineering Atlas Validation Profiles

- **Code / content / build config changes:**
  1. Focused Vitest tests (`npm test -- <path-pattern>` for affected modules; include `npm test -- src/content` once when content changes). Do **not** run the full test suite by default.
  2. `npm run lint`
  3. `npm run typecheck`
  4. `npm run build` (`tsc -b && vite build`)
  5. `git diff --check`
- **Documentation / governance-only changes:**
  1. Markdown, link, frontmatter, and file-reference integrity checks.
  2. `git diff --check`
  3. Skip irrelevant application tests and report the skip reason explicitly.

## Gate Outcome

- **Zero `Blocker` / `Critical` findings and all `Major` findings resolved (or explicitly justified):** Proceed directly to Phase 8 (`release.md`) after confirming final checks ran on the unmodified final tree.
- **Any `Blocker`, `Critical`, or actionable `Major` finding:** Enter Phase 7 (`remediation.md`) automatically.
