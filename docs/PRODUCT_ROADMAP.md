# Product Roadmap — Engineering Atlas

## Note on M2–M4 Scope (added during M2)

A later brief ("Cloud Fundamentals master implementation") asked for the entire Cloud Fundamentals domain — all 10 categories, visualizations, simulations, Azure/AWS mappings, labs, knowledge checks, and local progress tracking — built end-to-end, rather than phased across M2 (domain content), M3 (labs/simulations), and M4 (progress tracking) as originally planned below. Per CLAUDE.md's instruction not to silently override an approved decision, this is recorded explicitly rather than just proceeding:

**Resolution:** For Cloud Fundamentals specifically, M2/M3/M4's content is delivered together under one initiative, sequenced internally as documented slices (see `docs/decisions/ADR-006-reduced-state-management-footprint.md` and the M2 implementation plan) rather than as three separate milestones with separate sign-off gates. Each slice (platform foundation + Compute category first, then the remaining categories in batches) still gets its own verification pass and milestone report — the compression is about not re-litigating architecture three times, not about skipping the discipline those gates existed for. **M5+ (future domains beyond Cloud Fundamentals) is unaffected and still follows the original phased model below.**

The exit criteria for M2/M3/M4 below should now be read as the cumulative exit criteria for this combined initiative, reached incrementally slice by slice rather than milestone by milestone.

**Slice progress:**

| Slice | Categories | Status |
|---|---|---|
| 1 | Platform foundation, Compute | Merged |
| 2A | Global Infrastructure, Storage, Networking; concept status labels | Merged |
| 2A.1 | Per-concept content lazy loading (ADR-007); no new content | Merged |
| 2B | Identity and Access Management, Security | Merged |
| Viz | SVG-first visualization system (ADR-008); no new content | Merged |
| 2C | Load Balancing; Scalability and Reliability (Auto-Scaling, High Availability) | Merged |
| 2D | Monitoring and Observability (Observability Fundamentals, Metrics and Alerting, Logging, Distributed Tracing) | Merged |
| Final QA | Cloud Fundamentals QA & hardening audit (no new concepts); see `docs/CLOUD_FUNDAMENTALS_QA_REPORT.md` | Merged (`8b8d84a`, PR #9) |
| Completion | Cloud Computing Models (What is Cloud Computing, Service Models, Deployment Models); Disaster Recovery; Cloud Architecture Practitioner Track (34/34 active concepts) | Complete (`feat/cloud-fundamentals-completion`) |

The visualization phase is cross-cutting, not a content slice: it makes declarative SVG the default scene renderer, adds reusable SVG primitives and a documented standard (`docs/SVG_VISUALIZATION_STANDARD.md`), and moves React Flow off the eager lesson path. It adds no concepts, lessons, routes, or status changes.

Concept-level coverage is tracked in `docs/CLOUD_FUNDAMENTALS_CURRICULUM.md`.

### Kubernetes Fundamentals Slice Progress (M5+ Domain)

| Slice | Categories | Status |
|---|---|---|
| 3A | Foundations, Architecture, Workloads, Networking, Configuration (5 categories, 4 simulation labs) | Merged (`990cbad`, PR #10) |
| 3B | Pod Lifecycle, Scheduling, Resource Management, Scaling, Deployment Strategies (5 categories, 5 simulation labs) | Merged (`eb97552`, PR #11) |
| 3C | Networking Internals, Ingress & Traffic, Network Security, Identity & Access, Workload Security (5 categories, 5 simulation labs) | Merged (`e6dc7ee`, PR #12) |
| 3D | Storage Fundamentals, Storage Internals, Stateful Workloads, Data Reliability & Recovery, Production Storage Operations (5 categories, 5 simulation labs) | Merged (`3705b27`, PR #15) |

### Networking Fundamentals Slice Progress (M5+ Domain)

| Slice | Scope | Status |
|---|---|---|
| Complete | *Networking Fundamentals — From Zero to Cloud* (`networking-fundamentals`): 10 progressive categories, 24 active concepts, 9 deterministic simulations, 5 cross-platform local hands-on labs, 10 Practice Engine exercises, 1 Capstone Challenge Lab, and `networking-foundations-for-software-engineers` Learning Path; see `docs/NETWORKING_FUNDAMENTALS_CURRICULUM.md` | Complete (`feat/networking-fundamentals`) |

### Cross-Cutting Initiative — Provider-specific SVG Visual System (ADR-009)

Proposed architecture to add curated, official AWS, Azure, and Kubernetes SVG icons to provider-specific and comparison diagrams while keeping generic concept scenes on the existing SVG primitives (`docs/decisions/ADR-009-provider-specific-svg-visual-system.md`).

| Stage | Scope | Status |
|---|---|---|
| 1 | Architecture decision and asset governance (ADR-009, licensing verification, manifest/attribution rules) | Proposed |
| 2 | Official SVG asset registry (curated assets, `MANIFEST.json`, `ATTRIBUTIONS.md`, registry metadata) | Planned |
| 3 | Centralized visual resolver (`resolveNodeVisual`, context/asset compatibility, generic fallback) | Planned |
| 4 | Renderer integration (SVG topology/sequence scenes, component inspector, lazy React Flow scene) | Planned |
| 5 | Selective scene migration (Tier 1 provider scenes, Tier 2 Kubernetes scenes, Tier 3 comparison scenes) | Planned |
| 6 | Visual and accessibility QA (light/dark themes, keyboard/ARIA, 390×844 and 1440×900 viewports) | Planned |

### Cross-Cutting Initiative — Learning Experience Architecture: Lesson, Practice & Local Lab System (ADR-010 / ADR-011)

Proposed multi-domain architecture evolving Engineering Atlas along the **Learn → Visualize → Practice → Build → Verify** loop with a browser Practice Engine, an evolved Local Hands-on Lab Engine, versioned progress tracking, and a curated `LearningPath` overlay (`docs/architecture/learning-experience-architecture.md`, `docs/decisions/ADR-010-practice-and-local-lab-architecture.md`, `docs/decisions/ADR-011-learning-progress-and-path-model.md`).

| Slice | Scope | Status |
|---|---|---|
| Design | Architecture audit, Learning Experience / Practice / Local Lab specs, 14-lab Kubernetes track blueprint, ADR-010 & ADR-011 | Merged (`647927a`, PR #22) |
| A | Domain-neutral content registry (`src/content/registry.ts`), loaders (`src/content/loaders.ts`), `LearningPath` & activity reference types (`src/content/paths.ts`, `/paths/:pathId`), `LabPage` `LessonNav`, prerequisite & related concept links | Merged (`3a8c535`, PR #23) |
| B | Practice Engine MVP (`src/engines/practice/`), shared copyable `CodeBlock`, all 9 deterministic exercise validators (`yaml` lazy-loaded per ADR-005), `PracticeExerciseView`, `KnowledgeCheck` retry, 9 Kubernetes pilot exercises wired via `ActivityRef` | Merged (`ae30583`, PR #24) |
| C | Local Lab Engine foundation (extended contracts, upgraded `HandsOnLabView` with command descriptions/platforms/expected outputs/copy/starter-file downloads/structured troubleshooting/destructive cleanup warnings, `self-completed` semantics, and `progressStore` `totalTasks` bug fix) | Complete (`eab8316`, PR #25) |
| D | Kubernetes Local Lab MVP (Modules 1–2: Labs 1–6 — Local setup, `kubectl`, Pods, YAML, Deployments, Services — paired with YAML/CLI practice) | Merged (`9aa5375`, PR #28) |
| E | Unified progress schema v2 (`PersistedProgressV2` + pure v1→v2 migration), Home "Continue Learning" resume card, weak-area review, client-side JSON Export/Import | Merged (`250572e`, PR #29) |
| Learning Path | Structured Learning Path Experience connecting content hierarchy with PersistedProgressV2: deterministic 4-tier unit states (`completed`/`in-progress`/`locked`/`available`), honest `viewed` vs. `completed` separation, cycle-safe step prerequisites, next recommended step selector with pedagogical rationale, hero progress stats, and Home/ContinueLearningCard momentum integration | Merged (`0601205`, PR #30) |
| F1 | Expand Kubernetes Local Lab Track Module 3 (Labs 7–10: ConfigMaps/Secrets, PV/PVC/StorageClasses, Probes & Resources, Scheduling & Node Behavior) | Merged (`054ac78`, PR #31) |
| F2 | Expand Kubernetes Local Lab Track Module 4 (Labs 11–12: RBAC & ServiceAccounts, Ingress & Traffic Routing) | Merged (`b8891f1`, PR #32) |
| F3 | Expand Kubernetes Local Lab Track Module 5 (Labs 13–14: Troubleshooting & Observability, Helm Workflows) | Complete (Slice F3) |

### Cross-Cutting Initiative — Azure & AWS Comprehensive Service Coverage Audit & Curriculum Roadmap

Comprehensive baseline audit (`2026-12-07` vs. `origin/main`) of Engineering Atlas's Azure and AWS service depth across 15 cloud domains (`241` total items; `210` standalone cloud services) and multi-phase curriculum roadmap bridging from cross-cloud fundamentals (`D1`–`D3`) toward balanced Tier-1–3 engineering depth (`D3`–`D5`) and Cloud Practice Engine / emulator-backed labs:

- [Cloud Coverage Executive Summary](cloud/CLOUD_COVERAGE_EXECUTIVE_SUMMARY.md) — Verified baseline metrics, direct answers to the 10 audit questions, and Phase 1 immediate execution ticket
- [Service Coverage Matrix](cloud/SERVICE_COVERAGE_MATRIX.md) — Canonical 15-domain taxonomy and 15-dimension coverage assessment (`D0`–`D5`)
- [Cross-Cloud Service Mapping](cloud/CROSS_CLOUD_SERVICE_MAPPING.md) — Native-first Azure ↔ AWS comparisons across all priority anchors and domain pairings
- [Service Coverage Gap Analysis](cloud/SERVICE_COVERAGE_GAP_ANALYSIS.md) — Confirmed coverage, accuracy, lifecycle, Practice Engine, simulation-test, and architectural readiness findings
- [Service Curriculum Blueprint](cloud/SERVICE_CURRICULUM_BLUEPRINT.md) — Complexity tiering rules, 6-level curriculum architecture, contract mappings, and `D3`/`D4`/`D5` quality gates
- [Azure & AWS Curriculum Roadmap](cloud/AZURE_AWS_CURRICULUM_ROADMAP.md) — `P0`–`P3` prioritized 13-phase sequenced implementation plan and milestone coverage targets

## Milestone Overview

| Milestone | Focus | Status |
|---|---|---|
| M0 | Product Foundation | Complete |
| M1 | Application Shell & Core Engines | Complete (delivered via M1A + Slice 1) |
| M2 | First Learning Domain — Cloud Fundamentals | Complete (34/34 concepts active; Cloud Architecture Practitioner Track registered) |
| M3 | Interactive Labs & Simulations | Delivered incrementally (Slices 1–2D) |
| M4 | Progress Tracking & Knowledge Checks | Delivered incrementally (Slices 1–2D) |
| M5+ | Additional Domains (Kubernetes Fundamentals, Networking Fundamentals) | In progress (Kubernetes Slices 3A–3D + 14-lab track complete; Networking Fundamentals 24/24 concepts & Learning Path complete) |

---

## M0 — Product Foundation

Establish product direction, architecture, and content model.

**Deliverables:**
- Product brief and roadmap.
- UX principles and visual direction.
- Architecture documentation.
- Content model and cloud content structure.
- Visualization and lab engine specifications.
- Architecture Decision Records.
- Project-level CLAUDE.md.

**No code. No dependencies. No UI.**

---

## M1 — Application Shell & Core Engines

Build the foundational application structure and core engine interfaces.

**Planned scope:**
- Project initialization (Vite + React + TypeScript + Tailwind).
- Application shell: layout, navigation, routing.
- Domain explorer: browse domains, categories, concepts.
- Learning workspace: render lesson content and visualizations.
- Visualization engine: scene definition, component rendering, state transitions.
- Simulation engine: deterministic state, step controls, replay.
- Lab engine: metadata, instructions, task tracking, validation display.
- Persistence layer: local storage for progress and preferences.
- Base component library setup (shadcn/ui).

**Exit criteria:**
- An engineer can navigate to a concept and see a placeholder lesson.
- Visualization engine can render a simple scene with state transitions.
- Simulation engine supports step-forward/backward on a trivial simulation.
- Lab engine can display instructions and track task completion.

---

## M2 — First Learning Domain: Cloud Fundamentals

Build the first complete learning path.

**Planned scope:**
- Cloud Computing Models concept (full lesson).
- Global Infrastructure concept (interactive topology visualization).
- Virtual Machines concept (Azure VMs + EC2 comparison).
- At least one concept per remaining category (storage, networking, IAM, etc.).
- Provider comparison views.
- Content authoring workflow established.

**Exit criteria:**
- A complete learning path exists for Cloud Fundamentals.
- Each concept has at least: introduction, core concepts, provider implementations, and comparison.
- At least 3 concepts include interactive visualizations.

---

## M3 — Interactive Labs & Simulations

Add hands-on learning experiences.

**Planned scope:**
- At least 2 interactive simulation labs (browser-based).
- At least 2 local hands-on labs with full instructions.
- At least 2 architecture challenges.
- Lab completion tracking.
- Simulation replay and parameter controls.

**Exit criteria:**
- Engineers can complete a simulation lab entirely in the browser.
- Local labs have prerequisites, instructions, expected results, and validation checklists.
- Architecture challenges provide meaningful feedback on decisions.

---

## M4 — Progress Tracking & Knowledge Checks

Add learning continuity and self-assessment.

**Planned scope:**
- Learning progress persistence (IndexedDB).
- Concept completion tracking.
- Lab checkpoint saving.
- Knowledge check questions per concept.
- Learning path progress visualization.
- User preferences (theme, last visited).

**Exit criteria:**
- Progress persists across sessions.
- Engineers can see what they've completed and what remains.
- Knowledge checks provide immediate feedback.

---

## M5+ — Future Domains

The architecture supports expansion. Potential domains (not committed):

- Google Cloud Platform (third provider for cloud concepts).
- Docker & Container Internals.
- Kubernetes.
- Networking & Security.
- Backend Engineering.
- Database Internals.
- Distributed Systems.
- System Design.
- DevOps & Observability.

Each domain follows the same concept-first structure and reuses the core engines.

---

## Principles

- Each milestone is independently useful. No milestone depends on a future one being completed.
- Architecture decisions made early must support future domains without requiring rewrites.
- Content quality over content quantity. One excellent concept beats five shallow ones.
- Do not start a milestone without completing and reviewing the previous one.
