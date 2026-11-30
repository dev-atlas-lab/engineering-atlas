// Path progress calculation and state derivation engine (ADR-011).
// Pure TypeScript logic, deterministic, independent of React hooks.

import type {
  ConceptMeta,
  LearningPath,
  LearningPathModule,
  LearningPathStep,
  LabProgressStatus,
} from './types';
import { defaultRegistry, type ContentRegistry } from './registry';
import { resolvePathStep, type ResolvedPathStep, isAdvisoryPrerequisite } from './paths';
import {
  type PersistedProgressV2,
  isLabCompleteStatus,
  resolveLabStatus,
} from '../stores/progress-store';

export type StepUnitState = 'completed' | 'in-progress' | 'locked' | 'available';

export interface PrerequisiteStatus {
  readonly id: string;
  readonly title: string;
  readonly kind: 'step' | 'concept' | 'advisory';
  readonly met: boolean;
  readonly path?: string;
}

export interface PathStepState {
  readonly step: LearningPathStep;
  readonly resolved: ResolvedPathStep;
  readonly moduleIndex: number;
  readonly stepIndex: number;
  readonly executable: boolean;
  readonly status: StepUnitState;
  readonly isCompleted: boolean;
  readonly isInProgress: boolean;
  readonly isLocked: boolean;
  readonly isAvailable: boolean;
  readonly hasPlannedActivities: boolean;
  readonly plannedActivities: readonly import('./types').PathPlannedActivity[];
  readonly labStatus?: LabProgressStatus;
  readonly lessonStatus?: 'viewed' | 'completed';
  readonly prerequisites: readonly PrerequisiteStatus[];
  readonly targetUrl: string;
}

export interface ModuleProgress {
  readonly module: LearningPathModule;
  readonly moduleIndex: number;
  readonly totalSteps: number;
  readonly executableSteps: number;
  readonly completedSteps: number;
  readonly inProgressSteps: number;
  readonly plannedSteps: number;
  readonly totalPlannedActivities: number;
  readonly percentComplete: number;
  readonly isCompleted: boolean;
  readonly stepStates: readonly PathStepState[];
}

export interface NextStepRationale {
  readonly reason: 'in-progress' | 'first-available' | 'all-completed' | 'prerequisites-pending';
  readonly message: string;
  readonly detail?: string;
}

export interface RecommendedStep {
  readonly stepState: PathStepState;
  readonly rationale: NextStepRationale;
}

export interface PathProgressSummary {
  readonly pathId: string;
  readonly totalSteps: number;
  readonly executableSteps: number;
  readonly completedSteps: number;
  readonly inProgressSteps: number;
  readonly lockedSteps: number;
  readonly availableSteps: number;
  readonly plannedSteps: number;
  readonly totalPlannedActivities: number;
  readonly percentComplete: number;
  readonly isCompleted: boolean;
  readonly modules: readonly ModuleProgress[];
  readonly stepStatesById: ReadonlyMap<string, PathStepState>;
  readonly nextRecommendedStep?: RecommendedStep;
}

function isConceptCompleted(concept: ConceptMeta, progress: PersistedProgressV2): boolean {
  const lessonIds = (concept.lessons ?? []).map((l) => l.id);
  const labIds = (concept.labs ?? []).map((l) => l.id);

  if (lessonIds.length === 0 && labIds.length === 0) {
    return false;
  }

  const lessonsDone =
    lessonIds.length === 0 ||
    lessonIds.every((id) => progress.completedLessons[id]?.status === 'completed');
  const labsDone =
    labIds.length === 0 ||
    labIds.every((id) => isLabCompleteStatus(progress.labs[id]?.status));

  return lessonsDone && labsDone;
}

export function computeIsStepExecutable(
  step: LearningPathStep,
  resolved: ResolvedPathStep,
): boolean {
  if (step.labId) {
    return Boolean(resolved.lab && resolved.available);
  }
  if (step.lessonId) {
    return Boolean(resolved.lesson && resolved.available);
  }
  if (resolved.available && (!step.plannedActivities || step.plannedActivities.length === 0)) {
    return true;
  }
  return false;
}

function computeIsStepCompleted(
  step: LearningPathStep,
  resolved: ResolvedPathStep,
  progress: PersistedProgressV2,
  labStatus?: LabProgressStatus,
  lessonStatus?: 'viewed' | 'completed',
): boolean {
  if (step.labId) {
    return isLabCompleteStatus(labStatus);
  }
  if (step.lessonId) {
    return lessonStatus === 'completed';
  }
  if (resolved.conceptLocation && (!step.plannedActivities || step.plannedActivities.length === 0)) {
    return isConceptCompleted(resolved.conceptLocation.concept, progress);
  }
  return false;
}

function computeIsStepInProgress(
  step: LearningPathStep,
  progress: PersistedProgressV2,
  labStatus?: LabProgressStatus,
  lessonStatus?: 'viewed' | 'completed',
): boolean {
  if (step.labId) {
    const labRecord = progress.labs[step.labId];
    if (labStatus === 'in-progress' || labStatus === 'blocked') {
      return true;
    }
    if (labRecord) {
      const anyTaskActivity = Object.values(labRecord.taskProgress ?? {}).some(
        (t) =>
          t.completed ||
          Object.values(t.checklist ?? {}).some(Boolean) ||
          Object.values(t.verificationChecked ?? {}).some(Boolean),
      );
      if (anyTaskActivity) {
        return true;
      }
    }
  }

  if (step.lessonId) {
    if (lessonStatus === 'viewed') {
      return true;
    }
  }

  if (step.activityRefs) {
    for (const ref of step.activityRefs) {
      if (ref.kind === 'practice') {
        const pRecord = progress.practiceResults[ref.id];
        if (pRecord && (pRecord.status === 'attempted' || pRecord.status === 'passed')) {
          return true;
        }
      }
    }
  }

  const hasConceptPractice = Object.values(progress.practiceResults).some(
    (p) =>
      (p as { conceptId?: string }).conceptId === step.conceptId &&
      (p.status === 'attempted' || p.status === 'passed'),
  );
  if (hasConceptPractice) {
    return true;
  }

  return false;
}

function resolveStepPrerequisites(
  step: LearningPathStep,
  stepMap: Map<string, LearningPathStep>,
  stepCompletionMap: Map<string, boolean>,
  registry: ContentRegistry,
  progress: PersistedProgressV2,
  visitedSteps = new Set<string>(),
): PrerequisiteStatus[] {
  if (!step.prerequisites || step.prerequisites.length === 0) {
    return [];
  }

  const results: PrerequisiteStatus[] = [];

  for (const prereqId of step.prerequisites) {
    if (isAdvisoryPrerequisite(prereqId)) {
      results.push({
        id: prereqId,
        title: prereqId.replace(/^advisory[:\-_]\s*/i, '').trim() || prereqId,
        kind: 'advisory',
        met: true,
      });
      continue;
    }

    if (prereqId === step.id || visitedSteps.has(prereqId)) {
      // Cycle or direct self-dependency detected
      results.push({
        id: prereqId,
        title: prereqId,
        kind: 'step',
        met: false,
      });
      continue;
    }

    const prereqStep = stepMap.get(prereqId);
    if (prereqStep) {
      const resolvedPrereq = resolvePathStep(prereqStep, registry);
      const isCompleted = stepCompletionMap.get(prereqId) ?? false;
      const targetUrl =
        resolvedPrereq.labPath ??
        resolvedPrereq.lessonPath ??
        resolvedPrereq.conceptLocation?.path;

      results.push({
        id: prereqStep.id,
        title: prereqStep.title,
        kind: 'step',
        met: isCompleted,
        path: targetUrl,
      });
      continue;
    }

    const conceptLocation = registry.findConceptLocation(prereqId);
    if (conceptLocation) {
      const isCompleted = isConceptCompleted(conceptLocation.concept, progress);
      results.push({
        id: prereqId,
        title: conceptLocation.concept.title,
        kind: 'concept',
        met: isCompleted,
        path: conceptLocation.path,
      });
      continue;
    }

    // Missing / unknown prerequisite ID resolves as met: false gracefully
    results.push({
      id: prereqId,
      title: prereqId,
      kind: 'step',
      met: false,
    });
  }

  return results;
}

function selectNextRecommendedStep(
  executableSteps: readonly PathStepState[],
): RecommendedStep | undefined {
  if (executableSteps.length === 0) {
    return undefined;
  }

  const allCompleted = executableSteps.every((s) => s.status === 'completed');
  if (allCompleted) {
    return undefined;
  }

  // FR-4: Earliest in-progress step takes precedence to finish started work
  const inProgressStep = executableSteps.find((s) => s.status === 'in-progress');
  if (inProgressStep) {
    return {
      stepState: inProgressStep,
      rationale: {
        reason: 'in-progress',
        message: `Resume ${inProgressStep.step.title}`,
        detail: 'You have active progress on this step. Continue where you left off.',
      },
    };
  }

  // FR-5: Earliest available step with pedagogical rationale
  const availableStep = executableSteps.find((s) => s.status === 'available');
  if (availableStep) {
    const metPrereqs = availableStep.prerequisites.filter((p) => p.met && p.kind !== 'advisory');
    const detail =
      metPrereqs.length > 0
        ? `Builds on completed work in ${metPrereqs.map((p) => p.title).join(', ')}.`
        : 'Ready to begin your hands-on journey.';

    return {
      stepState: availableStep,
      rationale: {
        reason: 'first-available',
        message: `Next up: ${availableStep.step.title}`,
        detail,
      },
    };
  }

  return undefined;
}

export function computePathProgress(
  path: LearningPath,
  progress: PersistedProgressV2,
  registry: ContentRegistry = defaultRegistry,
): PathProgressSummary {
  const stepMap = new Map<string, LearningPathStep>();
  const stepResolvedMap = new Map<string, ResolvedPathStep>();
  const stepMetaMap = new Map<
    string,
    {
      moduleIndex: number;
      stepIndex: number;
      executable: boolean;
      labStatus?: LabProgressStatus;
      lessonStatus?: 'viewed' | 'completed';
      targetUrl: string;
    }
  >();
  const stepCompletionMap = new Map<string, boolean>();

  for (let m = 0; m < path.modules.length; m++) {
    const mod = path.modules[m]!;
    for (let s = 0; s < mod.steps.length; s++) {
      const step = mod.steps[s]!;
      stepMap.set(step.id, step);

      const resolved = resolvePathStep(step, registry);
      stepResolvedMap.set(step.id, resolved);

      const executable = computeIsStepExecutable(step, resolved);

      const labRecord = step.labId ? progress.labs[step.labId] : undefined;
      const labStatus = labRecord ? resolveLabStatus(labRecord) : undefined;
      const lessonRecord = step.lessonId ? progress.completedLessons[step.lessonId] : undefined;
      const lessonStatus = lessonRecord?.status;

      const isCompleted = computeIsStepCompleted(
        step,
        resolved,
        progress,
        labStatus,
        lessonStatus,
      );
      stepCompletionMap.set(step.id, isCompleted);

      const targetUrl =
        resolved.labPath ??
        resolved.lessonPath ??
        resolved.conceptLocation?.path ??
        `/paths/${path.id}`;

      stepMetaMap.set(step.id, {
        moduleIndex: m,
        stepIndex: s,
        executable,
        labStatus,
        lessonStatus,
        targetUrl,
      });
    }
  }

  const stepStatesById = new Map<string, PathStepState>();
  const moduleProgressList: ModuleProgress[] = [];

  for (let m = 0; m < path.modules.length; m++) {
    const mod = path.modules[m]!;
    const modStepStates: PathStepState[] = [];

    for (let s = 0; s < mod.steps.length; s++) {
      const step = mod.steps[s]!;
      const resolved = stepResolvedMap.get(step.id)!;
      const meta = stepMetaMap.get(step.id)!;
      const isCompleted = stepCompletionMap.get(step.id)!;

      const prerequisites = resolveStepPrerequisites(
        step,
        stepMap,
        stepCompletionMap,
        registry,
        progress,
        new Set([step.id]),
      );

      const isInProgress =
        !isCompleted &&
        computeIsStepInProgress(step, progress, meta.labStatus, meta.lessonStatus);

      let status: StepUnitState;
      if (isCompleted) {
        status = 'completed';
      } else if (isInProgress) {
        status = 'in-progress';
      } else {
        const allPrereqsMet = prerequisites.every((p) => p.met);
        status = allPrereqsMet ? 'available' : 'locked';
      }

      const stepState: PathStepState = {
        step,
        resolved,
        moduleIndex: m,
        stepIndex: s,
        executable: meta.executable,
        status,
        isCompleted: status === 'completed',
        isInProgress: status === 'in-progress',
        isLocked: status === 'locked',
        isAvailable: status === 'available',
        hasPlannedActivities: (step.plannedActivities?.length ?? 0) > 0,
        plannedActivities: step.plannedActivities ?? [],
        labStatus: meta.labStatus,
        lessonStatus: meta.lessonStatus,
        prerequisites,
        targetUrl: meta.targetUrl,
      };

      stepStatesById.set(step.id, stepState);
      modStepStates.push(stepState);
    }

    const totalSteps = modStepStates.length;
    const executableSteps = modStepStates.filter((st) => st.executable).length;
    const completedSteps = modStepStates.filter(
      (st) => st.executable && st.status === 'completed',
    ).length;
    const inProgressSteps = modStepStates.filter((st) => st.status === 'in-progress').length;
    const plannedSteps = modStepStates.filter((st) => !st.executable).length;
    const totalPlannedActivities = modStepStates.reduce(
      (sum, st) => sum + st.plannedActivities.length,
      0,
    );
    const percentComplete =
      executableSteps > 0 ? Math.round((completedSteps / executableSteps) * 100) : 0;
    const isCompleted = executableSteps > 0 && completedSteps >= executableSteps;

    moduleProgressList.push({
      module: mod,
      moduleIndex: m,
      totalSteps,
      executableSteps,
      completedSteps,
      inProgressSteps,
      plannedSteps,
      totalPlannedActivities,
      percentComplete,
      isCompleted,
      stepStates: modStepStates,
    });
  }

  const allStepStates = Array.from(stepStatesById.values());
  const totalSteps = allStepStates.length;
  const executableSteps = allStepStates.filter((st) => st.executable).length;
  const completedSteps = allStepStates.filter(
    (st) => st.executable && st.status === 'completed',
  ).length;
  const inProgressSteps = allStepStates.filter((st) => st.status === 'in-progress').length;
  const lockedSteps = allStepStates.filter((st) => st.status === 'locked').length;
  const availableSteps = allStepStates.filter((st) => st.status === 'available').length;
  const plannedSteps = allStepStates.filter((st) => !st.executable).length;
  const totalPlannedActivities = allStepStates.reduce(
    (sum, st) => sum + st.plannedActivities.length,
    0,
  );
  const percentComplete =
    executableSteps > 0 ? Math.round((completedSteps / executableSteps) * 100) : 0;
  const isCompleted = executableSteps > 0 && completedSteps >= executableSteps;

  const nextRecommendedStep = selectNextRecommendedStep(
    allStepStates.filter((st) => st.executable),
  );

  return {
    pathId: path.id,
    totalSteps,
    executableSteps,
    completedSteps,
    inProgressSteps,
    lockedSteps,
    availableSteps,
    plannedSteps,
    totalPlannedActivities,
    percentComplete,
    isCompleted,
    modules: moduleProgressList,
    stepStatesById,
    nextRecommendedStep,
  };
}
