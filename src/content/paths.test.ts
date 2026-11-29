import { describe, it, expect } from 'vitest';
import {
  createLearningPathRegistry,
  findLearningPath,
  findLearningPathsForDomain,
  kubernetesLocalLabTrack,
  learningPaths,
  resolvePathStep,
  validateLearningPaths,
} from './paths';
import { defaultRegistry } from './registry';
import type { LearningPath } from './types';

describe('LearningPath registry and pilot track', () => {
  it('registers the Kubernetes Local Lab Track cleanly with zero validation issues', () => {
    expect(learningPaths.map((p) => p.id)).toContain('kubernetes-local-lab-track');
    expect(findLearningPath('kubernetes-local-lab-track')).toBe(kubernetesLocalLabTrack);
    expect(findLearningPath('nonexistent-path')).toBeUndefined();
    expect(findLearningPathsForDomain('kubernetes-fundamentals')).toContain(kubernetesLocalLabTrack);
    expect(findLearningPathsForDomain('nonexistent')).toEqual([]);
    expect(validateLearningPaths(learningPaths, defaultRegistry)).toEqual([]);
  });

  it('organizes the pilot track into 5 ordered modules and 14 concept-backed steps with planned local labs', () => {
    expect(kubernetesLocalLabTrack.modules).toHaveLength(5);
    const allSteps = kubernetesLocalLabTrack.modules.flatMap((m) => m.steps);
    expect(allSteps).toHaveLength(14);

    for (const step of allSteps) {
      const resolved = resolvePathStep(step, defaultRegistry);
      expect(resolved.conceptLocation, step.id).toBeDefined();
      expect(resolved.available, step.id).toBe(true);
      expect(resolved.plannedActivities.length, step.id).toBeGreaterThan(0);
      for (const planned of resolved.plannedActivities) {
        expect(planned.status).toBe('planned');
      }
    }

    // Existing simulation labs are linked only where they actually exist on the concept
    const step5 = resolvePathStep(allSteps[4]!, defaultRegistry);
    expect(step5.lab?.id).toBe('deployment-scaling-simulator');
    expect(step5.labPath).toBe('/kubernetes-fundamentals/workloads/deployment/labs/deployment-scaling-simulator');
  });

  it('safely resolves unknown concept, lesson, and lab references without throwing', () => {
    const unknownConcept = resolvePathStep(
      { id: 'bad-1', title: 'Unknown', conceptId: 'does-not-exist' },
      defaultRegistry,
    );
    expect(unknownConcept.available).toBe(false);
    expect(unknownConcept.conceptLocation).toBeUndefined();
    expect(unknownConcept.labPath).toBeUndefined();

    const badLessonAndLab = resolvePathStep(
      {
        id: 'bad-2',
        title: 'Pod with bad refs',
        conceptId: 'pod',
        lessonId: 'nonexistent-lesson',
        labId: 'nonexistent-lab',
      },
      defaultRegistry,
    );
    expect(badLessonAndLab.conceptLocation?.path).toBe('/kubernetes-fundamentals/workloads/pod');
    expect(badLessonAndLab.lesson).toBeUndefined();
    expect(badLessonAndLab.lessonPath).toBeUndefined();
    expect(badLessonAndLab.lab).toBeUndefined();
    expect(badLessonAndLab.labPath).toBeUndefined();
  });

  it('detects duplicate path/module/step/planned IDs and unknown domain/concept/lesson/lab references', () => {
    const brokenPath: LearningPath = {
      id: 'dup-path',
      title: 'Broken',
      description: 'Broken path',
      domainId: 'missing-domain',
      modules: [
        {
          id: 'mod-1',
          title: 'Mod 1',
          description: 'd',
          steps: [
            {
              id: 's1',
              title: 'Step 1',
              conceptId: 'unknown-concept',
              plannedActivities: [
                { id: 'p1', kind: 'local-lab', title: 'P1', summary: 's', status: 'planned' },
                { id: 'p1', kind: 'practice', title: 'P1 dup', summary: 's', status: 'planned' },
              ],
            },
            {
              id: 's1',
              title: 'Step 1 dup',
              conceptId: 'pod',
              lessonId: 'no-lesson',
              labId: 'no-lab',
            },
          ],
        },
        { id: 'mod-1', title: 'Mod 1 dup', description: 'd', steps: [] },
      ],
    };

    const issues = validateLearningPaths([brokenPath, brokenPath], defaultRegistry);
    const codes = new Set(issues.map((i) => i.code));
    expect(codes).toContain('duplicate-path-id');
    expect(codes).toContain('unknown-domain-id');
    expect(codes).toContain('duplicate-module-id');
    expect(codes).toContain('duplicate-step-id');
    expect(codes).toContain('unknown-concept-id');
    expect(codes).toContain('unknown-lesson-id');
    expect(codes).toContain('unknown-lab-id');
    expect(codes).toContain('duplicate-planned-activity-id');
  });

  it('supports isolated custom path registries', () => {
    const registry = createLearningPathRegistry([kubernetesLocalLabTrack]);
    expect(registry.findLearningPath('kubernetes-local-lab-track')).toBe(kubernetesLocalLabTrack);
    expect(registry.findLearningPath('other')).toBeUndefined();
  });
});
