---
name: autonomous-engineering
description: End-to-end autonomous multi-agent engineering workflow for Engineering Atlas. Takes one user task from intake through product analysis, architecture, planning, parallel implementation, integration, independent QA/security/code review, bounded remediation, commit, push, and Pull Request creation without manual user coordination.
---

# Autonomous Multi-Agent Engineering Workflow

Invoke this skill (or use `/teamwork` with this workflow) when the user provides
a task and wants the full engineering team to drive it autonomously from intake
to a verified Pull Request against `main`.

## Single Source of Truth

This skill is the native Antigravity slash-command entrypoint
(`/autonomous-engineering`). Follow the canonical workflow and phase playbooks
without duplicating or inventing steps:

- Master workflow: `.agents/workflows/autonomous-engineering.md`
- Phase playbooks:
  - Phase 1 (Requirements): `.agents/workflows/autonomous-engineering/requirements.md`
  - Phase 2–3 (Architecture & Planning): `.agents/workflows/autonomous-engineering/planning.md`
  - Phase 4 (Implementation): `.agents/workflows/autonomous-engineering/implementation.md`
  - Phase 5 (Integration): `.agents/workflows/autonomous-engineering/integration.md`
  - Phase 6 (Verification & Review): `.agents/workflows/autonomous-engineering/verification.md`
  - Phase 7 (Remediation Loop): `.agents/workflows/autonomous-engineering/remediation.md`
  - Phase 8 (Release & PR): `.agents/workflows/autonomous-engineering/release.md`
- Canonical governance docs: `docs/agent-workflow/`
- Local run state template: `.context/TASK_STATE_TEMPLATE.md` (instantiate to `.context/runs/<task-id>.md`, gitignored)

## Orchestration Procedure

1. **Assume the `orchestrator` role** (`.agents/agents/orchestrator.md`).
2. **Run Phase 0 Preflight** (`git status`, `git fetch origin`, verify latest `origin/main`, preserve any unrelated local changes, create feature branch, initialize `.context/runs/<task-id>.md`).
3. **Execute Phases 1–8 automatically** by delegating via `invoke_subagent` (with `Model: "inherit"`) to:
   - `product-analyst` → `architecture-tech-lead` → `planner`
   - `implementer` (1..N in parallel waves with strictly disjoint `Files Owned`)
   - `qa-verification` + `independent-reviewer` + `security-performance` (when relevant) + domain specialists (`educational-content-reviewer` when `src/content/**` changes, `simulation-engineer` when simulations/labs change)
   - Bounded remediation loop (max 3 cycles per finding, max 2 integration retries)
   - `release-manager` (explicit staging, Conventional Commit with `Agent:`/`Model:`/`Supporting-Agents:` trailers, push, open/update PR against `main`)
4. **Do not stop after planning** and do not ask the user to invoke the next agent or approve routine in-scope decisions.
5. **Escalate only for genuine blockers** listed in `docs/agent-workflow/escalation-policy.md`.
6. **Fallback mode:** If running in an Antigravity environment without `invoke_subagent` or custom agent loading, execute the documented sequential role-switching fallback in `docs/agent-workflow/execution-protocol.md` (never pretend subagents ran in parallel if they did not).

## Absolute Safety Boundaries

- Never merge a Pull Request into `main`.
- Never use `git add .` / `git add -A`, `git reset --hard`, `git clean`, force-push, history rewrites, or `--no-verify`.
- Never run the full Vitest suite by default for ordinary tasks; follow the focused validation policy in `docs/agent-workflow/quality-gates.md`.
- Never claim a check passed unless it actually ran after the latest edit.
- Preserve all Engineering Atlas frontend-only, deterministic simulation, ADR, and local-lab honesty (`self-completed` vs `verified`) invariants.
