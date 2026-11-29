# Phase 1 — Product Analysis & Requirements

**Owner:** `product-analyst` (delegated by `orchestrator`)
**Input:** Raw user task prompt, repository docs (`AGENTS.md`, `CLAUDE.md`, `docs/PRODUCT_BRIEF.md`, `docs/PRODUCT_ROADMAP.md`, relevant specs).
**Output:** Handoff report in canonical 12-field format recorded in `.context/runs/<task-id>.md`.

## Steps

1. **Orchestrator delegates** the task prompt and repository context to `product-analyst` via `invoke_subagent` (`TypeName: "product-analyst"`, `Model: "inherit"`).
2. **`product-analyst` produces:**
   - Objective and user/learning outcome.
   - Functional requirements (`FR-1`, ...).
   - Non-functional requirements (`NFR-1`, ...) including accessibility, light/dark themes, deterministic behavior, lazy loading, and frontend-only honesty (`self-completed` vs `verified` for local labs).
   - Measurable Acceptance Criteria (`AC-1`, ...).
   - Explicit In-Scope and Out-of-Scope boundaries.
   - Reasonable, reversible defaults applied from existing docs.
3. **Clarification gate (`orchestrator`):**
   - If `product-analyst` returns `PROPOSED` with safe, documented defaults → `orchestrator` promotes requirements to `ACCEPTED`, records them in `.context/runs/<task-id>.md`, and proceeds immediately to Phase 2.
   - If `product-analyst` returns `BLOCKED` because user intent is materially ambiguous with no safe default (or conflicts with product direction) → `orchestrator` escalates to the user using the 4-part format in `docs/agent-workflow/escalation-policy.md`.
   - Do **not** escalate minor, reversible details.
