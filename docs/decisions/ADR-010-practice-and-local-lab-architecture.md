# ADR-010: Practice Engine, Local Lab Evolution & Activity Decoupling

## Status

Proposed

## Context

Engineering Atlas currently delivers conceptual lessons, declarative SVG visualizations ([ADR-008](./ADR-008-svg-first-visualization.md)), deterministic browser simulations, architecture challenges, multiple-choice knowledge checks (`src/engines/assessment/knowledge-check.tsx`), and 3 basic local hands-on labs (`src/engines/lab/hands-on-lab-view.tsx`).

A codebase audit (`origin/main` at `ecfb3f9`) identified several architectural gaps blocking the evolution toward a full **Learn → Visualize → Practice → Build → Verify** engineering learning experience across Kubernetes, Docker, Cloud providers (Azure, AWS, GCP), Networking, Databases, and Backend Engineering:

1. **No interactive syntax, configuration, or CLI practice engine:** `KnowledgeCheck` supports only `single-choice`, `multi-select`, and `scenario` options, permanently locks after submission, offers no hints, and cannot validate YAML/JSON manifests, CLI commands, fill-in-the-blank syntax, code modifications, ordering/matching, or multi-step debugging.
2. **`HandsOnLabView` is under-featured for multi-step local tracks:** Only 3 hands-on labs exist (all in Cloud Fundamentals; 0 of 19 Kubernetes labs are hands-on). Existing content fields (`CommandBlock.description`, `CommandBlock.platform`, `LabTask.expectedOutput` in `src/content/types.ts`) are authored in content (e.g., `src/content/cloud-fundamentals/compute/containers.ts`) but not rendered by `HandsOnLabView`. There are no copy buttons, starter-file downloads, shell platform variants, structured troubleshooting blocks, verification commands, or structured cleanup steps.
3. **Activity coupling inside lessons:** Lessons embed `KnowledgeCheck` questions directly and have no lightweight, lazy-safe mechanism to reference reusable Practice exercises or Local Labs across lessons and curated tracks without duplicating definitions or violating per-concept chunking ([ADR-007](./ADR-007-per-concept-content-loading.md)).
4. **Hard frontend-only and dependency constraints:** Engineering Atlas must remain a frontend-only SPA ([ADR-001](./ADR-001-frontend-only.md)) with zero silent shell execution on the learner's machine, strict honesty about self-reported local lab completion, and disciplined bundle size ([ADR-005](./ADR-005-frontend-dependency-strategy.md)).

## Decision

Adopt a three-part engine architecture documented in [Learning Experience Architecture](../architecture/learning-experience-architecture.md), [Practice Engine & Validation Specification](../architecture/practice-and-validation-spec.md), and [Local Hands-on Lab Engine Specification](../architecture/local-lab-spec.md):

1. **Introduce a dedicated, pure-TypeScript-validated Practice Engine (`src/engines/practice/`):**
   - Separate active skill-building drills from `KnowledgeCheck` (conceptual checks) and `SimulationEngine` (deterministic multi-step system models).
   - Support 9 unified exercise types under one discriminated union (`choice`, `ordering`/`matching`, `fill-blank`, `yaml-config`, `json-config`, `cli-command`, `code-exercise`, `debugging`, `scenario-decision`) with progressive hints, reset-to-starter, and unlimited retries.
   - Keep all validators as pure, deterministic TypeScript functions (`(input, spec) => ValidationResult`) cleanly separated from React UI, tagging validation provenance explicitly (`client-deterministic`, `manual-self-check`, and a reserved unimplemented `future-server-verified` tag).
   - Reject full browser IDEs (Monaco Editor, CodeMirror) and browser terminals in favor of a lightweight accessible editor (`CodeExerciseEditor`) and shared copyable `CodeBlock`.

2. **Evolve `HandsOnLab` and `HandsOnLabView` in place rather than building a second lab engine:**
   - Extend `HandsOnLab`, `LabTask`, `CommandBlock`, `EnvironmentRequirement`, and `StarterFile` with strictly optional fields (setup commands, shell platform variants, expected outputs, verification commands, structured troubleshooting `symptom/likelyCause/recovery`, structured `cleanupSteps`, further challenges) so all existing Cloud Fundamentals hands-on labs work unchanged.
   - Preserve the strict frontend-only execution boundary: zero automatic local shell execution, explicit self-reported completion labeling (`self-completed`, never `verified`), and optional future local verification bridges treated strictly as separate out-of-scope extensions.

3. **Decouple reusable activities via eager-safe references under ADR-007:**
   - Lessons reference Practice exercises and Labs by globally unique ID (`practiceRefs`, `labRefs`) rather than duplicating bodies across lessons.
   - Practice and Lab bodies remain inside per-concept lazy chunks loaded through `concept-loaders.ts`; eager metadata files (`meta.ts`, `index.ts`) never import bodies.
   - Keep all engine contracts (`PracticeExercise`, `HandsOnLab`, `ValidationRule`, `EnvironmentRequirement`) 100% provider-neutral with zero AWS, Azure, Docker, or Kubernetes hardcoding.

## Reasoning

- **Clear separation of pedagogical concerns:** Conceptual recall (`KnowledgeCheck`), interactive syntax/CLI fluency (`PracticeEngine`), deterministic system modeling (`SimulationEngine`), and real local execution (`HandsOnLabView`) have distinct UX loops, validation rules, and honesty contracts. Cramming YAML editors into `KnowledgeCheck` or mixing browser simulations with real `kubectl` steps would blur boundaries and bloat components.
- **Zero wasted rewrite:** `HandsOnLabView` already exists, integrates with `LabPage` and `progressStore`, and follows the platform's honesty rules. Evolving it backward-compatibly fixes real bugs (`CommandBlock.description` / `expectedOutput` rendering) while serving Kubernetes, Docker, Cloud CLI, Networking, and Database labs identically.
- **Bundle and maintenance discipline:** Rejecting Monaco/CodeMirror prevents pulling hundreds of kilobytes onto lesson routes for 10–40 line YAML/CLI exercises and avoids mobile-keyboard/focus-trap accessibility regressions. Pure-TS validators are fast, deterministic, and straightforward to test in Vitest.

## Consequences

### Benefits

- Learners gain a complete **Learn → Visualize → Practice → Build → Verify** loop inside the existing frontend-only SPA.
- Practice validators and local lab schemas are unit-testable and reusable across Kubernetes, Docker, Azure, AWS, GCP, Networking, Databases, and Backend domains.
- Existing 30 Cloud Fundamentals concepts, 100+ Kubernetes concepts, 19 Kubernetes simulations, and 3 Cloud hands-on labs require zero mandatory migration.
- Eager entry bundle stays lean because practice and lab bodies stay in per-concept lazy chunks (ADR-007).

### Trade-offs & Mitigations

- **Two related interactive question surfaces (`KnowledgeCheck` vs. `PracticeEngine`):** Could confuse authors about where to put a question. *Mitigation:* Document crisp authoring criteria (comprehension check at end of lesson → `KnowledgeCheck`; active syntax/YAML/JSON/CLI/debugging drill → `PracticeEngine`) and share feedback/hint UI primitives.
- **Client-side validation cannot prove runtime cluster execution:** Static YAML/CLI validation catches structural and semantic mistakes, not cluster runtime errors (e.g., an image pull failure). *Mitigation:* Pair Practice exercises with real Local Hands-on Labs and clearly label browser checks as static/deterministic checks.
- **Potential small parser dependency in Slice B:** Structured YAML validation across multi-document Kubernetes manifests cannot rely on a brittle regex parser. *Mitigation:* Defer dependency selection to an explicit ADR-005 evaluation before Slice B (e.g., lazy-loaded `yaml` package vs. subset parser) and add zero dependencies in this ADR.

## Alternatives Considered

1. **Extend `KnowledgeCheck` into a monolithic assessment-and-practice engine.**
   - *Rejected:* Mixes locked comprehension scoring with multi-attempt syntax editing, YAML/CLI parsers, and hint workflows, complicating existing knowledge-check tests and bloating every concept that only needs simple conceptual questions.
2. **Embed Monaco Editor / CodeMirror + an in-browser container/WASM terminal.**
   - *Rejected:* Violates bundle discipline ([ADR-005](./ADR-005-frontend-dependency-strategy.md)), creates heavy browser memory/mobile UX issues, and still cannot faithfully replicate Docker Engine, multi-node `kind` Kubernetes clusters, or cloud CLIs.
3. **Build a separate `LocalLabEngine` alongside `HandsOnLabView`.**
   - *Rejected:* Duplicates layout, prerequisites, starter files, checklists, and progress wiring already present in `src/engines/lab/hands-on-lab-view.tsx`.
4. **Add a backend grading/sandbox service now.**
   - *Rejected:* Directly violates [ADR-001](./ADR-001-frontend-only.md) (frontend-only SPA) and introduces hosting, security, authentication, and cloud-cost liabilities out of scope for the platform.

## Migration and Compatibility

- **Backward compatibility:** All new fields on `LessonMeta`, `LessonBody`, `ConceptContentModule`, `HandsOnLab`, `LabTask`, `CommandBlock`, and `EnvironmentRequirement` are optional.
- **Incremental adoption:** Delivered across Slices A (types/registry), B (Practice Engine), C (`HandsOnLabView` evolution + `progressStore` multi-task fix), D (Kubernetes MVP Labs 1–6), and F (Kubernetes Labs 7–14 + Docker/Cloud reuse).
- **Existing content:** No existing Cloud Fundamentals or Kubernetes Fundamentals concepts break; the 3 existing Cloud hands-on labs immediately benefit from rendered command descriptions, expected outputs, and copy controls in Slice C.

## Unresolved Decisions and Future Considerations

1. **YAML parser selection (ADR-005 gate before Slice B):** Decide whether to adopt a small lazy-loaded YAML parser (such as `yaml`) for `yaml-config` validation so multi-document manifests, comments, and block scalars parse reliably.
2. **Syntax highlighting strategy (before Slice B):** Choose between a zero-dependency minimal tokenizer for `yaml`/`json`/`bash`/`dockerfile`/`sql` using CSS theme tokens vs. a strictly tree-shaken highlighter library.
3. **Optional future local verification bridge:** If automated verification of local `kind`/Docker/CLI labs is ever requested, it must be specified in a future ADR as an explicit, opt-in learner-installed companion tool exporting structured results — never silently invoked by the web app.

## Implementation Progress

- **Slice A (merged in PR #23, ADR remains `Proposed`):** Added `ActivityRef` (`practice`, `lab`, `visualization`, `knowledge-check`), extended `LessonKind` (`practical`, `troubleshooting`), added optional `LessonBody.activityRefs`, and implemented `validateActivityRefs` in `src/content/registry.ts`.
- **Slice B (merged in PR #24, ADR remains `Proposed`):** Resolved ADR-005 dependency gate (`yaml` lazy-loaded strictly inside Practice chunk; zero-dependency custom tokenizer + native `<textarea>` in shared `CodeBlock`), implemented the domain-neutral Practice Engine (`src/engines/practice/`) with deterministic validators for all 9 MVP exercise types, created `PracticeExerciseView` and lazy `LessonPracticeSection` (`src/components/practice/`), added `Retry` to `KnowledgeCheck`, and wired 9 Kubernetes pilot exercises via `src/content/practice-loaders.ts` and `yaml-manifests.ts` `activityRefs`.
- **Slice C (implemented, ADR remains `Proposed`):** Extended local lab contracts (`CommandBlock`, `LabTask`, `HandsOnLab`, `LabTroubleshootingItem`, `LabCleanupStep`, `LabCodeSnippet`), added safe client-side starter file downloads (`src/lib/download-file.ts`), upgraded `HandsOnLabView` to reuse shared `CodeBlock` and render command descriptions/platforms/variants, expected outputs, troubleshooting, and destructive cleanup warnings under strict `self-completed` semantics, and fixed the `progressStore` premature multi-task lab completion bug via `computeLabStatus` + `totalTasks`/`taskIds` (preserving v1 persistence compatibility).
- **Slice D (merged in PR #28, ADR remains `Proposed`):** Implemented Modules 1 & 2 (Labs 1–6) of the Kubernetes Local Lab Track with 6 full `HandsOnLab` definitions, starter manifests, cross-platform commands, and paired practice drills.
- **Slice F1 (merged in PR #31, ADR remains `Proposed`):** Implemented Module 3 (Labs 7–10: ConfigMaps & Secrets, PV/PVC/StorageClasses, Probes & Resources, Scheduling & Node Behavior) with 4 full `HandsOnLab` definitions, dedicated namespaces `atlas-lab-07` through `atlas-lab-10`, `WaitForFirstConsumer` dynamic volume testing, OOMKilled exit code 137, node scheduling and taint cleanup, and track progress denominator update to 11 executable steps.
- **Slice F2 (merged in PR #32, ADR remains `Proposed`):** Implemented Module 4 (Labs 11–12: RBAC & ServiceAccounts, Ingress & Traffic Routing) with 2 full `HandsOnLab` definitions, dedicated namespaces `atlas-lab-11` and `atlas-lab-12`, `kubectl auth can-i` positive/negative checks, projected token in-cluster API checks (200 OK vs 403 Forbidden), kind NGINX Ingress controller deployment, path-based routing (/web & /api), 404 vs 503 error diagnostics, and track progress denominator update to 13 executable steps.
- **Slice F3 (implemented, ADR remains `Proposed`):** Implemented Module 5 (Labs 13–14: Troubleshooting & Observability, Helm Workflows) with 2 full `HandsOnLab` definitions, dedicated namespaces `atlas-lab-13` and `atlas-lab-14`, structured diagnostic workflow (`get` -> `describe` -> `events` -> `logs --previous` -> ephemeral `curl`), multi-fault stack debugging (ImagePullBackOff, CrashLoopBackOff, CreateContainerConfigError, empty Service endpoints), standalone local Helm chart `atlas-demo`, client-side rendering with `helm template`, idempotent `helm upgrade --install`, revision inspection, and release rollback with `helm rollback`. Brings the Kubernetes Local Lab Track to 100% completion across all 14 executable steps.
