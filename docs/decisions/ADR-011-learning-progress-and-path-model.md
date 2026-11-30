# ADR-011: Learning Progress Schema & Learning Path Model

## Status

Implemented

## Context

Under [ADR-006](./ADR-006-reduced-state-management-footprint.md), Engineering Atlas maintains a single global Zustand store (`src/stores/progress-store.ts`) persisted locally to IndexedDB via `idb-keyval` under key `'engineering-atlas-progress'`.

Auditing the current codebase (`origin/main` at `ecfb3f9`) uncovered concrete limitations in progress tracking, domain registration, and cross-category navigation that must be solved cleanly before introducing Practice exercises and multi-module Local Lab tracks (such as the 14-lab [Kubernetes Local Lab Track](../architecture/kubernetes-local-lab-track.md)):

1. **Premature lab completion bug (`src/stores/progress-store.ts:157-169`):** `setLabTaskCompleted` derives lab completion from `Object.values(taskProgress).every((t) => t.completed)`. Because `taskProgress` only contains tasks the learner has interacted with so far, completing Task 1 immediately sets `lab.status = 'completed'` even when Tasks 2–N have never been touched.
2. **Unversioned progress schema & conflated signals:** Current persisted data has no `schemaVersion`, stores no `practiceResults`, `completedObjectives`, `lastVisited` location, or timestamps, and collapses "opened a lesson for 1 second" (`LessonPage` calls `markLessonComplete` immediately on mount) with active completion. `KnowledgeCheck` writes scores to `progressStore` but never hydrates prior answers back into the UI.
3. **Missing honesty distinction in lab status:** `LabProgress.status` currently uses `'completed'` uniformly for both automatically validated simulations and self-reported hands-on labs, and has no `'blocked'` state for local labs where a learner hits an environment issue and wants to revisit.
4. **No cross-category `LearningPath` overlay:** Content is strictly hierarchical (`Domain > Category > Concept > Lesson / Lab`). A progressive practical track like the 14-lab Kubernetes Local Lab Track spans 12+ categories across `kubernetes-fundamentals`, yet expanding the Level 1 sidebar (`src/app/layout/sidebar.tsx`) to list lessons, exercises, or lab steps would cause severe navigation bloat.
5. **Multi-domain registry coupling:** `domains`, `findDomain`, `findCategory`, `findConcept`, `findConceptById`, and `conceptLoaders` currently live inside `src/content/cloud-fundamentals/index.ts` and `concept-loaders.ts`, even though they already serve `kubernetes-fundamentals`.

## Decision

1. **Preserve the single `progressStore` footprint (ADR-006) and upgrade its schema to `PersistedProgressV2` (`schemaVersion: 2`):**
   - Separate four explicit learning dimensions without gamification (no XP, streaks, or leaderboards):
     - **Completion:** lesson `viewed` vs. `completed` (when explicit `completionCriteria` apply), local lab `self-completed` vs. `in-progress` vs. `blocked` vs. `not-started`.
     - **Correctness:** `knowledgeCheckResults` and `practiceResults` (status `not-started | attempted | passed`, attempts, hints used, timestamps).
     - **Mastery:** `completedObjectives` keyed by stable `LearningObjective.id` to surface weak areas for revisit.
     - **Verification honesty:** Local hands-on labs always resolve to `self-completed`, never `verified`; only deterministic Practice checks and Simulation rules emit automated `passed` results.
   - Fix `setLabTaskCompleted` by requiring explicit `totalTasks` on lab progress state (`completedCount === totalTasks && totalTasks > 0`).
   - Add `lastVisited` metadata (`path`, `kind`, `title`, `timestamp`) to power a **Continue Learning** card on `HomePage`.
   - Implement a pure, automatic `v1 → v2` in-memory migration inside `progressStore.load()` (preserving existing race-safe pre-load merge behavior) so existing learners lose zero progress.
   - Provide a client-side **Export / Import Progress JSON** control (validating `schemaVersion`) as a frontend-only portability safeguard.

2. **Introduce an optional, eager-safe `LearningPath` overlay without changing Level 1 sidebar depth:**
   - Model curated multi-category sequences as lightweight `LearningPath` / `LearningModule` metadata referencing existing concepts, lessons, practices, and labs by globally unique ID (`src/content/paths.ts`).
   - Keep Level 1 `Sidebar` strictly capped at **Domain > Category** plus an optional compact **"Learning Paths"** entry (1–3 featured tracks), never listing lessons, exercises, or lab tasks in the global sidebar.
   - Expose path overview pages (`/paths/:pathId`) and restore Level 2 `LessonNav` on `LabPage` (`src/pages/lab.tsx`) while surfacing existing `ConceptMeta.prerequisites` on `ConceptPage`.

3. **Extract domain-neutral content registry helpers (`src/content/registry.ts` and `src/content/loaders.ts`):**
   - Move `domains`, `findDomain`, `findCategory`, `findConcept`, `findConceptById`, and `conceptLoaders` out of `src/content/cloud-fundamentals/` into domain-neutral root modules while retaining backward-compatible re-exports from `src/content/cloud-fundamentals/` during migration.

## Reasoning

- **Respects ADR-006's discipline:** Practice progress, lab progress, objective mastery, and `lastVisited` are all part of the same cross-cutting, persisted learner state read by Home, Domain/Category/Path overviews, `LessonNav`, `PracticeView`, `KnowledgeCheck`, and `HandsOnLabView`. Extending `progressStore` with a versioned schema avoids splitting persisted state across multiple IndexedDB keys and stores.
- **Fixes a real user-facing bug early:** Passing `totalTasks` eliminates premature lab completion before 14 multi-task Kubernetes local labs are authored.
- **Prevents navigation overload as curriculum scales:** As Engineering Atlas grows across Cloud, Kubernetes, Docker, Networking, Databases, and Backend domains, keeping the global sidebar shallow while offering curated `LearningPath` indexes keeps both reference lookup and guided progression clean on desktop (`1440×900`) and mobile (`390×844`).
- **Clean multi-domain scaling:** Extracting `src/content/registry.ts` stops every new domain from depending on `cloud-fundamentals/`.

## Consequences

### Benefits

- Zero data loss for existing learners via deterministic `v1 → v2` migration.
- Honest, unambiguous progress indicators across lessons, knowledge checks, interactive practice drills, simulations, and self-reported local labs.
- Real "Continue Learning" resume flow and weak-area revisit visibility without any backend, database, or user accounts ([ADR-001](./ADR-001-frontend-only.md)).
- Curated tracks like the 14-lab Kubernetes Local Lab Track can span 12+ categories while reusing existing concept URLs and per-concept lazy chunks ([ADR-007](./ADR-007-per-concept-content-loading.md)).

### Trade-offs & Mitigations

- **IndexedDB remains browser-profile-scoped:** Switching browsers or clearing site data erases local progress. *Mitigation:* Add Export / Import Progress JSON in Slice E; per-record `updatedAt` timestamps also leave a clean migration seam if a future ADR ever approves optional cloud sync.
- **Changing lesson auto-complete semantics could surprise returning learners:** Currently opening a lesson marks it complete immediately (`src/pages/lesson.tsx:19-21`). *Mitigation:* Keep existing completed lessons migrated as `completed`, and only apply `viewed` vs. `completed` distinction to lessons that explicitly declare `completionCriteria` (such as required practice drills).
- **Backward-compatible re-exports add minor temporary indirection:** Keeping re-exports in `src/content/cloud-fundamentals/index.ts` avoids a wide import churn in Slice A; they can be cleaned up in a small follow-up refactor once all call sites import from `src/content/registry.ts`.

## Alternatives Considered

1. **Create separate Zustand stores (`practiceStore`, `labProgressStore`, `pathStore`).**
   - *Rejected:* Violates [ADR-006](./ADR-006-reduced-state-management-footprint.md), complicates atomic Export/Import and IndexedDB migration, and forces cross-store coordination for Concept/Path completion summaries.
2. **Make Learning Paths a new top-level hierarchy replacing `Domain > Category > Concept`.**
   - *Rejected:* Breaks all existing URLs (`/:domainId/:categoryId/:conceptId`), breaks reference browsing for experienced engineers, and forces duplication when one concept belongs to multiple tracks (e.g., *Containers* belongs to both Cloud Fundamentals and a future Docker track).
3. **Expand the Level 1 sidebar into a 4-level tree (`Domain > Category > Concept > Lesson/Lab`).**
   - *Rejected:* Unusable with 130+ concepts and 300+ lessons/labs; causes deep scroll fatigue and degrades mobile drawer UX.
4. **Keep unversioned progress JSON and patch fields ad hoc.**
   - *Rejected:* Leaves no safe way to upgrade `completedLessons` / `knowledgeCheckResults` shapes or validate imported JSON backups.

## Migration and Compatibility

- **Existing routes:** Zero existing URLs change. `/paths/:pathId` is strictly additive.
- **Existing progress records:** `v1` IndexedDB payloads lacking `schemaVersion` automatically upgrade in `load()` (`completedLessons[id]: true` → `{ status: 'completed', updatedAt }`; `labs[id].status: 'completed'` → `'self-completed'` for hands-on labs or preserved appropriately; `knowledgeCheckResults[c][q]: boolean` → `{ correct, attempts: 1, lastAttemptAt }`).
- **Rollout sequence:** Registry extraction + `LearningPath` types + `LabPage` `LessonNav` in **Slice A**; `totalTasks` bug fix in **Slice C**; `schemaVersion: 2` migration, Resume card, and JSON Export/Import in **Slice E**.

## Unresolved Decisions and Future Considerations

1. **Path-scoped vs. concept-owned lab URLs:** Confirm before Slice A whether standalone onboarding labs (e.g., *Lab 1: Local Kubernetes Environment Setup*) should attach to an existing concept (`what-is-kubernetes`) to keep zero new lab route patterns, or also support `/paths/:pathId/labs/:labId`. Current recommendation: attach to existing concepts and use `/paths/:pathId` strictly as a curated sequence overview.
2. **Lesson completion default for legacy lessons:** Confirm before Slice E whether lessons without `practiceRefs` continue marking `completed` on view/scroll or switch to an explicit "Mark lesson complete" button.
3. **Filtering / search in Domain Explorer:** As paths and domains grow, consider adding a lightweight client-side filter on `HomePage` / `DomainPage` (without introducing a heavy search library) in a post-Slice-F iteration.

## Implementation Progress

- **Slice A (implemented, PR #23):** Extracted domain-neutral `src/content/registry.ts` and `src/content/loaders.ts` (with backward-compatible re-exports under `src/content/cloud-fundamentals/`), implemented the `LearningPath` model and Kubernetes Local Lab Track pilot in `src/content/paths.ts`, added `/paths/:pathId` overview page and breadcrumbs, restored `LessonNav` on `LabPage`, and rendered safe prerequisite/related concept links via `ConceptRelations`.
- **Slice C (implemented, PR #25):** `setLabTaskCompleted` `totalTasks` bug fix, honest `self-completed` semantics, structured troubleshooting, destructive cleanup warnings, and command platform filters.
- **Slice D (implemented, PR #28):** Kubernetes Local Lab Track MVP (Labs 1–6).
- **Slice E (implemented, PR #29):** `PersistedProgressV2` (`schemaVersion: 2`), pure deterministic `v1 → v2` migration, pre-load write safety (`writesBeforeLoad`), local lab blocked state & reset progress confirmation, Home "Continue Learning" resume card, weak-area review, and client-side JSON Export/Import portability.
- **Learning Path Experience (implemented):** Pure deterministic path progress engine (`src/content/path-progress.ts`), cycle-safe step prerequisites, 4-tier unit states (`completed`, `in-progress`, `locked`, `available`), honest `viewed` vs. `completed` separation, next recommended step selector with pedagogical rationale, hero progress bar & metrics, and Home/ContinueLearningCard resume momentum. All decision points of ADR-011 are now fully delivered and verified.
