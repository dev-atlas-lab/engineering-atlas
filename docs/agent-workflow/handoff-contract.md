# Agent Handoff Contract & Shared State Protocol

Every agent participating in Engineering Atlas's autonomous workflow communicates
through one standardized handoff schema and one canonical task state file
(`.context/runs/<task-id>.md`). Do not scatter duplicate status trackers across
multiple files.

---

## 1. Mandatory 12-Field Handoff Report Schema

Every subagent must conclude its response with all 12 fields below (using `None`
or `N/A` explicitly when a field does not apply):

```markdown
### Handoff Report
- **Task ID:** `TASK-YYYYMMDD-<slug>` (plus subtask ID e.g. `T2` if applicable)
- **Agent Role:** `<agent name>` (e.g. `product-analyst`, `implementer`, `qa-verification`)
- **Current Status:** `PROPOSED` | `DISCUSSION` | `ACCEPTED` | `IMPLEMENTING` | `IMPLEMENTED` | `VERIFYING` | `VERIFIED` | `BLOCKED` | `REJECTED`
- **Objective:** `<1-2 sentence statement of the assigned goal>`
- **Files Owned:** `<explicit paths assigned to this agent, or None (read-only)>`
- **Files Changed:** `<explicit paths created/modified, or None>`
- **Decisions Made:** `<key reversible decisions made within authority, with brief rationale>`
- **Dependencies:** `<upstream inputs consumed or downstream/external files needed>`
- **Validation Performed:** `<exact commands/checks executed with exit codes, plus skipped checks & reasons>`
- **Findings:** `<finding IDs with severity and file:line anchors, or None>`
- **Risks:** `<remaining edge cases, assumptions, pre-existing issues, or None>`
- **Next Recommended Action:** `<concrete next phase or action for orchestrator>`
```

---

## 2. Canonical Lifecycle Statuses (9 States)

| Status | Meaning |
|---|---|
| `PROPOSED` | Draft requirements, architecture, or execution plan submitted for Orchestrator acceptance |
| `DISCUSSION` | Active technical trade-off or cross-agent dependency being reconciled before acceptance |
| `ACCEPTED` | Approved by Orchestrator and ready for execution |
| `IMPLEMENTING` | Actively being edited by an assigned `implementer` |
| `IMPLEMENTED` | Implementation, unit tests, and focused local checks complete; awaiting integration and independent verification |
| `VERIFYING` | Under active QA, security/performance, specialist, or independent code review |
| `VERIFIED` | Independently verified against all `AC-*` with mandatory checks green and zero open `Blocker`/`Critical` findings |
| `BLOCKED` | Cannot proceed safely without Orchestrator reassignment, retry, or user escalation |
| `REJECTED` | Proposal, approach, or change rejected by Orchestrator (or user) and superseded or abandoned |

---

## 3. Status Transition Authority

Clear ownership prevents silent self-approval:

| Transition | Authorized Agent(s) | Guard Condition |
|---|---|---|
| `-> PROPOSED` | `product-analyst`, `architecture-tech-lead`, `planner`, `orchestrator` | Deliverable complete |
| `PROPOSED -> DISCUSSION` | `orchestrator`, `architecture-tech-lead`, `planner` | Cross-agent conflict or ambiguity needs reconciliation |
| `PROPOSED / DISCUSSION -> ACCEPTED` | **`orchestrator` only** | Consistent with ADRs, scope, and disjoint file ownership |
| `ACCEPTED -> IMPLEMENTING` | `orchestrator`, assigned `implementer` | Upstream wave dependencies satisfied |
| `IMPLEMENTING -> IMPLEMENTED` | Assigned `implementer` | Only `Files Owned` modified; focused local checks reported |
| `IMPLEMENTED -> VERIFYING` | **`orchestrator` only** | Phase 5 integration complete |
| `VERIFYING` (subagent report) | `qa-verification`, `security-performance`, `independent-reviewer`, domain specialists | Subagents report `Current Status: VERIFYING` with verdict (`PASS` / `PASS WITH NON-BLOCKING NOTES` / `FAIL`) or `BLOCKED`; they never promote the canonical task state to `VERIFIED` directly |
| `VERIFYING -> IMPLEMENTING` | **`orchestrator` only** | Remediation finding assigned (cycle count <= 3) |
| `VERIFYING -> VERIFIED` | **`orchestrator` only** (based on `qa-verification` + `independent-reviewer` evidence) | Mandatory checks green on final tree; zero open `Blocker`/`Critical` findings |
| `Any -> BLOCKED` | Any agent (triaged by `orchestrator`) | Blocker clearly documented in `Findings` / `Risks` |
| `Any -> REJECTED` | **`orchestrator` only** (or explicit user instruction) | Rationale recorded in `.context/runs/<task-id>.md` |

---

## 4. Communication & Coordination Rules

### Dependency Communication
- Upstream dependencies (`T2` depends on `T1`) are declared in `planner`'s DAG
  and recorded in `.context/runs/<task-id>.md`.
- If an `implementer` discovers an unplanned dependency on an unowned file
  mid-task, it **must not** edit the unowned file. It reports the exact symbol
  or file change needed under `Dependencies` and sets status to `BLOCKED` (if
  unable to finish) or `IMPLEMENTED` (with a clear integration note if its own
  files are complete). `orchestrator` assigns the shared edit sequentially in
  Phase 5.

### Assigning Findings
- All reviewers (`qa-verification`, `security-performance`,
  `independent-reviewer`, `educational-content-reviewer`, `simulation-engineer`)
  report findings to `orchestrator` only — never directly to `implementer` and
  never directly to the user.
- `orchestrator` logs every finding into the Finding Register in
  `.context/runs/<task-id>.md`, normalizes severity, assigns each actionable
  finding to the owning `implementer`, and tracks its retry counter (`0/3` ..
  `3/3`).

### Resolving Conflicting Recommendations
When two agents disagree (for example `architecture-tech-lead` vs.
`independent-reviewer`, or `educational-content-reviewer` vs. `implementer`):
1. `orchestrator` checks governing precedence:
   `CLAUDE.md` > Accepted ADRs (`docs/decisions/`) > `AGENTS.md` >
   `docs/engineering/AGENT_GIT_WORKFLOW.md` > local conventions.
2. If the conflict is routine and reversible within task scope, `orchestrator`
   decides, records the choice and rationale in `.context/runs/<task-id>.md`,
   and moves forward.
3. If the conflict touches an accepted ADR, breaking user-facing contract, or
   product scope, `orchestrator` escalates to the user per
   [escalation-policy.md](escalation-policy.md).

### Retrying Failed Tasks
- **Implementation failure (runtime error / incomplete edit):** `orchestrator`
  inspects the failure, sends corrective instructions via `send_message` (or
  spawns a clean `implementer` on the same `Files Owned`), up to **2 retries**
  before escalating.
- **Integration conflict:** Up to **2 integration retries** (see
  `.agents/workflows/autonomous-engineering/integration.md`).
- **Verification / review finding:** Up to **3 remediation cycles** per finding
  ID (see [quality-gates.md](quality-gates.md)).

### Single Source of Truth
- `.context/runs/<task-id>.md` is the **only** canonical run state file.
- Supporting artifacts (diffs, test logs, ADRs, PR drafts) are linked from it
  rather than duplicated across ad-hoc notes.
- `.context/runs/` is gitignored so ephemeral task state is never accidentally
  committed into feature branches.
