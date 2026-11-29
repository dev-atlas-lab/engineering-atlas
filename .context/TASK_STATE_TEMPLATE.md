# Autonomous Workflow Task State (Template)

> Copy this template to `.context/runs/<task-id>.md` at Phase 0 (Preflight).
> `.context/runs/` is gitignored so local workflow state persists across interruptions
> without ever being committed into feature PRs.
> This file is the **single canonical source of truth** for the active run.

---

## 1. Run Metadata

- **Task ID:** `TASK-YYYYMMDD-<short-slug>`
- **Current Phase:** `0-Preflight` | `1-Requirements` | `2-Architecture` | `3-Planning` | `4-Implementation` | `5-Integration` | `6-Verification` | `7-Remediation` | `8-Release` | `Done`
- **Overall Status:** `PROPOSED` | `DISCUSSION` | `ACCEPTED` | `IMPLEMENTING` | `IMPLEMENTED` | `VERIFYING` | `VERIFIED` | `BLOCKED` | `REJECTED`
- **Base Branch / SHA:** `origin/main` (`<sha>`)
- **Feature Branch:** `<type>/<scope>`
- **Primary Agent:** `<agent name>`
- **Model:** `<exact model or Unknown>`
- **Active Subagents (Conversation IDs):**
  - `product-analyst`: `<id or n/a>`
  - `architecture-tech-lead`: `<id or n/a>`
  - `planner`: `<id or n/a>`
  - `implementer-*`: `<id(s) or n/a>`
  - `qa-verification`: `<id or n/a>`
  - `security-performance`: `<id or n/a>`
  - `independent-reviewer`: `<id or n/a>`
  - `domain-specialists` (`educational-content-reviewer`, `simulation-engineer`): `<id(s) or n/a>`
  - `release-manager`: `<id or n/a>`

---

## 2. Requirements & Acceptance Criteria (`product-analyst`)

- **Status:** `PROPOSED` | `ACCEPTED` | `BLOCKED`
- **Objective:** `<1-3 sentences>`
- **Functional Requirements:**
  - `FR-1`: `<observable behavior>`
- **Non-Functional Requirements:**
  - `NFR-1`: `<accessibility, determinism, lazy-loading, or honesty constraint>`
- **In Scope:**
  - `<item>`
- **Out of Scope:**
  - `<item>`
- **Acceptance Criteria:**
  - `AC-1`: `<measurable criterion>`
  - `AC-2`: `<measurable criterion>`
- **Defaults Applied:**
  - `<reversible default and doc basis>`

---

## 3. Architecture & Technical Decisions (`architecture-tech-lead`)

- **Status:** `PROPOSED` | `ACCEPTED` | `BLOCKED`
- **Affected Modules:** `<paths>`
- **Decisions Made:**
  - `<decision + rationale + alternatives rejected>`
- **ADR Check:** `<compatible with ADR-xxx / new Proposed ADR required>`
- **Compatibility Impact:** `<domains, progressStore, tests>`

---

## 4. Execution Plan & Exclusive File Ownership (`planner`)

- **Status:** `PROPOSED` | `ACCEPTED`
- **Integration Order:** `<Wave 1 -> Wave 2 -> Shared Wiring>`
- **Applicable Review Panel:** `qa-verification`, `independent-reviewer`, `<optional: security-performance, educational-content-reviewer, simulation-engineer>`

| Task ID | Wave | Agent / Instance | Status | Objective | Files Owned (Exclusive) | Depends On | Mapped ACs | Integration Retries |
|---|---|---|---|---|---|---|---|---|
| `T1` | 1 | `implementer` | `ACCEPTED` | `<objective>` | `<explicit paths>` | None | `AC-1` | 0/2 |

### Shared-File Ownership Table

| Shared File Path | Designated Single Owner | Wave |
|---|---|---|
| `<path or None>` | `<Task ID / orchestrator>` | `<wave>` |

---

## 5. Finding Register & Remediation Tracker

| Finding ID | Source Agent | Severity | File / Anchor | Summary | Assigned To | Cycle | Status |
|---|---|---|---|---|---|---|---|
| `<QA-1 / REV-1 / SEC-1>` | `<agent>` | `Blocker` / `Critical` / `Major` / `Minor` / `Informational` | `<path:line>` | `<issue>` | `<T# / implementer>` | 0/3 | `OPEN` / `RESOLVED` / `DEFERRED` / `ESCALATED` |

---

## 6. Validation Ledger (Executed by Orchestrator, Audited by Read-Only QA)

- **Profile:** `application-code` | `docs-governance-only`
- **Commands Executed (on latest working tree):**
  - `<exact command>` — exit `<code>` — `<result summary>`
- **Checks Intentionally Skipped:**
  - `<check>` — `<reason>`
- **Pre-existing Failures (if any):**
  - `<failure + evidence>`

---

## 7. Release Record (`release-manager`)

- **Staged Files Verified:** `<explicit paths>`
- **Commit SHA:** `<sha>`
- **Commit Subject:** `<type>(<scope>): <summary>`
- **Push Status:** `<pushed / blocked>`
- **PR URL:** `<url or n/a>`
- **Known Risks / Non-Blocking Disclosures:** `<none or list>`
