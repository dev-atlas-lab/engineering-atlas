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

  it('6. never auto-completes a lab with zero tasks', () => {
    expect(computeLabStatus({}, { totalTasks: 0, taskIds: [], completionStatus: 'self-completed' })).toBe(
      'not-started',
    );
    expect(
      computeLabStatus(
        { orphan: { taskId: 'orphan', completed: true, checklist: {} } },
        { totalTasks: 0, taskIds: [], completionStatus: 'self-completed' },
      ),
    ).toBe('in-progress');
  });

  it('7. reconciles legacy persisted records that have missing task entries honestly', async () => {
    // Legacy record written before the totalTasks fix: only task-1 exists, prematurely marked completed.
    db.set(STORAGE_KEY, {
      completedLessons: {},
      knowledgeCheckResults: {},
      labs: {
        'legacy-lab': {
          labId: 'legacy-lab',
          status: 'completed',
          taskProgress: {
            'task-1': { taskId: 'task-1', completed: true, checklist: {} },
          },
        },
      },
    });

    await useProgressStore.getState().load();
    const legacy = useProgressStore.getState().labs['legacy-lab']!;
    // Evaluating against the real 3-task definition immediately reports in-progress, not complete.
    expect(computeLabStatus(legacy.taskProgress, localLabOpts)).toBe('in-progress');

    // Checking a checklist item on task-2 reconciles persisted status to in-progress with totalTasks=3.
    useProgressStore.getState().setLabChecklistItem('legacy-lab', 'task-2', 'step-done', true, localLabOpts);
    expect(useProgressStore.getState().labs['legacy-lab']).toMatchObject({
      status: 'in-progress',
      totalTasks: 3,
    });
  });
});
