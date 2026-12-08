import { describe, it, expect, vi } from 'vitest';
import { createPracticeRegistry, mergePracticeLoaders, type PracticeExerciseLoader } from './registry';
import { practiceLoaders, practiceRegistry } from '../../content/practice-loaders';
import type { ChoiceExercise } from './types';

const sampleChoice: ChoiceExercise = {
  id: 'sample-choice',
  type: 'choice',
  title: 'Sample',
  instructions: 'Pick one',
  difficulty: 'beginner',
  learningObjective: 'obj',
  selectionMode: 'single',
  options: [
    { id: 'a', label: 'A', correct: true, explanation: 'Right' },
    { id: 'b', label: 'B', correct: false, explanation: 'Wrong' },
  ],
  hints: [],
  explanation: 'A is right.',
};

describe('createPracticeRegistry', () => {
  it('loads exercises lazily, caches resolved items, and deduplicates concurrent loads', async () => {
    const alpha = vi.fn<PracticeExerciseLoader>(async () => sampleChoice);
    const beta = vi.fn<PracticeExerciseLoader>(async () => ({ ...sampleChoice, id: 'beta' }));
    const reg = createPracticeRegistry({ 'sample-choice': alpha, beta });

    expect(reg.has('sample-choice')).toBe(true);
    expect(reg.has('missing')).toBe(false);
    expect(reg.peek('sample-choice')).toBeUndefined();

    const [a, b] = await Promise.all([reg.load('sample-choice'), reg.load('sample-choice')]);
    expect(a).toBe(sampleChoice);
    expect(b).toBe(sampleChoice);
    expect(alpha).toHaveBeenCalledTimes(1);
    expect(beta).not.toHaveBeenCalled();
    expect(reg.peek('sample-choice')).toBe(sampleChoice);
    expect(await reg.load('missing')).toBeUndefined();
  });

  it('does not cache failed loads so retries work cleanly', async () => {
    let calls = 0;
    const flaky = vi.fn<PracticeExerciseLoader>(async () => {
      calls += 1;
      if (calls === 1) throw new Error('network error');
      return sampleChoice;
    });
    const reg = createPracticeRegistry({ flaky });

    await expect(reg.load('flaky')).rejects.toThrow('network error');
    expect(reg.peek('flaky')).toBeUndefined();
    await expect(reg.load('flaky')).resolves.toBe(sampleChoice);
    expect(calls).toBe(2);
  });

  it('rejects duplicate exercise IDs across domain loader maps', () => {
    const loader: PracticeExerciseLoader = async () => sampleChoice;
    expect(() => mergePracticeLoaders({ dup: loader }, { dup: loader })).toThrow(/Duplicate practice exercise loader/);
  });
});

describe('practiceRegistry (Kubernetes, Networking, and Cloud exercises)', () => {
  it('registers all 29 exercises lazily as thunks across K8s, Networking, and Cloud and loads each by ID', async () => {
    const ids = practiceRegistry.listIds();
    expect(ids.length).toBe(29);
    expect(ids.filter((id) => id.startsWith('k8s-practice-')).length).toBe(9);
    expect(ids.filter((id) => id.startsWith('net-practice-')).length).toBe(10);
    expect(ids.filter((id) => id.startsWith('cloud-practice-')).length).toBe(10);
    for (const loader of Object.values(practiceLoaders)) {
      expect(typeof loader).toBe('function');
    }

    const loaded = await Promise.all(ids.map((id) => practiceRegistry.load(id)));
    const types = new Set(loaded.map((ex) => ex?.type));
    expect(types).toEqual(
      new Set([
        'choice',
        'ordering',
        'matching',
        'fill-blank',
        'yaml-config',
        'json-config',
        'cli-command',
        'debugging',
        'scenario-decision',
      ]),
    );
  });
});
