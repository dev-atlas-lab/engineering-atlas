# Phase 5 — Integration

**Owner:** `orchestrator` (executing directly or delegating to a single designated integration `implementer`).
**Input:** All `IMPLEMENTED` task reports from Phase 4.
**Output:** Coherent, conflict-free integrated working tree ready for independent verification.

## Steps

1. **Collect and inspect outputs.** Review every `implementer` handoff report, verifying that `Files Changed` is a subset of `Files Owned` for each task.
2. **Reconcile shared wiring files sequentially.** Apply any cross-task wiring changes (e.g., `src/content/registry.ts`, `src/content/loaders.ts`, `src/content/*/domain-loaders.ts`, `src/content/*/index.ts`, `src/app/routes.tsx`, shared docs, or barrel exports) under a single owner.
3. **Integrate worktrees (if used).** If an environment used isolated worktrees, merge them in the planner's integration order and clean up temporary worktrees safely (never using destructive resets on unmerged work).
4. **Handle integration conflicts (bounded retry: max 2):**
   - If a type mismatch, missing export, or merge conflict surfaces between two wave outputs:
     - **Retry 1:** `orchestrator` assigns a targeted fix to the owning `implementer` (via `send_message` on its `conversationID`) or resolves the shared seam directly.
     - **Retry 2:** If the conflict persists, re-consult `architecture-tech-lead` for a seam adjustment and apply the reconciled fix.
     - **After 2 failed integration retries:** Mark the affected task `BLOCKED` and escalate to the user with the exact conflict, options, and recommended resolution.
5. **Sanity diff check.** Inspect `git status` and `git diff --stat` to confirm no stray, untracked, or out-of-scope files exist before triggering Phase 6.
6. **Advance automatically** to Phase 6 (`verification.md`) and update task states to `VERIFYING` in `.context/runs/<task-id>.md`.
