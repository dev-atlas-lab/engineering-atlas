# Autonomous Task Prompt Template

Copy, fill in the bracketed fields, and submit once in Antigravity (using
`/teamwork` or `/autonomous-engineering`). You do **not** need to coordinate
individual agents or approve routine phases.

---

## Option A — Native `/teamwork` Entrypoint (Recommended)

```text
/teamwork

Run the Engineering Atlas autonomous multi-agent workflow defined in
`.agents/workflows/autonomous-engineering.md` (and `.agents/skills/autonomous-engineering/SKILL.md`).

Task:
[Concise description of the engineering task or roadmap slice]

Context / References (optional):
- [Relevant ADR, doc, issue, or roadmap slice]

Constraints / Preferences (optional):
- [Any task-specific constraint beyond AGENTS.md and AGENT_GIT_WORKFLOW.md]

Execution expectations:
- Proceed autonomously through requirements, architecture, planning,
  implementation, integration, independent QA/review, bounded remediation,
  final verification, conventional commit, push, and Pull Request creation.
- Escalate only for genuine blockers per `docs/agent-workflow/escalation-policy.md`.
- Do NOT merge the Pull Request into `main`.
```

---

## Option B — Native `/autonomous-engineering` Skill Entrypoint

```text
/autonomous-engineering

Task:
[Concise description of the engineering task or roadmap slice]

Context / References (optional):
- [Relevant ADR, doc, issue, or roadmap slice]
```

---

## Option C — Plain-Language / Fallback Entrypoint (Environments Without `/teamwork`)

```text
Execute `.agents/workflows/autonomous-engineering.md` end-to-end for the
following Engineering Atlas task, using `docs/agent-workflow/execution-protocol.md`
(including its sequential fallback if subagent tools are unavailable):

Task:
[Concise description of the engineering task or roadmap slice]

Authorized through feature branch creation, conventional commit with
Agent/Model trailers, push, and Pull Request creation against `main`.
Do NOT merge into `main`.
```
