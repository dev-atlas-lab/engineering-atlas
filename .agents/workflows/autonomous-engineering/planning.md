# Phase 2 & 3 — Architecture Decisions & Task Planning

**Owners:** `architecture-tech-lead` (Phase 2), then `planner` (Phase 3), coordinated by `orchestrator`.
**Input:** Accepted requirements and `AC-*` from `.context/runs/<task-id>.md`.
**Output:** Accepted technical design, ADR compliance verdict, execution DAG, and exclusive file ownership matrix in `.context/runs/<task-id>.md`.

## Phase 2 — Architecture & Technical Decisions

1. **Orchestrator delegates** accepted requirements to `architecture-tech-lead` (`Model: "inherit"`).
2. **`architecture-tech-lead` inspects the codebase and produces:**
   - Affected modules, layers, and contracts.
   - Design alternatives evaluated and the recommended approach.
   - ADR and backward-compatibility check (verifying accepted ADRs `ADR-001`–`ADR-008`, active direction in currently Proposed `ADR-009`–`ADR-011`, existing domains, and `progressStore` compatibility).
   - Identification of whether a new `Proposed` ADR is required (only for material architectural changes — never for trivial details).
   - Shared-file vs. parallelizable module boundaries and focused test targets.
3. **Architecture gate (`orchestrator`):**
   - If compatible with accepted ADRs and within scope → mark architecture `ACCEPTED` and proceed to Phase 3.
   - If the task conflicts with an accepted ADR, requires a new runtime dependency without prior approval, or introduces a breaking contract on persisted user data → mark `BLOCKED` and escalate to the user per `docs/agent-workflow/escalation-policy.md`.

## Phase 3 — Task Planning & Exclusive Ownership

1. **Orchestrator delegates** accepted requirements + architecture guidance to `planner` (`Model: "inherit"`).
2. **`planner` produces:**
   - Right-sized tasks (`T1`, `T2`, ...) mapped to `AC-*`.
   - Sequential execution waves (`Wave 1`, `Wave 2`, ...).
   - **Exclusive `Files Owned` per task within each wave** — zero overlapping file paths across concurrent tasks.
   - Single designated owner for every shared file (`types.ts`, `registry.ts`, `loaders.ts`, `domain-loaders.ts`, `index.ts`, `meta.ts`, `routes.tsx`, `progress-store.ts`, `AGENTS.md`).
   - Integration order and applicable verification panel (`qa-verification`, `independent-reviewer`, plus `security-performance`, `educational-content-reviewer`, and/or `simulation-engineer` when relevant).
3. **Planning gate (`orchestrator`):**
   - Verify zero ownership overlaps in any parallel wave.
   - Promote plan to `ACCEPTED`, persist the task table to `.context/runs/<task-id>.md`, and proceed immediately to Phase 4.
