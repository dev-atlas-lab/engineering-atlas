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
| `qa-verification` | `.agents/agents/qa-verification.md` | No | Yes (validation only) | `auto` | Independent QA — `AC-*` audit, focused Vitest, lint, typecheck, build, `git diff --check` |
| `security-performance` | `.agents/agents/security-performance.md` | No | No | `off` | Security & Performance — secrets, input/DOM/YAML safety, ADR-005 deps, lazy-loading & bundle checks |
| `independent-reviewer` | `.agents/agents/independent-reviewer.md` | No | No | `off` | Independent Reviewer — challenges architecture, finds bugs/regressions, verifies `AC-*` fidelity |
| `release-manager` | `.agents/agents/release-manager.md` | No | Yes (Git + `gh`) | `auto` | Release / Git Agent — explicit staging, Conventional Commit + trailers, push, open/update PR (never merges) |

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
| `qa-reviewer` | Superseded for autonomous runs by `qa-verification` (which adds `AC-*` traceability, docs-only profile, and `git diff --check`) | Kept intact for manual `/validate-and-prepare-commit` skill runs |

Do **not** delete these legacy agents without explicit approval; existing skills
and documentation reference them.

---

## 4. Separation of Duties (Hard Invariants)

1. **Designers do not code:** `product-analyst`, `architecture-tech-lead`, and
   `planner` are strictly read-only (`commandExecutionPolicy: off`).
2. **Implementers do not self-verify or release:** `implementer` instances edit
   only their assigned `Files Owned`, run focused local checks, and hand back
   `IMPLEMENTED`. They never commit, push, open PRs, or mark tasks `VERIFIED`.
3. **Reviewers do not mutate code:** `independent-reviewer`,
   `security-performance`, `educational-content-reviewer`, and
   `simulation-engineer` are strictly read-only during review. Findings flow
   through `orchestrator` to `implementer`.
4. **QA verifies independently:** `qa-verification` runs commands directly on
   the integrated tree and never takes an implementer's report on faith.
5. **Release owns Git mutations:** Only `orchestrator` creates the initial task
   branch (Phase 0), and only `release-manager` stages, commits, pushes, and
   opens/updates PRs (Phase 8). Neither ever merges into `main`.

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
  `.agents/agents/*.md` invocation with `no tool converter registered for read_file`
  (either from desktop/CLI `tools:` arrays on legacy agents or static loader
  defaults). When that occurs, `orchestrator` reads the prompt from
  `.agents/agents/<name>.md` and calls `define_subagent` once per session using
  Antigravity's native tool-group flags:
  - `enable_write_tools: false` — `product-analyst`, `architecture-tech-lead`,
    `planner`, `security-performance`, `independent-reviewer`,
    `educational-content-reviewer`, `simulation-engineer`.
  - `enable_write_tools: true` — `implementer` (strictly within `Files Owned`),
    `qa-verification` (shell validation commands only; strict prompt rule never
    to edit files), and `release-manager` (Git/`gh` commands only; strict prompt
    rule never to edit files).
- **Follow-up / remediation:** `orchestrator` continues an existing subagent via
  `send_message` using its `conversationID`, avoiding duplicate context reloads.
- **Single-agent fallback:** If neither `invoke_subagent` nor `define_subagent`
  is available in the active environment, execute the sequential role-switching
  fallback in [execution-protocol.md](execution-protocol.md).
