# Phase 6 — Independent Verification, Security/Performance & Code Review

**Owners:** `orchestrator` (validation command execution), `qa-verification` (read-only audit), `security-performance` (when relevant), `independent-reviewer`, plus domain specialists (`educational-content-reviewer`, `simulation-engineer`) when applicable.
**Input:** Integrated working tree + accepted `AC-*` and architecture decisions in `.context/runs/<task-id>.md`.
**Output:** Independent verification reports and structured findings table.

## Independence & Permission Boundary Invariant

- QA and independent review must **never** be performed solely by the same `implementer` instance that authored the changes.
- `qa-verification`, `independent-reviewer`, `security-performance`, `educational-content-reviewer`, and `simulation-engineer` are all **strictly read-only** (`enable_write_tools: false` when registered via `define_subagent`, `commandExecutionPolicy: off`) so none of them can modify repository files.
- **Validation command execution boundary:** Because Antigravity's `define_subagent` runtime cannot grant shell execution without also granting file-write tools, **`orchestrator` executes the non-destructive validation commands** for the active profile and supplies the **complete, raw stdout/stderr, exit codes, and `git status` / `git diff --stat`** to `qa-verification`. `qa-verification` independently inspects the changed files, every `AC-*`, and the raw command evidence (and may require `orchestrator` to run additional focused commands via `send_message` before issuing its verdict).

## Launching the Review Panel (Parallel)

1. **`orchestrator` executes the baseline validation profile** for the diff (Profile A or Profile B below) and captures unmodified stdout/stderr, exit codes, and `git status`.
2. In a single `invoke_subagent` call (`Model: "inherit"`), `orchestrator` launches the applicable read-only reviewers concurrently, providing the raw command outputs to `qa-verification`:

| Agent | When to invoke |
|---|---|
| `qa-verification` | **Always** — independently audits every `AC-*`, changed files, edge cases, docs, and raw validation outputs from `orchestrator` (may request additional targeted commands via `send_message`) |
| `independent-reviewer` | **Always** — challenges architecture, verifies correctness, maintainability, regressions, and `AC-*` fidelity |
| `security-performance` | **When relevant** — changes touching dependencies, user input parsing, YAML/JSON validators, file downloads, auth/MCP/Git config, lazy-loading/bundle boundaries, rendering loops, or persistence |
| `educational-content-reviewer` | **When `src/content/**` changes** — reviews technical accuracy, depth, provider honesty, scenes, and knowledge checks |
| `simulation-engineer` | **When `src/engines/simulation/**`, `src/engines/lab/**`, or `*-simulations.*` change** — audits determinism, step-back immutability, failure scenarios, and bindings |

## Engineering Atlas Validation Profiles (Executed by Orchestrator, Audited by QA)

- **Profile A — Code / content / build config changes:**
  1. Focused Vitest tests (`npm test -- <path-pattern>` for affected modules; include `npm test -- src/content` once when content changes). Do **not** run the full test suite by default.
  2. `npm run lint`
  3. `npm run typecheck`
  4. `npm run build` (`tsc -b && vite build`)
  5. `git diff --check`
- **Profile B — Documentation / governance-only changes:**
  1. Markdown, link, frontmatter, and file-reference integrity checks.
  2. `git diff --check`
  3. Skip irrelevant application tests and report the skip reason explicitly.

## Gate Outcome

- **Zero `Blocker` / `Critical` findings, `qa-verification` audited fresh raw outputs on the unmodified tree and returned `PASS` (or `PASS WITH NON-BLOCKING NOTES`), and `Major` findings resolved (or explicitly justified):** Proceed directly to Phase 8 (`release.md`).
- **Any `Blocker`, `Critical`, or actionable `Major` finding (or missing/stale validation evidence):** Enter Phase 7 (`remediation.md`) automatically.
