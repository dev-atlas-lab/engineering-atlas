# Autonomous Multi-Agent Engineering Workflow

This is the canonical, reusable end-to-end workflow for Engineering Atlas. It
defines how a single user task moves autonomously from intake to a verified,
pushed Pull Request against `main` without manual user coordination between
phases.

- **Native Antigravity Skill entrypoint:** `.agents/skills/autonomous-engineering/SKILL.md` (`/autonomous-engineering`)
- **Native Antigravity Teamwork entrypoint:** `/teamwork` paired with the starter prompt in `docs/agent-workflow/README.md`
- **Canonical state template:** `.context/TASK_STATE_TEMPLATE.md` (instantiated per run to `.context/runs/<task-id>.md`, gitignored)
- **Governance documentation:** `docs/agent-workflow/`

---

## End-to-End Execution Pipeline

```text
USER TASK
    |
    v
ORCHESTRATOR (Preflight, branch setup, .context/runs/<task-id>.md init)
    |
    v
1. PRODUCT ANALYSIS (product-analyst)            --> requirements.md
    |
    v
2. ARCHITECTURE & TECHNICAL DECISIONS            --> planning.md
   (architecture-tech-lead)
    |
    v
3. TASK PLANNING & FILE OWNERSHIP (planner)      --> planning.md
    |
    v
4. PARALLEL / SEQUENTIAL IMPLEMENTATION          --> implementation.md
   (implementer[1..N], disjoint file ownership)
    |
    v
5. INTEGRATION (orchestrator / designated owner) --> integration.md
    |
    v
6. VERIFICATION & REVIEW PANEL                   --> verification.md
   (qa-verification + security-performance +
    independent-reviewer + domain specialists)
    |
    v
7. REMEDIATION LOOP (bounded: <=3/finding)       --> remediation.md
   (orchestrator -> implementer -> re-verify)
    |
    v
8. FINAL VERIFICATION -> COMMIT + PUSH -> PR     --> release.md
   (orchestrator + qa-verification -> release-manager)
    |
    v
FINAL REPORT TO USER
```

---

## Phase Playbooks

| Phase | Playbook | Primary Agent(s) | Exit Criterion |
|---|---|---|---|
| 0. Preflight & Intake | This file (§Preflight) | `orchestrator` | Clean base verified, task branch created, `.context/runs/<task-id>.md` initialized |
| 1. Requirements | [requirements.md](autonomous-engineering/requirements.md) | `product-analyst` | Requirements & `AC-*` marked `ACCEPTED` by `orchestrator` |
| 2–3. Architecture & Planning | [planning.md](autonomous-engineering/planning.md) | `architecture-tech-lead`, `planner` | ADR/compatibility checked; DAG + exclusive `Files Owned` plan `ACCEPTED` |
| 4. Implementation | [implementation.md](autonomous-engineering/implementation.md) | `implementer` (1..N) | All wave tasks report `IMPLEMENTED` with focused local checks |
| 5. Integration | [integration.md](autonomous-engineering/integration.md) | `orchestrator` (or designated shared-file owner) | All wave outputs integrated cleanly, shared files reconciled |
| 6. Verification & Review | [verification.md](autonomous-engineering/verification.md) | `orchestrator` (runs validation commands), `qa-verification` (read-only audit), `security-performance`, `independent-reviewer`, optional `educational-content-reviewer` / `simulation-engineer` | Independent QA (on raw command outputs), security/perf, and code review reports returned |
| 7. Remediation Loop | [remediation.md](autonomous-engineering/remediation.md) | `orchestrator`, `implementer`, `qa-verification`, `independent-reviewer` | All `Blocker`/`Critical` findings resolved (<=3 cycles/finding) or escalated |
| 8. Release & Final Report | [release.md](autonomous-engineering/release.md) | `orchestrator` (final checks + report), `qa-verification` (raw-log audit), `release-manager` (Git/PR) | Final checks pass after last edit, explicit staging, commit with trailers, push, PR opened/updated, report delivered |

---

## Phase 0 — Mandatory Preflight (Orchestrator)

Before delegating Phase 1:

1. Inspect `git status`, `git branch`, and `git log --oneline -20`.
2. Fetch remote references (`git fetch origin`) and identify the latest `origin/main` (or explicitly requested base branch).
3. If the working tree contains unrelated uncommitted changes, **do not overwrite or discard them** — preserve them and isolate or escalate per `docs/agent-workflow/escalation-policy.md`.
4. Create a dedicated task branch from the verified base using repository naming conventions (`feat/<scope>`, `fix/<scope>`, `refactor/<scope>`, `docs/<scope>`, `test/<scope>`, `chore/<scope>`).
5. Instantiate `.context/runs/<task-id>.md` from `.context/TASK_STATE_TEMPLATE.md` (never commit `.context/runs/*`).
6. Proceed directly into Phase 1 without pausing for routine confirmation.

---

## Autonomous Authorization Contract

Invoking this workflow explicitly authorizes the agent team to execute Phases 0 through 8 end-to-end, including:
- Creating the task branch from `origin/main`.
- Coordinating subagents and making reversible in-scope implementation decisions grounded in repository standards.
- Running focused tests, lint, typecheck, production build, and `git diff --check`.
- Creating Conventional Commits (with `Agent:`, `Model:`, and `Supporting-Agents:` trailers), pushing the task branch, and opening or updating a Pull Request against `main`.

The workflow is **never** authorized to:
- Merge a Pull Request into `main`.
- Push directly to `main`, force-push, rewrite published history, or skip Git hooks.
- Run `git add .`, `git add -A`, `git reset --hard`, or `git clean`.
- Override an accepted ADR, silently expand product scope, add unapproved dependencies, or commit secrets.
- Falsely report checks as passed when they did not run.

See `docs/agent-workflow/escalation-policy.md` for the exact list of mandatory escalation triggers and `docs/agent-workflow/execution-protocol.md` for fallback execution when native subagent tooling is unavailable.
