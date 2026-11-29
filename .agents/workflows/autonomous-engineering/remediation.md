# Phase 7 — Bounded Remediation & Re-Verification Loop

**Owners:** `orchestrator` (triage & assignment), `implementer` (fixes), `qa-verification` + `independent-reviewer` (fix verification).
**Input:** Findings returned from Phase 6 (`QA-*`, `REV-*`, `SEC-*`, `PERF-*`, specialist findings).
**Output:** Resolved findings verified on the updated tree, or explicit bounded escalation / non-blocking disclosure.

## Classification & Assignment

1. **`orchestrator` normalizes all findings** into the Finding Register in `.context/runs/<task-id>.md` using the canonical severities from `docs/agent-workflow/quality-gates.md`:
   - `Blocker` — must fix before release.
   - `Critical` — must fix before release.
   - `Major` — fix before release unless explicitly justified and non-blocking.
   - `Minor` — fix when cheap/safe; may be deferred and documented.
   - `Informational` — record for awareness; does not block release.
2. **Conflict resolution:** If two reviewers disagree on a routine trade-off, `orchestrator` resolves using `CLAUDE.md`, `AGENTS.md`, and accepted ADRs, recording the rationale in `.context/runs/<task-id>.md`.
3. **Assign fixes:** Reuse the owning `implementer` via `send_message` (or spawn a fresh `implementer` with explicit `Files Owned`) listing exact finding IDs, file anchors, and expected behavior. If multiple findings span disjoint files, remediate in parallel; if they overlap, remediate sequentially.

## Re-Verification

After `implementer` reports `IMPLEMENTED` for a remediation cycle:
1. `orchestrator` re-runs every affected test plus all mandatory final checks (`lint`, `typecheck`, `build`, `git diff --check` for Profile A; link/consistency/`git diff --check` for Profile B) verbatim on the post-fix tree and captures raw stdout/stderr, exit codes, and `git status`.
2. Send the post-fix diff and raw validation outputs to `qa-verification` (read-only, via `send_message`) and re-invoke `independent-reviewer` (and `security-performance` / specialist if their finding was remediated) to independently verify each finding ID is `RESOLVED` and no new regressions were introduced.
3. Increment the finding's `Retry Count` in `.context/runs/<task-id>.md`.

## Bounded Retry Policy (Anti-Loop Guard)

- **Maximum 3 remediation cycles per finding ID.**
- **Maximum 2 integration retries** for a persistent merge/interface conflict.

If a finding remains unresolved after 3 cycles:
- **Never** falsely mark the task `VERIFIED`.
- **If `Blocker` or `Critical` (or violates Git/safety/ADR rules):** Transition task to `BLOCKED`, stop before release, and escalate to the user with the finding history, attempted fixes, root cause, and recommended next step.
- **If `Major` (non-blocking) or `Minor` only:** Document the remaining risk transparently in `.context/runs/<task-id>.md` and in the PR's `Risks and Follow-up Work` section before proceeding to Phase 8.
