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

const { useProgressStore, computeLabStatus } = await import('./progress-store');

const STORAGE_KEY = 'engineering-atlas-progress';

function resetStore() {
  useProgressStore.setState({ loaded: false, completedLessons: {}, knowledgeCheckResults: {}, labs: {} });
}

beforeEach(() => {
  db.clear();
  idbSetMock.mockClear();
  holdReads = false;
  releaseRead = null;
  resetStore();
});

describe('progressStore persistence', () => {
  it('persists a completed lesson so a later load (a page reload) restores it', async () => {
    await useProgressStore.getState().load();
    useProgressStore.getState().markLessonComplete('vm-architecture');
    await vi.waitFor(() => expect(db.has(STORAGE_KEY)).toBe(true));

    resetStore(); // simulate a fresh page load: empty in-memory state
    await useProgressStore.getState().load();
    expect(useProgressStore.getState().completedLessons).toEqual({ 'vm-architecture': true });
    expect(useProgressStore.getState().loaded).toBe(true);
  });

  it('keeps writes made before the IndexedDB load resolves (deep-link race)', async () => {
    db.set(STORAGE_KEY, {
      completedLessons: { 'older-lesson': true },
      knowledgeCheckResults: { 'older-lesson': { q1: false } },
      labs: {},
    });
    holdReads = true;
    const loading = useProgressStore.getState().load();

    // The lesson page marks itself complete before the stored snapshot arrives.
    useProgressStore.getState().markLessonComplete('how-dns-resolution-works');
    useProgressStore.getState().recordKnowledgeCheckAnswer('older-lesson', 'q1', true);

    // Those early writes must not have overwritten the stored snapshot.
    expect(db.get(STORAGE_KEY)).toMatchObject({ completedLessons: { 'older-lesson': true } });

    releaseRead!();
    await loading;
    const state = useProgressStore.getState();
    expect(state.completedLessons).toEqual({ 'older-lesson': true, 'how-dns-resolution-works': true });
    // The newer in-memory answer wins over the older stored one.
    expect(state.knowledgeCheckResults['older-lesson']).toEqual({ q1: true });

    // And the merged result — not just this session's writes — is what gets saved.
    await vi.waitFor(() =>
      expect(db.get(STORAGE_KEY)).toMatchObject({
        completedLessons: { 'older-lesson': true, 'how-dns-resolution-works': true },
        knowledgeCheckResults: { 'older-lesson': { q1: true } },
      }),
    );
  });

  it('tracks lab checklist items and marks a lab complete once every task is complete', () => {
    const store = useProgressStore.getState();
    store.setLabChecklistItem('lab-1', 'task-a', 'item', true);
    store.setLabTaskCompleted('lab-1', 'task-a', true);
    expect(useProgressStore.getState().labs['lab-1']).toMatchObject({
      status: 'completed',
      taskProgress: { 'task-a': { completed: true, checklist: { item: true } } },
    });
    useProgressStore.getState().setLabTaskCompleted('lab-1', 'task-b', false);
    expect(useProgressStore.getState().labs['lab-1']?.status).toBe('in-progress');
  });

  it('starts empty and marks itself loaded when nothing is stored', async () => {
    await useProgressStore.getState().load();
    expect(useProgressStore.getState()).toMatchObject({ loaded: true, completedLessons: {}, labs: {} });
  });
});

describe('progressStore — multi-task lab completion regressions', () => {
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
    expect(reopened?.taskProgress['task-1']).toEqual({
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
        { orphan: { taskId: 'orphan', completed: true, checklist: {} } },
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
        { 'task-1': { taskId: 'task-1', completed: true, checklist: {} } },
        { taskIds: ['task-1', 'task-1', 'task-2'], completionStatus: 'self-completed' },
      ),
    ).toBe('in-progress');

    // Only obsolete tasks completed -> not-started (zero required tasks touched).
    expect(
      computeLabStatus(
        { 'obsolete-only': { taskId: 'obsolete-only', completed: true, checklist: {} } },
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
