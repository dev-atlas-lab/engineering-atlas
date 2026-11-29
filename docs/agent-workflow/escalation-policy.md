# Escalation Policy — Autonomous vs. User-Gated Decisions

The autonomous engineering workflow exists so the user does **not** have to
babysit routine phases. Escalate only when a real boundary is crossed — never
use escalation as an excuse to pause routine work.

---

## 1. Routine Decisions the Orchestrator Makes Autonomously

`orchestrator` (advised by `product-analyst`, `architecture-tech-lead`, and
`planner`) proceeds **without** asking the user when **all** of the following
hold:

1. Existing architecture, ADRs, `CLAUDE.md`, and `AGENTS.md` provide clear
   direction.
2. The decision is **reversible** and strictly within the requested task scope.
3. No new runtime dependency, breaking persisted-data change, or destructive
   Git operation is involved.
4. No secrets, credentials, or elevated permissions are required.

Examples of routine decisions handled autonomously:
- Naming internal helpers, files, test fixtures, or feature branch names.
- Choosing how to decompose tasks into parallel vs. sequential waves.
- Selecting focused Vitest commands for changed modules.
- Resolving minor wording or formatting disagreements between reviewers.
- Applying reversible defaults grounded in existing Engineering Atlas docs.
- Running remediation cycles (up to 3 per finding) to fix QA or review defects.
- Creating the Conventional Commit, pushing the task branch, and opening/updating
  a PR against `main` during an authorized autonomous run.

---

## 2. Mandatory Escalation Triggers

`orchestrator` **must pause and escalate** to the user when any of the following
occurs:

1. **Material ambiguity with no safe default:** User intent could reasonably be
   implemented in mutually incompatible ways and no repository doc or roadmap
   spec resolves it.
2. **Major product direction shift:** The task implies starting an unapproved
   roadmap milestone, promoting `coming-soon` concepts to `available` without
   explicit request, or altering core UX principles.
3. **Conflict with an accepted ADR or core platform invariant:** Satisfying the
   task would require violating an accepted ADR (`ADR-001`–`ADR-008` — e.g.,
   adding a backend/API per ADR-001, adding an unapproved dependency such as
   Motion/D3/MDX/Monaco per ADR-005, breaking per-concept lazy loading per
   ADR-007, or replacing declarative SVG defaults per ADR-008) or a hard
   constraint in `CLAUDE.md` / `AGENTS.md` (such as claiming automatic local
   lab verification, also reflected in currently Proposed ADR-010).
4. **Breaking external or persisted-data contracts:** Changing URL routes
   without redirects, breaking `progressStore` IndexedDB/LocalStorage v1/v2
   compatibility, or mutating shared public content contracts destructively.
5. **Destructive Git or repository operations:** Any request or condition
   involving `git reset --hard`, `git clean`, force-push, published history
   rewrites, `--no-verify`, deleting remote branches, deleting/renaming
   important files (`CLAUDE.md`, `AGENTS.md`, `package.json`, ADRs, `meta.ts`,
   `index.ts`, `src/content/types.ts`), or merging into `main`.
6. **Secrets, credentials, or sensitive data:** Any encounter with tokens,
   private keys, `.env*` secrets, or live `.agents/mcp_config.json` data.
7. **Missing permissions or environment blockers:** Required tools, push
   credentials, or remote permissions are unavailable and cannot be safely
   worked around.
8. **Exhausted retry budget on a blocking defect:** A `Blocker` or `Critical`
   finding survives 3 remediation cycles, or an integration conflict survives 2
   integration retries.
9. **Unrelated uncommitted local work conflicting with task scope:** Pre-existing
   uncommitted edits overlap files required by the task and cannot be cleanly
   isolated without risking loss of user work.

---

## 3. Required 4-Part Escalation Format

When escalating, `orchestrator` must save current progress to
`.context/runs/<task-id>.md` (setting status to `BLOCKED`) and present **only**
the concise 4-part prompt below:

1. **Blocker:** Exact factual description of what triggered the escalation (with
   file paths, ADR number, or finding IDs).
2. **Recommended default:** The safest, most consistent option and why.
3. **Impact of proceeding:** Concrete trade-offs, risks, or compatibility
   effects of each option.
4. **Minimum question:** The single smallest decision required from the user to
   unblock execution.

Once the user responds, `orchestrator` updates `.context/runs/<task-id>.md` and
resumes the remaining phases automatically through PR creation.
