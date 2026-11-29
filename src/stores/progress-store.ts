import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';

// The one Zustand store M2 actually introduces — see
// docs/decisions/ADR-006-reduced-state-management-footprint.md for why the
// other five stores in ARCHITECTURE.md's original blueprint are deferred.
// Progress is read by the Level 2 nav, Concept Overview, Home's "Continue"
// card, and written by lesson/lab/knowledge-check views — genuinely
// cross-cutting, unlike the others.

export type LabProgressStatus = 'not-started' | 'in-progress' | 'self-completed' | 'completed';

export interface LabTaskProgress {
  taskId: string;
  completed: boolean;
  checklist: Record<string, boolean>;
}

export interface LabProgress {
  labId: string;
  status: LabProgressStatus;
  totalTasks?: number;
  taskProgress: Record<string, LabTaskProgress>;
}

export interface LabCompletionOptions {
  /** Total number of required tasks in the lab definition. */
  totalTasks?: number;
  /** Full list of task IDs from the lab definition (preferred when available). */
  taskIds?: readonly string[];
  /** Status label to assign when every required task is complete.
   *  Local hands-on labs pass `'self-completed'`; legacy callers default to `'completed'`. */
  completionStatus?: 'self-completed' | 'completed';
}

interface PersistedProgress {
  completedLessons: Record<string, true>;
  knowledgeCheckResults: Record<string, Record<string, boolean>>;
  labs: Record<string, LabProgress>;
}

function emptyPersisted(): PersistedProgress {
  return { completedLessons: {}, knowledgeCheckResults: {}, labs: {} };
}

function hasLabActivity(taskProgress: Record<string, LabTaskProgress>): boolean {
  return Object.values(taskProgress).some(
    (task) => task.completed || Object.values(task.checklist).some(Boolean),
  );
}

/** Deterministically computes lab status from the full task definition rather
 *  than only the subset of tasks the learner has interacted with so far.
 *  - Zero-task labs never auto-complete (remain `'not-started'` or `'in-progress'`).
 *  - Unvisited tasks count as incomplete whenever `taskIds` or `totalTasks` is supplied. */
export function computeLabStatus(
  taskProgress: Record<string, LabTaskProgress>,
  options: LabCompletionOptions = {},
): LabProgressStatus {
  const doneStatus = options.completionStatus ?? 'completed';
  const active = hasLabActivity(taskProgress);

  if (options.taskIds !== undefined) {
    if (options.taskIds.length === 0) {
      return active ? 'in-progress' : 'not-started';
    }
    const allDone = options.taskIds.every((id) => taskProgress[id]?.completed === true);
    if (allDone) return doneStatus;
    return active ? 'in-progress' : 'not-started';
  }

  if (options.totalTasks !== undefined) {
    if (options.totalTasks <= 0) {
      return active ? 'in-progress' : 'not-started';
    }
    const completedCount = Object.values(taskProgress).filter((t) => t.completed).length;
    if (completedCount >= options.totalTasks) return doneStatus;
    return active ? 'in-progress' : 'not-started';
  }

  // Legacy fallback when neither taskIds nor totalTasks was supplied.
  const entries = Object.values(taskProgress);
  if (entries.length === 0) return 'not-started';
  if (entries.every((t) => t.completed)) return doneStatus;
  return active ? 'in-progress' : 'not-started';
}

/** Merges two lessonId -> questionId -> boolean maps, one level deep —
 *  values from `current` (in-memory, possibly written after `stored` was
 *  read) win over `stored` on conflict. */
function mergeNested(
  stored: Record<string, Record<string, boolean>>,
  current: Record<string, Record<string, boolean>>,
): Record<string, Record<string, boolean>> {
  const merged: Record<string, Record<string, boolean>> = { ...stored };
  for (const [lessonId, answers] of Object.entries(current)) {
    merged[lessonId] = { ...merged[lessonId], ...answers };
  }
  return merged;
}

/** Merges two labId -> LabProgress maps, including each lab's nested
 *  per-task checklist — `current` (in-memory) wins on conflict. */
function mergeLabs(
  stored: Record<string, LabProgress>,
  current: Record<string, LabProgress>,
): Record<string, LabProgress> {
  const merged: Record<string, LabProgress> = { ...stored };
  for (const [labId, lab] of Object.entries(current)) {
    const storedLab = merged[labId];
    const mergedTaskProgress: Record<string, LabTaskProgress> = { ...storedLab?.taskProgress };
    for (const [taskId, task] of Object.entries(lab.taskProgress)) {
      const prevTask = mergedTaskProgress[taskId];
      mergedTaskProgress[taskId] = {
        taskId,
        completed: task.completed,
        checklist: { ...prevTask?.checklist, ...task.checklist },
      };
    }

    const totalTasks = lab.totalTasks ?? storedLab?.totalTasks;
    const completionStatus =
      lab.status === 'self-completed' || storedLab?.status === 'self-completed'
        ? 'self-completed'
        : 'completed';
    const status =
      totalTasks !== undefined
        ? computeLabStatus(mergedTaskProgress, { totalTasks, completionStatus })
        : lab.status;

    merged[labId] = {
      labId,
      status,
      ...(totalTasks !== undefined ? { totalTasks } : {}),
      taskProgress: mergedTaskProgress,
    };
  }
  return merged;
}

const STORAGE_KEY = 'engineering-atlas-progress';

async function persist(data: PersistedProgress) {
  try {
    await idbSet(STORAGE_KEY, data);
  } catch {
    // IndexedDB unavailable (e.g. private browsing) — in-memory state still
    // works for the session; no error surfaced to the user.
  }
}

interface ProgressState extends PersistedProgress {
  loaded: boolean;
  load: () => Promise<void>;
  markLessonComplete: (lessonId: string) => void;
  recordKnowledgeCheckAnswer: (lessonId: string, questionId: string, correct: boolean) => void;
  setLabChecklistItem: (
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
}

export const useProgressStore = create<ProgressState>((set, get) => {
  // Writes made before the stored snapshot has been loaded must not be
  // persisted yet: they hold only this session's progress, and saving them
  // would overwrite everything stored earlier. They are recorded in memory,
  // merged with the snapshot by load(), and the merged state is saved then.
  let writesBeforeLoad = false;

  function persistCurrent() {
    const state = get();
    if (!state.loaded) {
      writesBeforeLoad = true;
      return;
    }
    void persist({
      completedLessons: state.completedLessons,
      knowledgeCheckResults: state.knowledgeCheckResults,
      labs: state.labs,
    });
  }

  return {
    loaded: false,
    ...emptyPersisted(),

    load: async () => {
      let stored: PersistedProgress | undefined;
      try {
        stored = await idbGet<PersistedProgress>(STORAGE_KEY);
      } catch {
        stored = undefined;
      }
      // Merge, don't replace: a lesson/lab view can call markLessonComplete
      // (or another write) in its own mount effect before this async read
      // resolves. Replacing state outright here would silently discard that
      // write. In-memory state — whatever has been recorded since mount —
      // always wins over the possibly-older persisted snapshot.
      set((state) =>
        stored
          ? {
              completedLessons: { ...stored.completedLessons, ...state.completedLessons },
              knowledgeCheckResults: mergeNested(stored.knowledgeCheckResults, state.knowledgeCheckResults),
              labs: mergeLabs(stored.labs, state.labs),
              loaded: true,
            }
          : { loaded: true },
      );
      if (writesBeforeLoad) {
        writesBeforeLoad = false;
        persistCurrent();
      }
    },

    markLessonComplete: (lessonId) => {
      set({ completedLessons: { ...get().completedLessons, [lessonId]: true as const } });
      persistCurrent();
    },

    recordKnowledgeCheckAnswer: (lessonId, questionId, correct) => {
      const forLesson = { ...(get().knowledgeCheckResults[lessonId] ?? {}), [questionId]: correct };
      set({ knowledgeCheckResults: { ...get().knowledgeCheckResults, [lessonId]: forLesson } });
      persistCurrent();
    },

    setLabChecklistItem: (labId, taskId, item, checked, options) => {
      const existing = get().labs[labId];
      const lab = existing ?? { labId, status: 'not-started' as const, taskProgress: {} };
      const task = lab.taskProgress[taskId] ?? { taskId, completed: false, checklist: {} };
      const totalTasks = options?.taskIds?.length ?? options?.totalTasks ?? lab.totalTasks;
      const checklist = { ...task.checklist, [item]: checked };
      const taskProgress = { ...lab.taskProgress, [taskId]: { ...task, checklist } };
      const completionStatus =
        options?.completionStatus ?? (lab.status === 'self-completed' ? 'self-completed' : 'completed');
      const status = computeLabStatus(taskProgress, {
        totalTasks,
        taskIds: options?.taskIds,
        completionStatus,
      });

      if (
        existing &&
        task.checklist[item] === checked &&
        existing.status === status &&
        existing.totalTasks === totalTasks
      ) {
        return;
      }

      set({
        labs: {
          ...get().labs,
          [labId]: {
            ...lab,
            status,
            ...(totalTasks !== undefined ? { totalTasks } : {}),
            taskProgress,
          },
        },
      });
      persistCurrent();
    },

    setLabTaskCompleted: (labId, taskId, completed, options) => {
      const existing = get().labs[labId];
      const lab = existing ?? { labId, status: 'not-started' as const, taskProgress: {} };
      const task = lab.taskProgress[taskId] ?? { taskId, completed: false, checklist: {} };
      const totalTasks = options?.taskIds?.length ?? options?.totalTasks ?? lab.totalTasks;
      const taskProgress = { ...lab.taskProgress, [taskId]: { ...task, completed } };
      const completionStatus =
        options?.completionStatus ?? (lab.status === 'self-completed' ? 'self-completed' : 'completed');
      const status = computeLabStatus(taskProgress, {
        totalTasks,
        taskIds: options?.taskIds,
        completionStatus,
      });

      if (
        existing &&
        existing.taskProgress[taskId]?.completed === completed &&
        existing.status === status &&
        existing.totalTasks === totalTasks
      ) {
        return;
      }

      set({
        labs: {
          ...get().labs,
          [labId]: {
            ...lab,
            status,
            ...(totalTasks !== undefined ? { totalTasks } : {}),
            taskProgress,
          },
        },
      });
      persistCurrent();
    },
  };
});
