# Multi-Agent Architecture — Engineering Atlas

This document defines the agent roster, responsibility boundaries, tool
permissions, and compatibility mapping between the autonomous multi-agent team
and Engineering Atlas's pre-existing custom agents.

---

## 1. Core Autonomous Engineering Team (9 Agents)

All 9 core agents live under `.agents/agents/` and use `model: inherit` so
subagents stay aligned with the active session model unless the user explicitly
requests a different tier.

| Agent (`name`) | File | Writes Files? | Runs Shell? | Policy | Primary Role |
|---|---|---|---|---|---|
| `orchestrator` | `.agents/agents/orchestrator.md` | Yes (state + integration) | Yes | `auto` | Sentinel / Engineering Orchestrator — drives intake through final report |
| `product-analyst` | `.agents/agents/product-analyst.md` | No | No | `off` | PO + BA — user intent, FR/NFR, `AC-*`, scope boundaries |
| `architecture-tech-lead` | `.agents/agents/architecture-tech-lead.md` | No | No | `off` | SA + Tech Lead — module boundaries, design trade-offs, ADR & compatibility check |
| `planner` | `.agents/agents/planner.md` | No | No | `off` | PM — task DAG, parallel waves, exclusive `Files Owned`, integration order |
| `implementer` | `.agents/agents/implementer.md` | Yes (owned files only) | Yes (focused tests) | `auto` | Implementation Agent (1..N instances on disjoint files) — code, tests, docs |
| `qa-verification` | `.agents/agents/qa-verification.md` | No | No | `off` | Independent QA (strictly read-only) — `AC-*` audit, edge cases, docs, and independent audit of raw validation outputs executed by `orchestrator` |
| `security-performance` | `.agents/agents/security-performance.md` | No | No | `off` | Security & Performance — secrets, input/DOM/YAML safety, ADR-005 deps, lazy-loading & bundle checks |
| `independent-reviewer` | `.agents/agents/independent-reviewer.md` | No | No | `off` | Independent Reviewer — challenges architecture, finds bugs/regressions, verifies `AC-*` fidelity |
| `release-manager` | `.agents/agents/release-manager.md` | No (prompt-enforced in `define_subagent` mode) | Yes (Git + `gh`) | `auto` | Release / Git Agent — explicit staging, Conventional Commit + trailers, push, open/update PR (never merges) |

---

## 2. Engineering Atlas Domain Specialists (Preserved & Integrated)

Two domain-specific review agents already exist in `.agents/agents/` and remain
first-class specialists invoked automatically by `orchestrator` during Phase 6
whenever relevant paths change:

| Agent (`name`) | File | Policy | Trigger Condition |
|---|---|---|---|
| `educational-content-reviewer` | `.agents/agents/educational-content-reviewer.md` | Read-only (`off`) | Any change touching `src/content/**` (lessons, provider details, scenes, knowledge checks) |
| `simulation-engineer` | `.agents/agents/simulation-engineer.md` | Read-only (`off`) | Any change touching `src/engines/simulation/**`, `src/engines/lab/**`, or `*-simulations.ts` / `*-simulation-views.tsx` |

---

## 3. Compatibility with Legacy Custom Agents

Two earlier single-agent review helpers remain under `.agents/agents/` for
backward compatibility with existing skills and interactive `/agents` usage:

| Existing Agent | Status in Autonomous Workflow | Backward Compatibility |
|---|---|---|
| `architecture-reviewer` | Superseded for autonomous runs by `architecture-tech-lead` (pre-implementation design) + `independent-reviewer` (post-implementation audit) | Kept intact for manual `/agents` reviews and legacy references in `docs/agents/AGENT_ORCHESTRATION.md` |
| `qa-reviewer` | Superseded for autonomous runs by `qa-verification` (read-only audit + `AC-*` traceability + docs-only profile) paired with `orchestrator` validation execution | Kept intact for manual `/validate-and-prepare-commit` skill runs |

Do **not** delete these legacy agents without explicit approval; existing skills
and documentation reference them.

---

## 4. Separation of Duties & Actual Enforced Permission Boundaries

Antigravity's `define_subagent` runtime exposes a single `enable_write_tools`
boolean that bundles file editing (`write_to_file`, `replace_file_content`) and
shell execution (`run_command`); it does **not** provide a shell-without-write
permission tier. Engineering Atlas therefore enforces the following boundaries
honestly (never claiming technical isolation where only prompt policy applies):

1. **Designers & Reviewers are technically read-only:** `product-analyst`,
   `architecture-tech-lead`, `planner`, `qa-verification`,
   `security-performance`, `independent-reviewer`,
   `educational-content-reviewer`, and `simulation-engineer` all use
   `commandExecutionPolicy: off` and `enable_write_tools: false` (when
   registered via `define_subagent`). They physically cannot edit repository
   files or run shell commands.
2. **QA verification splits command execution from independent audit:**
   Because `qa-verification` cannot be granted shell access without also
   receiving file-write tools in Antigravity's `define_subagent` runtime,
   **`orchestrator` executes the non-destructive validation commands** verbatim
   (Profile A or Profile B, plus any extra focused commands requested by QA)
   and forwards complete, unmodified stdout/stderr, exit codes, and `git status`
   to `qa-verification`. `qa-verification` independently reads the changed
   files, verifies every `AC-*`, audits the raw outputs, and issues the QA
   verdict.
   - *Remaining limitation:* `orchestrator` sits inside the command-execution
     trust boundary (it must forward unmodified logs and exit codes). QA's
     read-only isolation on repository files is technically enforced, and QA
     independently verifies all source, test, and documentation files directly.
3. **Implementers do not self-verify or release:** `implementer` runs with
   `enable_write_tools: true` and is bounded to its assigned `Files Owned`
   (prompt-enforced and audited by `orchestrator` via `git status` /
   `git diff --stat`). Implementers never commit, push, open PRs, or mark tasks
   `VERIFIED`.
4. **Release owns Git mutations (prompt-enforced no-edit boundary):** Only
   `orchestrator` creates the initial task branch (Phase 0), and only
   `release-manager` stages, commits, pushes, and opens/updates PRs (Phase 8).
   Neither ever merges into `main`.
   - *Remaining limitation:* In `define_subagent` mode, `release-manager`
     requires `enable_write_tools: true` solely to run `git` and `gh` CLI
     commands, which also exposes file-write tools. Its no-source-edit rule is
     therefore **prompt-enforced (not technically isolated)** and mitigated by
     `orchestrator` verifying that `git diff --cached --stat` matches the
     verified file list from `.context/runs/<task-id>.md`.

---

## 5. How Custom Agents Are Discovered and Invoked

Antigravity scans `.agents/agents/*.md` at the repository root and registers any
file with `subagent: true` and a non-empty `description`.

- **Direct invocation (supported local/IDE builds):** `orchestrator` (or the
  active `/teamwork` session executing `.agents/workflows/autonomous-engineering.md`)
  launches subagents via `invoke_subagent` with `TypeName` matching the agent's
  `name:` field and `Model: "inherit"`.
- **Dynamic registration via `define_subagent` (verified path for remote devbox
  runtimes & legacy specialist agents):** Remote devbox builds can fail static
  `.agents/agents/*.md` invocation with `no tool converter registered for read_file`.
  When that occurs, `orchestrator` reads the prompt from
  `.agents/agents/<name>.md` and calls `define_subagent` once per session using
  Antigravity's native tool-group flags:
  - `enable_write_tools: false` *(technically enforced read-only)* —
    `product-analyst`, `architecture-tech-lead`, `planner`,
    **`qa-verification`**, `security-performance`, `independent-reviewer`,
    `educational-content-reviewer`, `simulation-engineer`.
  - `enable_write_tools: true` *(write + shell bundled by runtime)* —
    `implementer` (bounded to `Files Owned`) and `release-manager` (Git/`gh`
    CLI only; no-source-edit rule is prompt-enforced and audited against the
    verified file list).
- **Follow-up / remediation:** `orchestrator` continues an existing subagent via
  `send_message` using its `conversationID`, avoiding duplicate context reloads
  (including forwarding raw validation logs to `qa-verification` or assigning
  remediation findings to `implementer`).
- **Single-agent fallback:** If neither `invoke_subagent` nor `define_subagent`
  is available in the active environment, execute the sequential role-switching
  fallback in [execution-protocol.md](execution-protocol.md).
