import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import type { LabProgressStatus } from '../content/types';

export type { LabProgressStatus };

export interface LabTaskProgress {
  readonly taskId: string;
  readonly completed: boolean;
  readonly checklist: Record<string, boolean>;
  readonly verificationChecked?: Record<string, boolean>;
}

export type LabTaskProgressV2 = LabTaskProgress;

export interface LabProgressRecordV2 {
  readonly labId: string;
  readonly status: LabProgressStatus;
  readonly totalTasks?: number;
  /** Authoritative list of required task IDs when known from the lab definition.
   *  Stored optionally so legacy v1 records remain 100% compatible. */
  readonly taskIds?: string[];
  readonly startedAt?: string;
  readonly updatedAt?: string;
  readonly completedAt?: string;
  readonly taskProgress: Record<string, LabTaskProgress>;
}

export type LabProgress = LabProgressRecordV2;

export interface LabCompletionOptions {
  /** Total number of required tasks in the lab definition. */
  totalTasks?: number;
  /** Authoritative list of required task IDs from the lab definition (preferred). */
  taskIds?: readonly string[];
  /** Status label to assign when every required task is complete.
   *  Local hands-on labs pass `'self-completed'`; legacy callers default to `'completed'`. */
  completionStatus?: 'self-completed' | 'completed';
}

export interface LessonProgressRecord {
  readonly status: 'viewed' | 'completed';
  readonly updatedAt: string;
}

export interface LearningObjectiveProgress {
  readonly objectiveId: string;
  readonly mastered: boolean;
  readonly updatedAt?: string;
}

export interface KnowledgeCheckProgressRecord {
  readonly correct: boolean;
  readonly attempts: number;
  readonly lastAttemptAt: string;
  readonly selectedOptionIds?: readonly string[];
  readonly objectiveId?: string;
}

export type PracticeProgressStatus = 'not-started' | 'attempted' | 'passed';

export interface PracticeProgressRecord {
  readonly exerciseId: string;
  readonly status: PracticeProgressStatus;
  readonly attempts: number;
  readonly hintsUsed: number;
  readonly lastSubmittedAt?: string;
  readonly objectiveId?: string;
}

export interface LastVisitedRecord {
  readonly path: string;
  readonly kind: 'lesson' | 'practice' | 'lab' | 'concept';
  readonly title: string;
  readonly domainId?: string;
  readonly categoryId?: string;
  readonly conceptId?: string;
  readonly timestamp: string;
}

export interface PersistedProgressV2 {
  readonly schemaVersion: 2;
  readonly completedLessons: Record<string, LessonProgressRecord>;
  readonly completedObjectives: Record<string, true>;
  readonly knowledgeCheckResults: Record<string, Record<string, KnowledgeCheckProgressRecord>>;
  readonly practiceResults: Record<string, PracticeProgressRecord>;
  readonly labs: Record<string, LabProgressRecordV2>;
  readonly lastVisited?: LastVisitedRecord;
}

export const EPOCH_ISO = '1970-01-01T00:00:00.000Z';

export function emptyPersistedV2(): PersistedProgressV2 {
  return {
    schemaVersion: 2,
    completedLessons: {},
    completedObjectives: {},
    knowledgeCheckResults: {},
    practiceResults: {},
    labs: {},
  };
}

function normalizeTaskIds(taskIds?: readonly string[]): string[] | undefined {
  if (taskIds === undefined) return undefined;
  return [...new Set(taskIds)];
}

function sameStringArray(a?: readonly string[], b?: readonly string[]): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((item, idx) => item === b[idx]);
}

function hasTaskActivity(task: LabTaskProgress | undefined): boolean {
  if (!task) return false;
  return (
    task.completed ||
    Object.values(task.checklist ?? {}).some(Boolean) ||
    Object.values(task.verificationChecked ?? {}).some(Boolean)
  );
}

function hasAnyLabActivity(taskProgress: Record<string, LabTaskProgress>): boolean {
  return Object.values(taskProgress).some(hasTaskActivity);
}

/** Single source of truth for whether a lab status represents completion. */
export function isLabCompleteStatus(status: LabProgressStatus | undefined): boolean {
  return status === 'self-completed' || status === 'completed';
}

/** Deterministically computes lab status from the full task definition rather
 *  than only the subset of tasks the learner has interacted with so far.
 *  - When `taskIds` is supplied (preferred), IDs are deduplicated and ONLY
 *    required task IDs count toward completion or activity; obsolete task IDs
 *    are ignored and empty `taskIds` always returns `'not-started'`.
 *  - When only `totalTasks` is supplied, zero/negative totals never complete. */
export function computeLabStatus(
  taskProgress: Record<string, LabTaskProgress>,
  options: LabCompletionOptions = {},
): LabProgressStatus {
  const doneStatus = options.completionStatus ?? 'completed';
  const uniqueTaskIds = normalizeTaskIds(options.taskIds);

  if (uniqueTaskIds !== undefined) {
    if (uniqueTaskIds.length === 0) {
      return 'not-started';
    }
    const allDone = uniqueTaskIds.every((id) => taskProgress[id]?.completed === true);
    if (allDone) return doneStatus;
    const anyRequiredActivity = uniqueTaskIds.some((id) => hasTaskActivity(taskProgress[id]));
    return anyRequiredActivity ? 'in-progress' : 'not-started';
  }

  if (options.totalTasks !== undefined) {
    if (options.totalTasks <= 0) {
      return 'not-started';
    }
    const completedCount = Object.values(taskProgress).filter((t) => t.completed).length;
    if (completedCount >= options.totalTasks) return doneStatus;
    return hasAnyLabActivity(taskProgress) ? 'in-progress' : 'not-started';
  }

  // Legacy fallback when neither taskIds nor totalTasks was supplied.
  const entries = Object.values(taskProgress);
  if (entries.length === 0) return 'not-started';
  if (entries.every((t) => t.completed)) return doneStatus;
  return hasAnyLabActivity(taskProgress) ? 'in-progress' : 'not-started';
}

/** Shared status resolver for UI components (LessonNav, HandsOnLabView).
 *  Evaluates stored progress against authoritative taskIds/totalTasks when
 *  available so navigation and lab detail always display consistent status. */
export function resolveLabStatus(
  lab: LabProgressRecordV2 | undefined,
  options: LabCompletionOptions = {},
): LabProgressStatus {
  if (!lab) return 'not-started';
  if (lab.status === 'blocked') return 'blocked';

  const taskIds = normalizeTaskIds(options.taskIds ?? lab.taskIds);
  const totalTasks = taskIds !== undefined ? taskIds.length : (options.totalTasks ?? lab.totalTasks);
  const completionStatus =
    options.completionStatus ?? (lab.status === 'self-completed' ? 'self-completed' : 'completed');

  if (taskIds !== undefined || totalTasks !== undefined) {
    const computed = computeLabStatus(lab.taskProgress, {
      taskIds,
      totalTasks,
      completionStatus,
    });
    // Never silently upgrade an incomplete stored record to completed on read.
    if (!isLabCompleteStatus(lab.status) && isLabCompleteStatus(computed)) {
      return lab.status;
    }
    return computed;
  }

  return lab.status;
}

/** Pure deterministic migration from V1 (or unversioned/corrupt payload) to V2.
 *  Uses EPOCH_ISO as fallback timestamp without any non-deterministic side effects.
 *  Never downgrades legacy completed lessons. */
export function migrateProgressV1ToV2(raw: unknown): PersistedProgressV2 {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return emptyPersistedV2();
  }

  const obj = raw as Record<string, unknown>;

  // Idempotency: if already schemaVersion 2, normalize and return
  if (obj.schemaVersion === 2) {
    const completedLessons: Record<string, LessonProgressRecord> = {};
    if (obj.completedLessons && typeof obj.completedLessons === 'object' && !Array.isArray(obj.completedLessons)) {
      for (const [id, rec] of Object.entries(obj.completedLessons as Record<string, unknown>)) {
        if (rec && typeof rec === 'object') {
          const r = rec as Record<string, unknown>;
          completedLessons[id] = {
            status: r.status === 'viewed' ? 'viewed' : 'completed',
            updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : EPOCH_ISO,
          };
        } else if (rec === true) {
          completedLessons[id] = { status: 'completed', updatedAt: EPOCH_ISO };
        }
      }
    }

    const completedObjectives: Record<string, true> = {};
    if (obj.completedObjectives && typeof obj.completedObjectives === 'object' && !Array.isArray(obj.completedObjectives)) {
      for (const [id, val] of Object.entries(obj.completedObjectives as Record<string, unknown>)) {
        if (val === true) {
          completedObjectives[id] = true;
        }
      }
    }

    const knowledgeCheckResults: Record<string, Record<string, KnowledgeCheckProgressRecord>> = {};
    if (obj.knowledgeCheckResults && typeof obj.knowledgeCheckResults === 'object' && !Array.isArray(obj.knowledgeCheckResults)) {
      for (const [lessonId, questions] of Object.entries(obj.knowledgeCheckResults as Record<string, unknown>)) {
        if (questions && typeof questions === 'object' && !Array.isArray(questions)) {
          knowledgeCheckResults[lessonId] = {};
          for (const [qId, qVal] of Object.entries(questions as Record<string, unknown>)) {
            if (qVal && typeof qVal === 'object') {
              const q = qVal as Record<string, unknown>;
              knowledgeCheckResults[lessonId][qId] = {
                correct: Boolean(q.correct),
                attempts: typeof q.attempts === 'number' && q.attempts > 0 ? q.attempts : 1,
                lastAttemptAt: typeof q.lastAttemptAt === 'string' ? q.lastAttemptAt : EPOCH_ISO,
                ...(Array.isArray(q.selectedOptionIds) ? { selectedOptionIds: q.selectedOptionIds.map(String) } : {}),
                ...(typeof q.objectiveId === 'string' ? { objectiveId: q.objectiveId } : {}),
              };
            } else if (typeof qVal === 'boolean') {
              knowledgeCheckResults[lessonId][qId] = {
                correct: qVal,
                attempts: 1,
                lastAttemptAt: EPOCH_ISO,
              };
            }
          }
        }
      }
    }

    const practiceResults: Record<string, PracticeProgressRecord> = {};
    if (obj.practiceResults && typeof obj.practiceResults === 'object' && !Array.isArray(obj.practiceResults)) {
      for (const [exId, rec] of Object.entries(obj.practiceResults as Record<string, unknown>)) {
        if (rec && typeof rec === 'object') {
          const p = rec as Record<string, unknown>;
          const status: PracticeProgressStatus =
            p.status === 'passed' ? 'passed' : p.status === 'attempted' ? 'attempted' : 'not-started';
          practiceResults[exId] = {
            exerciseId: typeof p.exerciseId === 'string' ? p.exerciseId : exId,
            status,
            attempts: typeof p.attempts === 'number' ? p.attempts : 0,
            hintsUsed: typeof p.hintsUsed === 'number' ? p.hintsUsed : 0,
            ...(typeof p.lastSubmittedAt === 'string' ? { lastSubmittedAt: p.lastSubmittedAt } : {}),
            ...(typeof p.objectiveId === 'string' ? { objectiveId: p.objectiveId } : {}),
          };
        }
      }
    }

    const labs: Record<string, LabProgressRecordV2> = {};
    if (obj.labs && typeof obj.labs === 'object' && !Array.isArray(obj.labs)) {
      for (const [labId, labVal] of Object.entries(obj.labs as Record<string, unknown>)) {
        if (labVal && typeof labVal === 'object') {
          const l = labVal as Record<string, unknown>;
          const rawStatus = String(l.status);
          const status: LabProgressStatus =
            rawStatus === 'completed' ||
            rawStatus === 'self-completed' ||
            rawStatus === 'in-progress' ||
            rawStatus === 'blocked'
              ? (rawStatus as LabProgressStatus)
              : 'not-started';

          const taskProgress: Record<string, LabTaskProgress> = {};
          if (l.taskProgress && typeof l.taskProgress === 'object' && !Array.isArray(l.taskProgress)) {
            for (const [tId, tVal] of Object.entries(l.taskProgress as Record<string, unknown>)) {
              if (tVal && typeof tVal === 'object') {
                const t = tVal as Record<string, unknown>;
                const checklist: Record<string, boolean> = {};
                if (t.checklist && typeof t.checklist === 'object') {
                  for (const [k, v] of Object.entries(t.checklist as Record<string, unknown>)) {
                    checklist[k] = Boolean(v);
                  }
                }
                const verificationChecked: Record<string, boolean> = {};
                if (t.verificationChecked && typeof t.verificationChecked === 'object') {
                  for (const [k, v] of Object.entries(t.verificationChecked as Record<string, unknown>)) {
                    verificationChecked[k] = Boolean(v);
                  }
                }
                taskProgress[tId] = {
                  taskId: typeof t.taskId === 'string' ? t.taskId : tId,
                  completed: Boolean(t.completed),
                  checklist,
                  verificationChecked,
                };
              }
            }
          }

          labs[labId] = {
            labId: typeof l.labId === 'string' ? l.labId : labId,
            status,
            ...(typeof l.totalTasks === 'number' ? { totalTasks: l.totalTasks } : {}),
            ...(Array.isArray(l.taskIds) ? { taskIds: l.taskIds.map(String) } : {}),
            ...(typeof l.startedAt === 'string' ? { startedAt: l.startedAt } : {}),
            ...(typeof l.updatedAt === 'string' ? { updatedAt: l.updatedAt } : {}),
            ...(typeof l.completedAt === 'string' ? { completedAt: l.completedAt } : {}),
            taskProgress,
          };
        }
      }
    }

    let lastVisited: LastVisitedRecord | undefined = undefined;
    if (obj.lastVisited && typeof obj.lastVisited === 'object') {
      const lv = obj.lastVisited as Record<string, unknown>;
      if (typeof lv.path === 'string' && typeof lv.title === 'string') {
        const kind =
          lv.kind === 'lesson' || lv.kind === 'practice' || lv.kind === 'lab' || lv.kind === 'concept'
            ? lv.kind
            : 'lesson';
        lastVisited = {
          path: lv.path,
          kind,
          title: lv.title,
          timestamp: typeof lv.timestamp === 'string' ? lv.timestamp : EPOCH_ISO,
        };
      }
    }

    return {
      schemaVersion: 2,
      completedLessons,
      completedObjectives,
      knowledgeCheckResults,
      practiceResults,
      labs,
      ...(lastVisited ? { lastVisited } : {}),
    };
  }

  // Otherwise, v1 to v2 migration
  const completedLessons: Record<string, LessonProgressRecord> = {};
  if (obj.completedLessons && typeof obj.completedLessons === 'object' && !Array.isArray(obj.completedLessons)) {
    for (const [id, val] of Object.entries(obj.completedLessons as Record<string, unknown>)) {
      if (val === true) {
        completedLessons[id] = { status: 'completed', updatedAt: EPOCH_ISO };
      } else if (val && typeof val === 'object') {
        const r = val as Record<string, unknown>;
        completedLessons[id] = {
          status: r.status === 'viewed' ? 'viewed' : 'completed',
          updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : EPOCH_ISO,
        };
      }
    }
  }

  const completedObjectives: Record<string, true> = {};
  if (obj.completedObjectives && typeof obj.completedObjectives === 'object' && !Array.isArray(obj.completedObjectives)) {
    for (const [id, val] of Object.entries(obj.completedObjectives as Record<string, unknown>)) {
      if (val === true) {
        completedObjectives[id] = true;
      }
    }
  }

  const knowledgeCheckResults: Record<string, Record<string, KnowledgeCheckProgressRecord>> = {};
  if (obj.knowledgeCheckResults && typeof obj.knowledgeCheckResults === 'object' && !Array.isArray(obj.knowledgeCheckResults)) {
    for (const [lessonId, questions] of Object.entries(obj.knowledgeCheckResults as Record<string, unknown>)) {
      if (questions && typeof questions === 'object' && !Array.isArray(questions)) {
        knowledgeCheckResults[lessonId] = {};
        for (const [qId, val] of Object.entries(questions as Record<string, unknown>)) {
          if (typeof val === 'boolean') {
            knowledgeCheckResults[lessonId][qId] = {
              correct: val,
              attempts: 1,
              lastAttemptAt: EPOCH_ISO,
            };
          } else if (val && typeof val === 'object') {
            const q = val as Record<string, unknown>;
            knowledgeCheckResults[lessonId][qId] = {
              correct: Boolean(q.correct),
              attempts: typeof q.attempts === 'number' && q.attempts > 0 ? q.attempts : 1,
              lastAttemptAt: typeof q.lastAttemptAt === 'string' ? q.lastAttemptAt : EPOCH_ISO,
              ...(Array.isArray(q.selectedOptionIds) ? { selectedOptionIds: q.selectedOptionIds.map(String) } : {}),
              ...(typeof q.objectiveId === 'string' ? { objectiveId: q.objectiveId } : {}),
            };
          }
        }
      }
    }
  }

  const practiceResults: Record<string, PracticeProgressRecord> = {};
  if (obj.practiceResults && typeof obj.practiceResults === 'object' && !Array.isArray(obj.practiceResults)) {
    for (const [exId, rec] of Object.entries(obj.practiceResults as Record<string, unknown>)) {
      if (rec && typeof rec === 'object') {
        const p = rec as Record<string, unknown>;
        practiceResults[exId] = {
          exerciseId: typeof p.exerciseId === 'string' ? p.exerciseId : exId,
          status: p.status === 'passed' ? 'passed' : p.status === 'attempted' ? 'attempted' : 'not-started',
          attempts: typeof p.attempts === 'number' ? p.attempts : 0,
          hintsUsed: typeof p.hintsUsed === 'number' ? p.hintsUsed : 0,
          ...(typeof p.lastSubmittedAt === 'string' ? { lastSubmittedAt: p.lastSubmittedAt } : {}),
          ...(typeof p.objectiveId === 'string' ? { objectiveId: p.objectiveId } : {}),
        };
      }
    }
  }

  const labs: Record<string, LabProgressRecordV2> = {};
  if (obj.labs && typeof obj.labs === 'object' && !Array.isArray(obj.labs)) {
    for (const [labId, labVal] of Object.entries(obj.labs as Record<string, unknown>)) {
      if (labVal && typeof labVal === 'object') {
        const l = labVal as Record<string, unknown>;
        const rawStatus = String(l.status);
        const status: LabProgressStatus =
          rawStatus === 'completed' ||
          rawStatus === 'self-completed' ||
          rawStatus === 'in-progress' ||
          rawStatus === 'blocked'
            ? (rawStatus as LabProgressStatus)
            : 'not-started';

        const taskProgress: Record<string, LabTaskProgress> = {};
        if (l.taskProgress && typeof l.taskProgress === 'object' && !Array.isArray(l.taskProgress)) {
          for (const [tId, tVal] of Object.entries(l.taskProgress as Record<string, unknown>)) {
            if (tVal && typeof tVal === 'object') {
              const t = tVal as Record<string, unknown>;
              const checklist: Record<string, boolean> = {};
              if (t.checklist && typeof t.checklist === 'object') {
                for (const [k, v] of Object.entries(t.checklist as Record<string, unknown>)) {
                  checklist[k] = Boolean(v);
                }
              }
              const verificationChecked: Record<string, boolean> = {};
              if (t.verificationChecked && typeof t.verificationChecked === 'object') {
                for (const [k, v] of Object.entries(t.verificationChecked as Record<string, unknown>)) {
                  verificationChecked[k] = Boolean(v);
                }
              }
              taskProgress[tId] = {
                taskId: typeof t.taskId === 'string' ? t.taskId : tId,
                completed: Boolean(t.completed),
                checklist,
                verificationChecked,
              };
            }
          }
        }

        labs[labId] = {
          labId: typeof l.labId === 'string' ? l.labId : labId,
          status,
          ...(typeof l.totalTasks === 'number' ? { totalTasks: l.totalTasks } : {}),
          ...(Array.isArray(l.taskIds) ? { taskIds: l.taskIds.map(String) } : {}),
          ...(typeof l.startedAt === 'string' ? { startedAt: l.startedAt } : {}),
          ...(typeof l.updatedAt === 'string' ? { updatedAt: l.updatedAt } : {}),
          ...(typeof l.completedAt === 'string' ? { completedAt: l.completedAt } : {}),
          taskProgress,
        };
      }
    }
  }

  let lastVisited: LastVisitedRecord | undefined = undefined;
  if (obj.lastVisited && typeof obj.lastVisited === 'object') {
    const lv = obj.lastVisited as Record<string, unknown>;
    if (
      typeof lv.path === 'string' &&
      lv.path.startsWith('/') &&
      !lv.path.startsWith('//') &&
      !lv.path.includes(':') &&
      typeof lv.title === 'string'
    ) {
      const kind =
        lv.kind === 'lesson' || lv.kind === 'practice' || lv.kind === 'lab' || lv.kind === 'concept'
          ? lv.kind
          : 'lesson';
      lastVisited = {
        path: lv.path,
        kind,
        title: lv.title,
        ...(typeof lv.domainId === 'string' ? { domainId: lv.domainId } : {}),
        ...(typeof lv.categoryId === 'string' ? { categoryId: lv.categoryId } : {}),
        ...(typeof lv.conceptId === 'string' ? { conceptId: lv.conceptId } : {}),
        timestamp: typeof lv.timestamp === 'string' ? lv.timestamp : EPOCH_ISO,
      };
    }
  }

  return {
    schemaVersion: 2,
    completedLessons,
    completedObjectives,
    knowledgeCheckResults,
    practiceResults,
    labs,
    ...(lastVisited ? { lastVisited } : {}),
  };
}

/** Merges two labId -> LabProgress maps, including each lab's nested
 *  per-task checklist and verification items — `current` (in-memory) wins on conflict.
 *  Prefers authoritative `taskIds` over bare `totalTasks` so obsolete stored
 *  task IDs can never inflate completion counts. */
function mergeLabs(
  stored: Record<string, LabProgressRecordV2>,
  current: Record<string, LabProgressRecordV2>,
): Record<string, LabProgressRecordV2> {
  const merged: Record<string, LabProgressRecordV2> = { ...stored };
  for (const [labId, lab] of Object.entries(current)) {
    const storedLab = merged[labId];
    const mergedTaskProgress: Record<string, LabTaskProgress> = { ...storedLab?.taskProgress };
    for (const [taskId, task] of Object.entries(lab.taskProgress)) {
      const prevTask = mergedTaskProgress[taskId];
      mergedTaskProgress[taskId] = {
        taskId,
        completed: task.completed,
        checklist: { ...(prevTask?.checklist ?? {}), ...(task.checklist ?? {}) },
        verificationChecked: {
          ...(prevTask?.verificationChecked ?? {}),
          ...(task.verificationChecked ?? {}),
        },
      };
    }

    const taskIds = normalizeTaskIds(lab.taskIds ?? storedLab?.taskIds);
    const totalTasks = taskIds !== undefined ? taskIds.length : (lab.totalTasks ?? storedLab?.totalTasks);
    const completionStatus =
      lab.status === 'self-completed' || storedLab?.status === 'self-completed'
        ? 'self-completed'
        : 'completed';

    let status: LabProgressStatus;
    if (lab.status === 'blocked') {
      status = 'blocked';
    } else if (taskIds !== undefined || totalTasks !== undefined) {
      status = computeLabStatus(mergedTaskProgress, { taskIds, totalTasks, completionStatus });
    } else {
      status = lab.status;
    }

    merged[labId] = {
      labId,
      status,
      ...(totalTasks !== undefined ? { totalTasks } : {}),
      ...(taskIds !== undefined ? { taskIds } : {}),
      startedAt: lab.startedAt ?? storedLab?.startedAt,
      updatedAt: lab.updatedAt ?? storedLab?.updatedAt,
      completedAt: lab.completedAt ?? storedLab?.completedAt,
      taskProgress: mergedTaskProgress,
    };
  }
  return merged;
}

const STORAGE_KEY = 'engineering-atlas-progress';

async function persist(data: PersistedProgressV2) {
  try {
    await idbSet(STORAGE_KEY, data);
  } catch {
    // IndexedDB unavailable (e.g. private browsing) — in-memory state still
    // works for the session; no error surfaced to the user.
  }
}

export interface ProgressState extends PersistedProgressV2 {
  loaded: boolean;
  load: () => Promise<void>;
  markLessonViewed: (lessonId: string, timestamp?: string) => void;
  markLessonComplete: (lessonId: string, timestamp?: string) => void;
  isLessonCompleted: (lessonId: string) => boolean;
  isLessonViewed: (lessonId: string) => boolean;
  recordKnowledgeCheckAnswer: (
    lessonId: string,
    questionId: string,
    correct: boolean,
    selectedOptionIds?: readonly string[],
    objectiveId?: string,
  ) => void;
  recordObjectiveMastery: (objectiveId: string, mastered: boolean) => void;
  recordPracticeResult: (
    exerciseId: string,
    status: PracticeProgressStatus,
    hintsUsed: number,
    objectiveId?: string,
  ) => void;
  setLabBlocked: (labId: string, blocked: boolean, options?: LabCompletionOptions) => void;
  resetLabProgress: (labId: string) => void;
  setLabChecklistItem: (
    labId: string,
    taskId: string,
    item: string,
    checked: boolean,
    options?: LabCompletionOptions,
  ) => void;
  setLabVerificationChecklistItem: (
    labId: string,
    taskId: string,
    item: string,
    checked: boolean,
    options?: LabCompletionOptions,
  ) => void;
  setLabTaskCompleted: (
    labId: string,
    taskId: string,
    completed: boolean,
    options?: LabCompletionOptions,
  ) => void;
  reconcileLabProgress: (labId: string, options: LabCompletionOptions) => void;
  setLastVisited: (record: Omit<LastVisitedRecord, 'timestamp'> & { timestamp?: string }) => void;
  exportProgressJson: () => string;
  importProgressJson: (rawJson: string) => { success: boolean; error?: string };
}

export const useProgressStore = create<ProgressState>((set, get) => {
  let writesBeforeLoad = false;

  function persistCurrent() {
    const state = get();
    if (!state.loaded) {
      writesBeforeLoad = true;
      return;
    }
    void persist({
      schemaVersion: 2,
      completedLessons: state.completedLessons,
      completedObjectives: state.completedObjectives,
      knowledgeCheckResults: state.knowledgeCheckResults,
      practiceResults: state.practiceResults,
      labs: state.labs,
      ...(state.lastVisited ? { lastVisited: state.lastVisited } : {}),
    });
  }

  return {
    loaded: false,
    ...emptyPersistedV2(),

    load: async () => {
      let storedRaw: unknown;
      try {
        storedRaw = await idbGet<unknown>(STORAGE_KEY);
      } catch {
        storedRaw = undefined;
      }

      const stored = storedRaw ? migrateProgressV1ToV2(storedRaw) : undefined;

      set((state) => {
        if (!stored) {
          return { loaded: true };
        }

        // Deep merge completedLessons:
        // Stored completed lessons are never downgraded by in-memory 'viewed' writes.
        const mergedLessons: Record<string, LessonProgressRecord> = { ...stored.completedLessons };
        for (const [id, current] of Object.entries(state.completedLessons)) {
          const storedItem = mergedLessons[id];
          if (storedItem?.status === 'completed' && current.status === 'viewed') {
            // keep completed
          } else {
            mergedLessons[id] = current;
          }
        }

        // Deep merge completedObjectives:
        const mergedObjectives: Record<string, true> = {
          ...stored.completedObjectives,
          ...state.completedObjectives,
        };

        // Deep merge knowledgeCheckResults:
        const mergedKnowledge: Record<string, Record<string, KnowledgeCheckProgressRecord>> = {
          ...stored.knowledgeCheckResults,
        };
        for (const [lessonId, questions] of Object.entries(state.knowledgeCheckResults)) {
          mergedKnowledge[lessonId] = {
            ...(mergedKnowledge[lessonId] ?? {}),
            ...questions,
          };
        }

        // Deep merge practiceResults:
        const mergedPractice: Record<string, PracticeProgressRecord> = {
          ...stored.practiceResults,
        };
        for (const [exId, rec] of Object.entries(state.practiceResults)) {
          const storedRec = mergedPractice[exId];
          if (storedRec?.status === 'passed' && rec.status !== 'passed') {
            mergedPractice[exId] = {
              ...rec,
              status: 'passed',
              attempts: Math.max(rec.attempts, storedRec.attempts),
              hintsUsed: Math.max(rec.hintsUsed, storedRec.hintsUsed),
            };
          } else {
            mergedPractice[exId] = rec;
          }
        }

        // Deep merge labs:
        const mergedLabs = mergeLabs(stored.labs, state.labs);

        // Deep merge lastVisited:
        const mergedLastVisited = state.lastVisited ?? stored.lastVisited;

        return {
          completedLessons: mergedLessons,
          completedObjectives: mergedObjectives,
          knowledgeCheckResults: mergedKnowledge,
          practiceResults: mergedPractice,
          labs: mergedLabs,
          lastVisited: mergedLastVisited,
          loaded: true,
        };
      });

      if (writesBeforeLoad || (storedRaw && (storedRaw as Record<string, unknown>).schemaVersion !== 2)) {
        writesBeforeLoad = false;
        persistCurrent();
      }
    },

    markLessonViewed: (lessonId, timestamp) => {
      const existing = get().completedLessons[lessonId];
      // Never downgrade a completed lesson to viewed.
      if (existing?.status === 'completed') {
        return;
      }
      set({
        completedLessons: {
          ...get().completedLessons,
          [lessonId]: {
            status: 'viewed',
            updatedAt: timestamp ?? new Date().toISOString(),
          },
        },
      });
      persistCurrent();
    },

    markLessonComplete: (lessonId, timestamp) => {
      set({
        completedLessons: {
          ...get().completedLessons,
          [lessonId]: {
            status: 'completed',
            updatedAt: timestamp ?? new Date().toISOString(),
          },
        },
      });
      persistCurrent();
    },

    isLessonCompleted: (lessonId) => {
      return get().completedLessons[lessonId]?.status === 'completed';
    },

    isLessonViewed: (lessonId) => {
      const status = get().completedLessons[lessonId]?.status;
      return status === 'viewed' || status === 'completed';
    },

    recordKnowledgeCheckAnswer: (lessonId, questionId, correct, selectedOptionIds, objectiveId) => {
      const existing = get().knowledgeCheckResults[lessonId]?.[questionId];
      const attempts = (existing?.attempts ?? 0) + 1;
      const now = new Date().toISOString();
      const updatedRecord: KnowledgeCheckProgressRecord = {
        correct,
        attempts,
        lastAttemptAt: now,
        ...(selectedOptionIds !== undefined ? { selectedOptionIds: [...selectedOptionIds] } : {}),
        ...(objectiveId !== undefined ? { objectiveId } : {}),
      };

      const forLesson = {
        ...(get().knowledgeCheckResults[lessonId] ?? {}),
        [questionId]: updatedRecord,
      };

      const nextKnowledge = {
        ...get().knowledgeCheckResults,
        [lessonId]: forLesson,
      };

      const nextObjectives =
        correct && objectiveId
          ? { ...get().completedObjectives, [objectiveId]: true as const }
          : get().completedObjectives;

      set({
        knowledgeCheckResults: nextKnowledge,
        completedObjectives: nextObjectives,
      });
      persistCurrent();
    },

    recordObjectiveMastery: (objectiveId, mastered) => {
      if (mastered) {
        set({
          completedObjectives: {
            ...get().completedObjectives,
            [objectiveId]: true,
          },
        });
      } else {
        const next = { ...get().completedObjectives };
        delete next[objectiveId];
        set({ completedObjectives: next });
      }
      persistCurrent();
    },

    recordPracticeResult: (exerciseId, status, hintsUsed, objectiveId) => {
      const existing = get().practiceResults[exerciseId];
      const attempts = (existing?.attempts ?? 0) + 1;
      const now = new Date().toISOString();
      const resolvedStatus: PracticeProgressStatus =
        existing?.status === 'passed' ? 'passed' : status;
      const resolvedHintsUsed = Math.max(hintsUsed, existing?.hintsUsed ?? 0);

      const record: PracticeProgressRecord = {
        exerciseId,
        status: resolvedStatus,
        attempts,
        hintsUsed: resolvedHintsUsed,
        lastSubmittedAt: now,
        ...(objectiveId ?? existing?.objectiveId ? { objectiveId: objectiveId ?? existing?.objectiveId } : {}),
      };

      const nextPractice = {
        ...get().practiceResults,
        [exerciseId]: record,
      };

      const nextObjectives =
        resolvedStatus === 'passed' && (objectiveId ?? existing?.objectiveId)
          ? {
              ...get().completedObjectives,
              [(objectiveId ?? existing?.objectiveId)!]: true as const,
            }
          : get().completedObjectives;

      set({
        practiceResults: nextPractice,
        completedObjectives: nextObjectives,
      });
      persistCurrent();
    },

    setLabBlocked: (labId, blocked, options) => {
      const existing = get().labs[labId];
      const lab = existing ?? {
        labId,
        status: 'not-started' as const,
        taskProgress: {},
      };
      const taskIds = normalizeTaskIds(options?.taskIds ?? lab.taskIds);
      const totalTasks = taskIds !== undefined ? taskIds.length : (options?.totalTasks ?? lab.totalTasks);
      const completionStatus =
        options?.completionStatus ?? (lab.status === 'self-completed' ? 'self-completed' : 'completed');

      const nextStatus: LabProgressStatus = blocked
        ? 'blocked'
        : computeLabStatus(lab.taskProgress, { totalTasks, taskIds, completionStatus });

      if (
        existing &&
        existing.status === nextStatus &&
        existing.totalTasks === totalTasks &&
        sameStringArray(existing.taskIds, taskIds)
      ) {
        return;
      }

      const now = new Date().toISOString();
      set({
        labs: {
          ...get().labs,
          [labId]: {
            ...lab,
            status: nextStatus,
            ...(totalTasks !== undefined ? { totalTasks } : {}),
            ...(taskIds !== undefined ? { taskIds } : {}),
            startedAt: lab.startedAt ?? now,
            updatedAt: now,
            ...(isLabCompleteStatus(nextStatus) ? { completedAt: lab.completedAt ?? now } : {}),
          },
        },
      });
      persistCurrent();
    },

    resetLabProgress: (labId) => {
      const existing = get().labs[labId];
      if (!existing) return;

      const now = new Date().toISOString();
      set({
        labs: {
          ...get().labs,
          [labId]: {
            labId,
            status: 'not-started',
            ...(existing.totalTasks !== undefined ? { totalTasks: existing.totalTasks } : {}),
            ...(existing.taskIds !== undefined ? { taskIds: existing.taskIds } : {}),
            startedAt: undefined,
            updatedAt: now,
            completedAt: undefined,
            taskProgress: {},
          },
        },
      });
      persistCurrent();
    },

    setLabChecklistItem: (labId, taskId, item, checked, options) => {
      const existing = get().labs[labId];
      const lab = existing ?? {
        labId,
        status: 'not-started' as const,
        taskProgress: {},
      };
      const task = lab.taskProgress[taskId] ?? {
        taskId,
        completed: false,
        checklist: {},
        verificationChecked: {},
      };
      const taskIds = normalizeTaskIds(options?.taskIds ?? lab.taskIds);
      const totalTasks = taskIds !== undefined ? taskIds.length : (options?.totalTasks ?? lab.totalTasks);
      const checklist = { ...task.checklist, [item]: checked };
      const taskProgress = { ...lab.taskProgress, [taskId]: { ...task, checklist } };
      const completionStatus =
        options?.completionStatus ?? (lab.status === 'self-completed' ? 'self-completed' : 'completed');
      const computed = computeLabStatus(taskProgress, {
        totalTasks,
        taskIds,
        completionStatus,
      });
      const status = lab.status === 'blocked' && !isLabCompleteStatus(computed) ? 'blocked' : computed;

      if (
        existing &&
        task.checklist[item] === checked &&
        existing.status === status &&
        existing.totalTasks === totalTasks &&
        sameStringArray(existing.taskIds, taskIds)
      ) {
        return;
      }

      const now = new Date().toISOString();
      set({
        labs: {
          ...get().labs,
          [labId]: {
            ...lab,
            status,
            ...(totalTasks !== undefined ? { totalTasks } : {}),
            ...(taskIds !== undefined ? { taskIds } : {}),
            startedAt: lab.startedAt ?? now,
            updatedAt: now,
            ...(isLabCompleteStatus(status) ? { completedAt: lab.completedAt ?? now } : {}),
            taskProgress,
          },
        },
      });
      persistCurrent();
    },

    setLabVerificationChecklistItem: (labId, taskId, item, checked, options) => {
      const existing = get().labs[labId];
      const lab = existing ?? {
        labId,
        status: 'not-started' as const,
        taskProgress: {},
      };
      const task = lab.taskProgress[taskId] ?? {
        taskId,
        completed: false,
        checklist: {},
        verificationChecked: {},
      };
      const taskIds = normalizeTaskIds(options?.taskIds ?? lab.taskIds);
      const totalTasks = taskIds !== undefined ? taskIds.length : (options?.totalTasks ?? lab.totalTasks);
      const verificationChecked = { ...task.verificationChecked, [item]: checked };
      const taskProgress = { ...lab.taskProgress, [taskId]: { ...task, verificationChecked } };
      const completionStatus =
        options?.completionStatus ?? (lab.status === 'self-completed' ? 'self-completed' : 'completed');
      const computed = computeLabStatus(taskProgress, {
        totalTasks,
        taskIds,
        completionStatus,
      });
      const status = lab.status === 'blocked' && !isLabCompleteStatus(computed) ? 'blocked' : computed;

      if (
        existing &&
        task.verificationChecked?.[item] === checked &&
        existing.status === status &&
        existing.totalTasks === totalTasks &&
        sameStringArray(existing.taskIds, taskIds)
      ) {
        return;
      }

      const now = new Date().toISOString();
      set({
        labs: {
          ...get().labs,
          [labId]: {
            ...lab,
            status,
            ...(totalTasks !== undefined ? { totalTasks } : {}),
            ...(taskIds !== undefined ? { taskIds } : {}),
            startedAt: lab.startedAt ?? now,
            updatedAt: now,
            ...(isLabCompleteStatus(status) ? { completedAt: lab.completedAt ?? now } : {}),
            taskProgress,
          },
        },
      });
      persistCurrent();
    },

    setLabTaskCompleted: (labId, taskId, completed, options) => {
      const existing = get().labs[labId];
      const lab = existing ?? {
        labId,
        status: 'not-started' as const,
        taskProgress: {},
      };
      const task = lab.taskProgress[taskId] ?? {
        taskId,
        completed: false,
        checklist: {},
        verificationChecked: {},
      };
      const taskIds = normalizeTaskIds(options?.taskIds ?? lab.taskIds);
      const totalTasks = taskIds !== undefined ? taskIds.length : (options?.totalTasks ?? lab.totalTasks);
      const taskProgress = { ...lab.taskProgress, [taskId]: { ...task, completed } };
      const completionStatus =
        options?.completionStatus ?? (lab.status === 'self-completed' ? 'self-completed' : 'completed');
      const computed = computeLabStatus(taskProgress, {
        totalTasks,
        taskIds,
        completionStatus,
      });
      const status = lab.status === 'blocked' && !isLabCompleteStatus(computed) ? 'blocked' : computed;

      if (
        existing &&
        existing.taskProgress[taskId]?.completed === completed &&
        existing.status === status &&
        existing.totalTasks === totalTasks &&
        sameStringArray(existing.taskIds, taskIds)
      ) {
        return;
      }

      const now = new Date().toISOString();
      set({
        labs: {
          ...get().labs,
          [labId]: {
            ...lab,
            status,
            ...(totalTasks !== undefined ? { totalTasks } : {}),
            ...(taskIds !== undefined ? { taskIds } : {}),
            startedAt: lab.startedAt ?? now,
            updatedAt: now,
            ...(isLabCompleteStatus(status) ? { completedAt: lab.completedAt ?? now } : {}),
            taskProgress,
          },
        },
      });
      persistCurrent();
    },

    reconcileLabProgress: (labId, options) => {
      const existing = get().labs[labId];
      if (!existing) return;

      const taskIds = normalizeTaskIds(options.taskIds ?? existing.taskIds);
      const totalTasks = taskIds !== undefined ? taskIds.length : (options.totalTasks ?? existing.totalTasks);
      if (taskIds === undefined && totalTasks === undefined) return;

      const preferredCompleteStatus =
        existing.status === 'completed'
          ? 'completed'
          : (options.completionStatus ?? (existing.status === 'self-completed' ? 'self-completed' : 'completed'));

      const computed = computeLabStatus(existing.taskProgress, {
        taskIds,
        totalTasks,
        completionStatus: preferredCompleteStatus,
      });

      let nextStatus: LabProgressStatus;
      if (existing.status === 'blocked') {
        nextStatus = isLabCompleteStatus(computed) ? computed : 'blocked';
      } else if (!isLabCompleteStatus(existing.status) && isLabCompleteStatus(computed)) {
        nextStatus = existing.status;
      } else {
        nextStatus = computed;
      }

      if (
        existing.status === nextStatus &&
        existing.totalTasks === totalTasks &&
        sameStringArray(existing.taskIds, taskIds)
      ) {
        return;
      }

      set({
        labs: {
          ...get().labs,
          [labId]: {
            ...existing,
            status: nextStatus,
            ...(totalTasks !== undefined ? { totalTasks } : {}),
            ...(taskIds !== undefined ? { taskIds } : {}),
          },
        },
      });
      persistCurrent();
    },

    setLastVisited: (record) => {
      const lastVisited: LastVisitedRecord = {
        ...record,
        timestamp: record.timestamp ?? new Date().toISOString(),
      };
      set({ lastVisited });
      persistCurrent();
    },

    exportProgressJson: () => exportProgressJson(),
    importProgressJson: (rawJson: string) => importProgressJson(rawJson),
  };
});

/** Top-level helper to check if a lesson is completed.
 *  Supports either (lessonId) inspecting current store, or (completedLessons, lessonId). */
export function isLessonCompleted(
  arg1: string | Record<string, LessonProgressRecord | undefined> | undefined,
  arg2?: string,
): boolean {
  if (typeof arg1 === 'string') {
    return useProgressStore.getState().isLessonCompleted(arg1);
  }
  if (!arg1 || !arg2) return false;
  return arg1[arg2]?.status === 'completed';
}

/** Top-level helper to check if a lesson has been viewed or completed.
 *  Supports either (lessonId) inspecting current store, or (completedLessons, lessonId). */
export function isLessonViewed(
  arg1: string | Record<string, LessonProgressRecord | undefined> | undefined,
  arg2?: string,
): boolean {
  if (typeof arg1 === 'string') {
    return useProgressStore.getState().isLessonViewed(arg1);
  }
  if (!arg1 || !arg2) return false;
  const status = arg1[arg2]?.status;
  return status === 'viewed' || status === 'completed';
}

/** Exports the current progress store state as a JSON string formatted with 2-space indentation. */
export function exportProgressJson(): string {
  const state = useProgressStore.getState();
  const payload: PersistedProgressV2 = {
    schemaVersion: 2,
    completedLessons: state.completedLessons,
    completedObjectives: state.completedObjectives,
    knowledgeCheckResults: state.knowledgeCheckResults,
    practiceResults: state.practiceResults,
    labs: state.labs,
    ...(state.lastVisited ? { lastVisited: state.lastVisited } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

/** Imports a progress JSON string, validates its schema, and migrates to V2 if needed.
 *  Updates the store state and persists to IndexedDB on success. */
export function importProgressJson(rawJson: string): { success: boolean; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { success: false, error: 'Invalid JSON format' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { success: false, error: 'Progress data must be a JSON object' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 2 && obj.schemaVersion !== 1 && !obj.completedLessons && !obj.labs) {
    return { success: false, error: 'Unsupported or unrecognised progress schema' };
  }

  const migrated = migrateProgressV1ToV2(parsed);
  useProgressStore.setState({
    completedLessons: migrated.completedLessons,
    completedObjectives: migrated.completedObjectives,
    knowledgeCheckResults: migrated.knowledgeCheckResults,
    practiceResults: migrated.practiceResults,
    labs: migrated.labs,
    lastVisited: migrated.lastVisited,
    loaded: true,
  });

  void persist(migrated);
  return { success: true };
}
