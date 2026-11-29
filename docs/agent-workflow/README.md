# Autonomous Multi-Agent Engineering Workflow — Engineering Atlas

Engineering Atlas uses a reusable, autonomous multi-agent workflow that turns a
**single user task** into a verified, pushed Pull Request against `main` without
requiring the user to manually coordinate agents, approve routine handoffs, or
re-prompt between phases.

```text
One User Task -> Orchestrator -> Requirements -> Architecture -> Planning
  -> Parallel Implementation -> Integration -> Independent QA / Security / Review
  -> Bounded Remediation -> Final Verification -> Commit + Push -> Pull Request
```

> **Human-in-the-loop boundary:** The autonomous workflow is authorized to
> branch, implement, validate, commit, push, and open/update a PR. It is
> **never** authorized to merge into `main`, run destructive Git commands, or
> override accepted ADRs without explicit approval.

---

## Quick Start (One Prompt)

### Option 1 — Native `/teamwork` Entrypoint (Recommended in Antigravity)

Copy and submit once in Antigravity:

```text
/teamwork

Run the Engineering Atlas autonomous multi-agent workflow defined in
`.agents/workflows/autonomous-engineering.md` (and `.agents/skills/autonomous-engineering/SKILL.md`).

Task:
Implement [describe the approved Engineering Atlas task or roadmap slice]

Context / References:
- [Optional: ADR, spec, or roadmap slice]

Execution expectations:
- Proceed autonomously through requirements, architecture, planning,
  implementation, integration, independent QA/review, bounded remediation,
  final verification, conventional commit, push, and Pull Request creation.
- Escalate only for genuine blockers per `docs/agent-workflow/escalation-policy.md`.
- Do NOT merge the Pull Request into `main`.
```

### Option 2 — Native `/autonomous-engineering` Skill Entrypoint

Antigravity automatically discovers `.agents/skills/autonomous-engineering/SKILL.md`
as the `/autonomous-engineering` slash command (run `/skills reload` after
updating skill files):

```text
/autonomous-engineering

Task:
Implement [describe the approved Engineering Atlas task or roadmap slice]
```

Reusable prompt templates (including the plain-language fallback for environments
without `/teamwork`) live in [.context/TASK_PROMPT_TEMPLATE.md](../../.context/TASK_PROMPT_TEMPLATE.md).

---

## How Antigravity Loads and Invokes This System

Creating markdown files under `.agents/agents/` or `.agents/workflows/` does
**not** cause agents to run on their own. In Antigravity:

1. **Always-on & glob rules** (`.agents/rules/*.md`) load automatically into
   context (`project-core.md` and `testing-and-git.md` every turn; content,
   visualization, and simulation rules when matching files are touched).
2. **Skills** (`.agents/skills/<name>/SKILL.md`) are scanned natively and exposed
   both as `/<name>` slash commands and via `lookup_skill`. This is why the
   workflow provides `.agents/skills/autonomous-engineering/SKILL.md` alongside
   the modular phase playbooks in `.agents/workflows/autonomous-engineering/`.
3. **Custom agents** (`.agents/agents/*.md`) with `subagent: true` and a
   non-empty `description` are registered in Antigravity's subagent catalog. They
   execute **only** when the Orchestrator (or `/teamwork` session) explicitly
   invokes them via `invoke_subagent` (or registers their prompt dynamically via
   `define_subagent` when a runtime's static `.agents/agents/*.md` tool
   converter rejects legacy tool names), and continues them via `send_message`.
4. **Local run state** is persisted per run in `.context/runs/<task-id>.md`
   (created from `.context/TASK_STATE_TEMPLATE.md` and gitignored) so an
   interrupted workflow can resume cleanly without polluting feature PRs.

---

## Verified Antigravity Capabilities vs. Fallbacks

Every capability referenced by this workflow is verified against the actual
Antigravity runtime or paired with an explicit fallback:

| Capability | Verified Status | How Engineering Atlas Uses It |
|---|---|---|
| Custom agent definitions (`.agents/agents/*.md`) | **Discovered natively; runtime-dependent invocation** | Antigravity indexes all 9 core + 4 specialist/legacy definitions from `.agents/agents/*.md`. In remote devbox runtimes where static `.agents/agents/*.md` invocation fails with `no tool converter registered for read_file`, `orchestrator` loads the prompt from `.agents/agents/<name>.md` via **`define_subagent`** (verified working) and invokes it with `invoke_subagent`. |
| Dynamic subagent orchestration (`define_subagent`, `invoke_subagent`, `send_message`, `manage_subagents`) | **Verified native (live tested)** | Orchestrator registers/invokes role-scoped subagents (`enable_write_tools: false` — technically read-only — for all analysts, reviewers, and `qa-verification`; `enable_write_tools: true` only for `implementer` and `release-manager`), executes validation commands verbatim for QA audit, reuses idle subagents via `send_message`, and manages lifecycles |
| Shell-without-file-write subagent tier | **Unavailable in `define_subagent`** | `enable_write_tools: true` bundles file editing and shell execution. `qa-verification` therefore runs strictly read-only (`enable_write_tools: false`), while `orchestrator` executes QA-specified validation commands verbatim and forwards raw logs/exit codes to QA for independent audit; see [agent-architecture.md](agent-architecture.md) §4 |
| Parallel subagent execution | **Verified native** | Single `invoke_subagent` call launches independent implementers (disjoint files) or parallel review panels |
| Native Skills (`.agents/skills/<name>/SKILL.md`) | **Verified native** | `/autonomous-engineering` skill delegates directly to `.agents/workflows/autonomous-engineering.md` |
| `/teamwork` slash command | **Verified native** | User-facing entrypoint launching coordinated multi-agent execution |
| `/swarm` and `/run-workflow` commands | **Unavailable / not verified** | **Do not use.** Use `/teamwork` or `/autonomous-engineering` instead |
| Isolated subagent worktrees (`Workspace: "branch"` / `"share"`) | **Environment-dependent (unavailable in remote cloud devbox)** | Default to `Workspace: "inherit"` + strict disjoint file ownership + sequential waves for shared files; see [parallel-execution.md](parallel-execution.md) |
| Cross-session workflow state DB | **Not native** | Fallback: canonical markdown state file `.context/runs/<task-id>.md` (gitignored); see [execution-protocol.md](execution-protocol.md) |
| PR creation & push (`git push` + `gh pr create`) | **Verified in GitHub-connected VM** (`gh` CLI authenticated) | `release-manager` pushes feature branch and opens/updates PR; local GitHub MCP stays `--read-only`. If `gh` or push is unavailable, leaves verified local commit and returns fallback commands |

---

## Documentation Index

| Document | Purpose |
|---|---|
| [agent-architecture.md](agent-architecture.md) | Complete team topology, 9 core agents + domain specialists, enforced vs. prompt-level permission boundaries, and compatibility with existing agents |
| [execution-protocol.md](execution-protocol.md) | Full Phases 0–8 autonomous execution contract, resumability protocol, and fallback guide for environments without `/teamwork` or subagents |
| [handoff-contract.md](handoff-contract.md) | Mandatory 12-field handoff report schema, 9 lifecycle statuses, transition authority, conflict resolution, and single-source-of-truth state rules |
| [escalation-policy.md](escalation-policy.md) | Autonomous decision scope vs. mandatory escalation triggers and 4-part escalation format |
| [parallel-execution.md](parallel-execution.md) | Parallelization criteria, exclusive file ownership rules, shared-file single-owner policy, and `inherit` vs. worktree rules |
| [quality-gates.md](quality-gates.md) | Independent QA (read-only audit + orchestrator command execution), Security/Performance, Domain Specialists, Independent Reviewer, severity rubric, bounded retries, and Engineering Atlas validation profiles |
| [first-run-smoke-test.md](first-run-smoke-test.md) | Practical post-merge smoke-test procedure and observable-evidence checklist for validating the first real end-to-end autonomous task (not yet executed) |
| [troubleshooting.md](troubleshooting.md) | Diagnosing agent discovery, skill reloads, worktree errors, remediation loops, `gh`/MCP auth, PowerShell policy, and run resumption |

Canonical repository standards preserved alongside this workflow:
- [AGENTS.md](../../AGENTS.md) and [CLAUDE.md](../../CLAUDE.md)
- [docs/engineering/AGENT_GIT_WORKFLOW.md](../engineering/AGENT_GIT_WORKFLOW.md)
- [.agents/workflows/autonomous-engineering.md](../../.agents/workflows/autonomous-engineering.md)
