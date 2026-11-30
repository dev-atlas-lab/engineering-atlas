import { describe, it, expect, vi, beforeEach } from 'vitest';

// In-memory stand-in for IndexedDB, with a controllable read so tests can
// interleave writes with a load that has not resolved yet.
const db = new Map<string, unknown>();
let releaseRead: (() => void) | null = null;
let holdReads = false;

const idbSetMock = vi.fn(async (key: string, value: unknown) => {
  db.set(key, structuredClone(value));
});

vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: string) => {
    if (holdReads) await new Promise<void>((resolve) => (releaseRead = resolve));
    return structuredClone(db.get(key));
  }),
  set: idbSetMock,
}));

const {
  useProgressStore,
  computeLabStatus,
  resolveLabStatus,
  migrateProgressV1ToV2,
  emptyPersistedV2,
  isLessonCompleted,
  isLessonViewed,
  exportProgressJson,
  importProgressJson,
  EPOCH_ISO,
} = await import('./progress-store');

const STORAGE_KEY = 'engineering-atlas-progress';

function resetStore() {
  useProgressStore.setState({
    loaded: false,
    ...emptyPersistedV2(),
  });
}

beforeEach(() => {
  db.clear();
  idbSetMock.mockClear();
  holdReads = false;
  releaseRead = null;
  resetStore();
});

describe('progressStore persistence & migration', () => {
  it('persists a completed lesson so a later load (a page reload) restores it', async () => {
    await useProgressStore.getState().load();
    useProgressStore.getState().markLessonComplete('vm-architecture');
    await vi.waitFor(() => expect(db.has(STORAGE_KEY)).toBe(true));

    resetStore(); // simulate a fresh page load: empty in-memory state
    await useProgressStore.getState().load();
    const state = useProgressStore.getState();
    expect(state.completedLessons['vm-architecture']).toEqual({
      status: 'completed',
      updatedAt: expect.any(String),
    });
    expect(state.isLessonCompleted('vm-architecture')).toBe(true);
    expect(state.loaded).toBe(true);
  });

  it('keeps writes made before the IndexedDB load resolves (deep-link race) and merges safely', async () => {
    // V1 payload in IndexedDB
    db.set(STORAGE_KEY, {
      completedLessons: { 'older-lesson': true },
      knowledgeCheckResults: { 'older-lesson': { q1: false } },
      labs: {},
    });
    holdReads = true;
    const loading = useProgressStore.getState().load();

    // The lesson page marks itself complete and updates a knowledge check before the stored snapshot arrives.
    useProgressStore.getState().markLessonViewed('how-dns-resolution-works');
    useProgressStore.getState().recordKnowledgeCheckAnswer('older-lesson', 'q1', true, ['opt-1']);

    // Early in-memory writes must not have overwritten the stored snapshot yet.
    expect(db.get(STORAGE_KEY)).toMatchObject({ completedLessons: { 'older-lesson': true } });

    releaseRead!();
    await loading;
    const state = useProgressStore.getState();

    // Migrated older lesson (completed) + new viewed lesson
    expect(state.completedLessons['older-lesson']).toEqual({
      status: 'completed',
      updatedAt: EPOCH_ISO,
    });
    expect(state.completedLessons['how-dns-resolution-works']).toEqual({
      status: 'viewed',
      updatedAt: expect.any(String),
    });

    // The newer in-memory answer wins over the older stored one.
    expect(state.knowledgeCheckResults['older-lesson']?.['q1']).toMatchObject({
      correct: true,
      attempts: 1,
      selectedOptionIds: ['opt-1'],
    });

    // The merged V2 result is saved back to IndexedDB.
    await vi.waitFor(() => {
      const persisted = db.get(STORAGE_KEY) as Record<string, unknown>;
      expect(persisted).toMatchObject({
        schemaVersion: 2,
        completedLessons: {
          'older-lesson': { status: 'completed' },
          'how-dns-resolution-works': { status: 'viewed' },
        },
      });
    });
  });

  it('starts empty and marks itself loaded when nothing is stored', async () => {
    await useProgressStore.getState().load();
    expect(useProgressStore.getState()).toMatchObject({
      loaded: true,
      completedLessons: {},
      completedObjectives: {},
      knowledgeCheckResults: {},
      practiceResults: {},
      labs: {},
    });
  });
});

describe('migrateProgressV1ToV2 pure function', () => {
  it('migrates legacy v1 format without data loss or downgrades using EPOCH_ISO', () => {
    const v1Data = {
      completedLessons: {
        'lesson-1': true,
      },
      knowledgeCheckResults: {
        'lesson-1': {
          'q-1': true,
          'q-2': false,
        },
      },
      labs: {
        'lab-1': {
          labId: 'lab-1',
          status: 'completed',
          taskProgress: {
            'task-a': {
              taskId: 'task-a',
              completed: true,
              checklist: { item1: true },
            },
          },
        },
      },
    };

    const v2 = migrateProgressV1ToV2(v1Data);
    expect(v2.schemaVersion).toBe(2);
    expect(v2.completedLessons['lesson-1']).toEqual({
      status: 'completed',
      updatedAt: EPOCH_ISO,
    });
    expect(v2.knowledgeCheckResults['lesson-1']?.['q-1']).toEqual({
      correct: true,
      attempts: 1,
      lastAttemptAt: EPOCH_ISO,
    });
    expect(v2.knowledgeCheckResults['lesson-1']?.['q-2']).toEqual({
      correct: false,
      attempts: 1,
      lastAttemptAt: EPOCH_ISO,
    });
    expect(v2.labs['lab-1']).toMatchObject({
      labId: 'lab-1',
      status: 'completed',
      taskProgress: {
        'task-a': {
          taskId: 'task-a',
          completed: true,
          checklist: { item1: true },
          verificationChecked: {},
        },
      },
    });
  });

  it('is idempotent when given an existing valid V2 state', () => {
    const v2Data = {
      schemaVersion: 2,
      completedLessons: {
        'lesson-a': { status: 'viewed' as const, updatedAt: '2026-11-29T10:00:00.000Z' },
        'lesson-b': { status: 'completed' as const, updatedAt: '2026-11-29T11:00:00.000Z' },
      },
      completedObjectives: {
        'obj-k8s-pod': true as const,
      },
      knowledgeCheckResults: {
        'lesson-b': {
          'q-1': {
            correct: true,
            attempts: 3,
            lastAttemptAt: '2026-11-29T11:05:00.000Z',
            selectedOptionIds: ['opt-1', 'opt-2'],
            objectiveId: 'obj-k8s-pod',
          },
        },
      },
      practiceResults: {
        'drill-1': {
          exerciseId: 'drill-1',
          status: 'passed' as const,
          attempts: 2,
          hintsUsed: 1,
          lastSubmittedAt: '2026-11-29T11:10:00.000Z',
          objectiveId: 'obj-k8s-pod',
        },
      },
      labs: {
        'lab-k8s': {
          labId: 'lab-k8s',
          status: 'self-completed' as const,
          totalTasks: 2,
          taskIds: ['t1', 't2'],
          taskProgress: {
            t1: {
              taskId: 't1',
              completed: true,
              checklist: { c1: true },
              verificationChecked: { v1: true },
            },
          },
        },
      },
      lastVisited: {
        path: '/k8s/pod',
        kind: 'lesson' as const,
        title: 'Pod Concept',
        timestamp: '2026-11-29T11:15:00.000Z',
      },
    };

    const result = migrateProgressV1ToV2(v2Data);
    expect(result).toEqual(v2Data);
  });

  it('handles null, undefined, primitive, and corrupt objects gracefully', () => {
    const emptyExpected = emptyPersistedV2();
    expect(migrateProgressV1ToV2(null)).toEqual(emptyExpected);
    expect(migrateProgressV1ToV2(undefined)).toEqual(emptyExpected);
    expect(migrateProgressV1ToV2('random-string')).toEqual(emptyExpected);
    expect(migrateProgressV1ToV2(12345)).toEqual(emptyExpected);
    expect(migrateProgressV1ToV2([])).toEqual(emptyExpected);
    expect(migrateProgressV1ToV2({ corruptData: [1, 2, 3] })).toEqual(emptyExpected);
  });
});

describe('lesson completion vs viewed semantics', () => {
  it('distinguishes viewed vs completed and never downgrades completed lessons', () => {
    const store = useProgressStore.getState();

    // Mark as viewed
    store.markLessonViewed('lesson-intro');
    expect(store.isLessonViewed('lesson-intro')).toBe(true);
    expect(store.isLessonCompleted('lesson-intro')).toBe(false);
    expect(isLessonViewed('lesson-intro')).toBe(true);
    expect(isLessonCompleted('lesson-intro')).toBe(false);

    // Mark as completed
    store.markLessonComplete('lesson-intro');
    expect(store.isLessonViewed('lesson-intro')).toBe(true);
    expect(store.isLessonCompleted('lesson-intro')).toBe(true);
    expect(isLessonViewed('lesson-intro')).toBe(true);
    expect(isLessonCompleted('lesson-intro')).toBe(true);

    // Later markLessonViewed does not downgrade completed status
    store.markLessonViewed('lesson-intro');
    expect(store.isLessonCompleted('lesson-intro')).toBe(true);
    expect(useProgressStore.getState().completedLessons['lesson-intro']?.status).toBe('completed');
  });

  it('supports helper functions with standalone record arguments', () => {
    const lessons = {
      l1: { status: 'viewed' as const, updatedAt: '2026-01-01' },
      l2: { status: 'completed' as const, updatedAt: '2026-01-01' },
    };
    expect(isLessonViewed(lessons, 'l1')).toBe(true);
    expect(isLessonCompleted(lessons, 'l1')).toBe(false);
    expect(isLessonViewed(lessons, 'l2')).toBe(true);
    expect(isLessonCompleted(lessons, 'l2')).toBe(true);
    expect(isLessonViewed(lessons, 'l3')).toBe(false);
    expect(isLessonCompleted(lessons, 'l3')).toBe(false);
  });
});

describe('knowledge check & practice tracking', () => {
  it('records knowledge check attempts, selected options, and objective mastery', () => {
    const store = useProgressStore.getState();

    // Attempt 1: incorrect
    store.recordKnowledgeCheckAnswer('lesson-k8s', 'q1', false, ['opt-wrong'], 'obj-k8s-arch');
    let record = useProgressStore.getState().knowledgeCheckResults['lesson-k8s']?.['q1'];
    expect(record).toMatchObject({
      correct: false,
      attempts: 1,
      selectedOptionIds: ['opt-wrong'],
      objectiveId: 'obj-k8s-arch',
    });
    expect(useProgressStore.getState().completedObjectives['obj-k8s-arch']).toBeUndefined();

    // Attempt 2: correct
    store.recordKnowledgeCheckAnswer('lesson-k8s', 'q1', true, ['opt-right'], 'obj-k8s-arch');
    record = useProgressStore.getState().knowledgeCheckResults['lesson-k8s']?.['q1'];
    expect(record).toMatchObject({
      correct: true,
      attempts: 2,
      selectedOptionIds: ['opt-right'],
      objectiveId: 'obj-k8s-arch',
    });
    // Objective is now mastered
    expect(useProgressStore.getState().completedObjectives['obj-k8s-arch']).toBe(true);
  });

  it('records practice results, attempts, hints, and preserves passed status', () => {
    const store = useProgressStore.getState();

    // Attempt 1: attempted with 1 hint
    store.recordPracticeResult('drill-yaml', 'attempted', 1, 'obj-yaml');
    let practice = useProgressStore.getState().practiceResults['drill-yaml'];
    expect(practice).toMatchObject({
      exerciseId: 'drill-yaml',
      status: 'attempted',
      attempts: 1,
      hintsUsed: 1,
      objectiveId: 'obj-yaml',
    });
    expect(useProgressStore.getState().completedObjectives['obj-yaml']).toBeUndefined();

    // Attempt 2: passed with 2 hints
    store.recordPracticeResult('drill-yaml', 'passed', 2, 'obj-yaml');
    practice = useProgressStore.getState().practiceResults['drill-yaml'];
    expect(practice).toMatchObject({
      exerciseId: 'drill-yaml',
      status: 'passed',
      attempts: 2,
      hintsUsed: 2,
    });
    expect(useProgressStore.getState().completedObjectives['obj-yaml']).toBe(true);

    // Attempt 3: subsequent submission does not downgrade 'passed' to 'attempted'
    store.recordPracticeResult('drill-yaml', 'attempted', 1, 'obj-yaml');
    practice = useProgressStore.getState().practiceResults['drill-yaml'];
    expect(practice?.status).toBe('passed');
    expect(practice?.attempts).toBe(3);
    expect(practice?.hintsUsed).toBe(2);
  });

  it('records and removes objective mastery directly', () => {
    const store = useProgressStore.getState();
    store.recordObjectiveMastery('obj-direct', true);
    expect(useProgressStore.getState().completedObjectives['obj-direct']).toBe(true);

    store.recordObjectiveMastery('obj-direct', false);
    expect(useProgressStore.getState().completedObjectives['obj-direct']).toBeUndefined();
  });
});

describe('local lab blocked status, reset & verification items', () => {
  const labOpts = {
    totalTasks: 2,
    taskIds: ['task-1', 'task-2'],
    completionStatus: 'self-completed' as const,
  };

  it('toggles lab blocked status and unblocking restores computed status', () => {
    const store = useProgressStore.getState();

    // Mark task 1 complete -> in-progress
    store.setLabTaskCompleted('lab-blocked-test', 'task-1', true, labOpts);
    expect(useProgressStore.getState().labs['lab-blocked-test']?.status).toBe('in-progress');

    // Mark blocked
    store.setLabBlocked('lab-blocked-test', true, labOpts);
    expect(useProgressStore.getState().labs['lab-blocked-test']?.status).toBe('blocked');
    expect(resolveLabStatus(useProgressStore.getState().labs['lab-blocked-test'], labOpts)).toBe('blocked');

    // Unmark blocked -> recomputes back to in-progress
    store.setLabBlocked('lab-blocked-test', false, labOpts);
    expect(useProgressStore.getState().labs['lab-blocked-test']?.status).toBe('in-progress');
  });

  it('tracks verification checklist items and includes them in task activity', () => {
    const store = useProgressStore.getState();
    store.setLabVerificationChecklistItem('lab-verify-test', 'task-1', 'check-pod', true, labOpts);

    const lab = useProgressStore.getState().labs['lab-verify-test'];
    expect(lab?.status).toBe('in-progress');
    expect(lab?.taskProgress['task-1']?.verificationChecked?.['check-pod']).toBe(true);
  });

  it('resets lab progress cleanly while preserving metadata', () => {
    const store = useProgressStore.getState();
    store.setLabTaskCompleted('lab-reset-test', 'task-1', true, labOpts);
    store.setLabChecklistItem('lab-reset-test', 'task-1', 'item-1', true, labOpts);
    store.setLabVerificationChecklistItem('lab-reset-test', 'task-1', 'v-1', true, labOpts);

    expect(useProgressStore.getState().labs['lab-reset-test']?.status).toBe('in-progress');

    // Reset lab
    store.resetLabProgress('lab-reset-test');
    const resetLab = useProgressStore.getState().labs['lab-reset-test'];
    expect(resetLab).toMatchObject({
      labId: 'lab-reset-test',
      status: 'not-started',
      totalTasks: 2,
      taskIds: ['task-1', 'task-2'],
      taskProgress: {},
    });
  });

  it('tracks lastVisited locations', () => {
    const store = useProgressStore.getState();
    store.setLastVisited({
      path: '/k8s/pods/lab/pod-basics',
      kind: 'lab',
      title: 'Lab 1: Pod Basics',
    });

    expect(useProgressStore.getState().lastVisited).toMatchObject({
      path: '/k8s/pods/lab/pod-basics',
      kind: 'lab',
      title: 'Lab 1: Pod Basics',
      timestamp: expect.any(String),
    });
  });
});

describe('JSON export & import data engine', () => {
  it('round-trips progress state through export and import cleanly', () => {
    const store = useProgressStore.getState();
    store.markLessonComplete('exported-lesson');
    store.recordObjectiveMastery('obj-export', true);
    store.recordKnowledgeCheckAnswer('exported-lesson', 'q1', true, ['o1'], 'obj-export');
    store.recordPracticeResult('drill-export', 'passed', 0, 'obj-export');
    store.setLastVisited({
      path: '/export-test',
      kind: 'concept',
      title: 'Export Concept',
      timestamp: '2026-11-29T12:00:00.000Z',
    });

    const exportedJson = exportProgressJson();
    expect(typeof exportedJson).toBe('string');
    const parsed = JSON.parse(exportedJson);
    expect(parsed.schemaVersion).toBe(2);

    // Reset store to empty
    resetStore();
    expect(useProgressStore.getState().completedLessons['exported-lesson']).toBeUndefined();

    // Import back
    const result = importProgressJson(exportedJson);
    expect(result.success).toBe(true);

    const restored = useProgressStore.getState();
    expect(restored.completedLessons['exported-lesson']?.status).toBe('completed');
    expect(restored.completedObjectives['obj-export']).toBe(true);
    expect(restored.practiceResults['drill-export']?.status).toBe('passed');
    expect(restored.lastVisited?.path).toBe('/export-test');
  });

  it('migrates legacy V1 progress during JSON import', () => {
    const v1Json = JSON.stringify({
      completedLessons: { 'v1-legacy-lesson': true },
      knowledgeCheckResults: { 'v1-legacy-lesson': { q1: true } },
      labs: {},
    });

    const result = importProgressJson(v1Json);
    expect(result.success).toBe(true);
    expect(useProgressStore.getState().completedLessons['v1-legacy-lesson']).toEqual({
      status: 'completed',
      updatedAt: EPOCH_ISO,
    });
  });

  it('rejects invalid JSON and invalid schemas with meaningful errors', () => {
    expect(importProgressJson('not a json')).toEqual({
      success: false,
      error: 'Invalid JSON format',
    });

    expect(importProgressJson('[]')).toEqual({
      success: false,
      error: 'Progress data must be a JSON object',
    });

    expect(importProgressJson('{"randomField": 123}')).toEqual({
      success: false,
      error: 'Unsupported or unrecognised progress schema',
    });
  });
});

describe('progressStore — multi-task lab completion regressions (Slice C & D)', () => {
  const threeTasks = ['task-1', 'task-2', 'task-3'];
  const localLabOpts = {
    totalTasks: 3,
    taskIds: threeTasks,
    completionStatus: 'self-completed' as const,
  };

  it('1. reports not-started for a multi-task lab with no completed tasks', () => {
    expect(computeLabStatus({}, localLabOpts)).toBe('not-started');
  });

  it('2. does NOT prematurely complete a multi-task lab when only the first task is completed', () => {
    useProgressStore.getState().setLabTaskCompleted('k8s-lab', 'task-1', true, localLabOpts);
    const lab = useProgressStore.getState().labs['k8s-lab'];
    expect(lab?.status).toBe('in-progress');
    expect(lab?.totalTasks).toBe(3);
    expect(lab?.taskProgress['task-1']?.completed).toBe(true);
    expect(lab?.taskProgress['task-2']).toBeUndefined();
  });

  it('3. marks a local lab self-completed only after every required task is explicitly completed', () => {
    const store = useProgressStore.getState();
    store.setLabTaskCompleted('k8s-lab', 'task-1', true, localLabOpts);
    store.setLabTaskCompleted('k8s-lab', 'task-2', true, localLabOpts);
    expect(useProgressStore.getState().labs['k8s-lab']?.status).toBe('in-progress');

    store.setLabTaskCompleted('k8s-lab', 'task-3', true, localLabOpts);
    expect(useProgressStore.getState().labs['k8s-lab']?.status).toBe('self-completed');
  });

  it('4. preserves partial progress when reopening a partially completed lab across reloads', async () => {
    await useProgressStore.getState().load();
    useProgressStore.getState().setLabChecklistItem('reopen-lab', 'task-1', 'checked-pod', true, localLabOpts);
    useProgressStore.getState().setLabTaskCompleted('reopen-lab', 'task-1', true, localLabOpts);
    await vi.waitFor(() => expect(db.has(STORAGE_KEY)).toBe(true));

    resetStore();
    await useProgressStore.getState().load();

    const reopened = useProgressStore.getState().labs['reopen-lab'];
    expect(reopened?.status).toBe('in-progress');
    expect(reopened?.totalTasks).toBe(3);
    expect(reopened?.taskProgress['task-1']).toMatchObject({
      taskId: 'task-1',
      completed: true,
      checklist: { 'checked-pod': true },
    });
  });

  it('5. treats repeated completion actions as idempotent without redundant writes', async () => {
    await useProgressStore.getState().load();
    idbSetMock.mockClear();

    useProgressStore.getState().setLabTaskCompleted('idem-lab', 'task-1', true, localLabOpts);
    expect(idbSetMock).toHaveBeenCalledTimes(1);

    // Repeating the exact same completion action must not trigger another persist.
    useProgressStore.getState().setLabTaskCompleted('idem-lab', 'task-1', true, localLabOpts);
    expect(idbSetMock).toHaveBeenCalledTimes(1);
    expect(useProgressStore.getState().labs['idem-lab']?.status).toBe('in-progress');
  });

  it('6. never auto-completes a lab with zero tasks (even if obsolete entries exist)', () => {
    expect(computeLabStatus({}, { totalTasks: 0, taskIds: [], completionStatus: 'self-completed' })).toBe(
      'not-started',
    );
    expect(
      computeLabStatus(
        { orphan: { taskId: 'orphan', completed: true, checklist: {}, verificationChecked: {} } },
        { totalTasks: 0, taskIds: [], completionStatus: 'self-completed' },
      ),
    ).toBe('not-started');
  });

  it('7. reconciles legacy completed record with 1/3 tasks to in-progress while preserving valid progress', async () => {
    db.set(STORAGE_KEY, {
      completedLessons: {},
      knowledgeCheckResults: {},
      labs: {
        'legacy-lab': {
          labId: 'legacy-lab',
          status: 'completed',
          taskProgress: {
            'task-1': { taskId: 'task-1', completed: true, checklist: { 'ran-cmd': true } },
          },
        },
      },
    });

    await useProgressStore.getState().load();
    idbSetMock.mockClear();

    useProgressStore.getState().reconcileLabProgress('legacy-lab', localLabOpts);

    const reconciled = useProgressStore.getState().labs['legacy-lab'];
    expect(reconciled).toMatchObject({
      status: 'in-progress',
      totalTasks: 3,
      taskIds: threeTasks,
      taskProgress: {
        'task-1': { taskId: 'task-1', completed: true, checklist: { 'ran-cmd': true } },
      },
    });
    expect(idbSetMock).toHaveBeenCalledTimes(1);

    // Repeating reconciliation is idempotent and causes zero extra IndexedDB writes.
    useProgressStore.getState().reconcileLabProgress('legacy-lab', localLabOpts);
    expect(idbSetMock).toHaveBeenCalledTimes(1);
  });

  it('8. keeps a legacy completed record completed when all required tasks are completed', async () => {
    db.set(STORAGE_KEY, {
      completedLessons: {},
      knowledgeCheckResults: {},
      labs: {
        'legacy-done': {
          labId: 'legacy-done',
          status: 'completed',
          taskProgress: {
            'task-1': { taskId: 'task-1', completed: true, checklist: {} },
            'task-2': { taskId: 'task-2', completed: true, checklist: {} },
            'task-3': { taskId: 'task-3', completed: true, checklist: {} },
          },
        },
      },
    });

    await useProgressStore.getState().load();
    useProgressStore.getState().reconcileLabProgress('legacy-done', localLabOpts);

    expect(useProgressStore.getState().labs['legacy-done']).toMatchObject({
      status: 'completed',
      totalTasks: 3,
      taskIds: threeTasks,
    });
  });

  it('9. ignores obsolete completed task IDs during computeLabStatus, reconciliation, and mergeLabs()', async () => {
    // Stored snapshot has 2 obsolete completed tasks + 1 valid task out of 2 required tasks.
    db.set(STORAGE_KEY, {
      completedLessons: {},
      knowledgeCheckResults: {},
      labs: {
        'obsolete-lab': {
          labId: 'obsolete-lab',
          status: 'completed',
          taskProgress: {
            'obsolete-a': { taskId: 'obsolete-a', completed: true, checklist: {} },
            'obsolete-b': { taskId: 'obsolete-b', completed: true, checklist: {} },
          },
        },
      },
    });

    // Interleave an in-memory write for task-1 with authoritative taskIds before load() resolves.
    holdReads = true;
    const loading = useProgressStore.getState().load();
    useProgressStore.getState().setLabTaskCompleted('obsolete-lab', 'task-1', true, {
      taskIds: ['task-1', 'task-2'],
      totalTasks: 2,
      completionStatus: 'self-completed',
    });

    releaseRead!();
    await loading;

    // Even though 3 entries in taskProgress have completed=true, task-2 is missing -> must stay in-progress!
    expect(useProgressStore.getState().labs['obsolete-lab']?.status).toBe('in-progress');

    // Duplicate taskIds must not inflate completion either.
    expect(
      computeLabStatus(
        { 'task-1': { taskId: 'task-1', completed: true, checklist: {}, verificationChecked: {} } },
        { taskIds: ['task-1', 'task-1', 'task-2'], completionStatus: 'self-completed' },
      ),
    ).toBe('in-progress');

    // Only obsolete tasks completed -> not-started (zero required tasks touched).
    expect(
      computeLabStatus(
        { 'obsolete-only': { taskId: 'obsolete-only', completed: true, checklist: {}, verificationChecked: {} } },
        { taskIds: ['task-1', 'task-2'], completionStatus: 'self-completed' },
      ),
    ).toBe('not-started');
  });

  it('10. does not write to IndexedDB when reconciling an untouched lab or an already-consistent record', async () => {
    await useProgressStore.getState().load();
    idbSetMock.mockClear();

    // Untouched lab: strict no-op, zero writes.
    useProgressStore.getState().reconcileLabProgress('never-started-lab', localLabOpts);
    expect(useProgressStore.getState().labs['never-started-lab']).toBeUndefined();
    expect(idbSetMock).not.toHaveBeenCalled();

    // Already-consistent record: zero extra writes.
    useProgressStore.getState().setLabTaskCompleted('clean-lab', 'task-1', true, localLabOpts);
    expect(idbSetMock).toHaveBeenCalledTimes(1);
    useProgressStore.getState().reconcileLabProgress('clean-lab', localLabOpts);
    expect(idbSetMock).toHaveBeenCalledTimes(1);
  });

  it('11. never silently upgrades an incomplete legacy status to completed during reconciliation', async () => {
    db.set(STORAGE_KEY, {
      completedLessons: {},
      knowledgeCheckResults: {},
      labs: {
        'incomplete-status-lab': {
          labId: 'incomplete-status-lab',
          status: 'in-progress',
          taskProgress: {
            'task-1': { taskId: 'task-1', completed: true, checklist: {} },
            'task-2': { taskId: 'task-2', completed: true, checklist: {} },
          },
        },
      },
    });

    await useProgressStore.getState().load();
    useProgressStore.getState().reconcileLabProgress('incomplete-status-lab', {
      taskIds: ['task-1', 'task-2'],
      completionStatus: 'self-completed',
    });

    expect(useProgressStore.getState().labs['incomplete-status-lab']?.status).toBe('in-progress');
  });

  it('12. preserves backward compatibility for callers supplying only totalTasks', () => {
    useProgressStore.getState().setLabTaskCompleted('total-only-lab', 't1', true, { totalTasks: 2 });
    expect(useProgressStore.getState().labs['total-only-lab']?.status).toBe('in-progress');

    useProgressStore.getState().setLabTaskCompleted('total-only-lab', 't2', true, { totalTasks: 2 });
    expect(useProgressStore.getState().labs['total-only-lab']?.status).toBe('completed');
  });
});
