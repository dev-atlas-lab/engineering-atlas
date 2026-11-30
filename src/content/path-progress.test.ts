import { describe, it, expect } from 'vitest';
import { computePathProgress } from './path-progress';
import { kubernetesLocalLabTrack } from './paths';
import { defaultRegistry } from './registry';
import { emptyPersistedV2, type PersistedProgressV2 } from '../stores/progress-store';
import type { LearningPath } from './types';

describe('computePathProgress', () => {
  it('correctly calculates initial 4-tier unit states on an empty progress store', () => {
    const progress = emptyPersistedV2();
    const summary = computePathProgress(kubernetesLocalLabTrack, progress, defaultRegistry);

    expect(summary.pathId).toBe('kubernetes-local-lab-track');
    expect(summary.totalSteps).toBe(14);
    expect(summary.executableSteps).toBe(14);
    expect(summary.plannedSteps).toBe(0);
    expect(summary.totalPlannedActivities).toBe(0);
    expect(summary.completedSteps).toBe(0);
    expect(summary.inProgressSteps).toBe(0);
    expect(summary.percentComplete).toBe(0);
    expect(summary.isCompleted).toBe(false);

    // Step 1 has no prerequisites: available
    const step1 = summary.stepStatesById.get('step-01-local-env-setup');
    expect(step1).toBeDefined();
    expect(step1?.status).toBe('available');
    expect(step1?.isAvailable).toBe(true);
    expect(step1?.isCompleted).toBe(false);
    expect(step1?.isInProgress).toBe(false);
    expect(step1?.isLocked).toBe(false);
    expect(step1?.executable).toBe(true);

    // Step 2 depends on Step 1: locked
    const step2 = summary.stepStatesById.get('step-02-kubectl-fundamentals');
    expect(step2).toBeDefined();
    expect(step2?.status).toBe('locked');
    expect(step2?.isLocked).toBe(true);
    expect(step2?.prerequisites).toHaveLength(1);
    expect(step2?.prerequisites[0]?.met).toBe(false);
    expect(step2?.prerequisites[0]?.id).toBe('step-01-local-env-setup');

    // Earliest available step is recommended
    expect(summary.nextRecommendedStep).toBeDefined();
    expect(summary.nextRecommendedStep?.stepState.step.id).toBe('step-01-local-env-setup');
    expect(summary.nextRecommendedStep?.rationale.reason).toBe('first-available');
  });

  it('enforces viewed vs. completed separation: lesson viewed is in-progress and does not increment completed counter', () => {
    const progress: PersistedProgressV2 = {
      ...emptyPersistedV2(),
      completedLessons: {
        'what-is-kubernetes-lesson': {
          status: 'viewed',
          updatedAt: '2026-11-30T00:00:00Z',
        },
      },
    };

    const mockPath: LearningPath = {
      id: 'lesson-path',
      title: 'Lesson Path',
      description: 'Path with lesson-only step',
      domainId: 'kubernetes-fundamentals',
      modules: [
        {
          id: 'mod-1',
          title: 'Mod 1',
          description: 'Mod 1',
          steps: [
            {
              id: 'step-lesson',
              title: 'Lesson Step',
              conceptId: 'what-is-kubernetes',
              lessonId: 'what-is-kubernetes-lesson',
            },
          ],
        },
      ],
    };

    const summary = computePathProgress(mockPath, progress, defaultRegistry);
    const step = summary.stepStatesById.get('step-lesson');

    expect(step?.status).toBe('in-progress');
    expect(step?.isInProgress).toBe(true);
    expect(step?.isCompleted).toBe(false);
    expect(summary.completedSteps).toBe(0);
    expect(summary.percentComplete).toBe(0);
  });

  it('correctly computes completion percentage using executable steps as denominator', () => {
    // Complete Step 1 and Step 2 of the 14-step track
    const progress: PersistedProgressV2 = {
      ...emptyPersistedV2(),
      labs: {
        'k8s-lab-01-local-env-setup': {
          labId: 'k8s-lab-01-local-env-setup',
          status: 'self-completed',
          taskProgress: {},
        },
        'k8s-lab-02-kubectl-fundamentals': {
          labId: 'k8s-lab-02-kubectl-fundamentals',
          status: 'self-completed',
          taskProgress: {},
        },
      },
    };

    const summary = computePathProgress(kubernetesLocalLabTrack, progress, defaultRegistry);

    expect(summary.executableSteps).toBe(14);
    expect(summary.plannedSteps).toBe(0);
    expect(summary.totalPlannedActivities).toBe(0);
    expect(summary.completedSteps).toBe(2);
    // 2 / 14 = 14%
    expect(summary.percentComplete).toBe(14);
    expect(summary.isCompleted).toBe(false);

    // Step 1 and 2 completed
    expect(summary.stepStatesById.get('step-01-local-env-setup')?.status).toBe('completed');
    expect(summary.stepStatesById.get('step-02-kubectl-fundamentals')?.status).toBe('completed');

    // Step 3 (depends on Step 2) is now unlocked and available
    const step3 = summary.stepStatesById.get('step-03-namespaces-and-pods');
    expect(step3?.status).toBe('available');

    // Next recommended step should be Step 3
    expect(summary.nextRecommendedStep?.stepState.step.id).toBe('step-03-namespaces-and-pods');
    expect(summary.nextRecommendedStep?.rationale.reason).toBe('first-available');
  });

  it('marks path as completed and emits nextRecommendedStep = undefined when all 14 executable steps complete', () => {
    const liveLabs = [
      'k8s-lab-01-local-env-setup',
      'k8s-lab-02-kubectl-fundamentals',
      'k8s-lab-03-namespaces-and-pods',
      'k8s-lab-04-yaml-manifests',
      'k8s-lab-05-deployments-and-replicasets',
      'k8s-lab-06-services-and-networking',
      'k8s-lab-07-configmaps-and-secrets',
      'k8s-lab-08-storage-pv-pvc-sc',
      'k8s-lab-09-probes-and-resources',
      'k8s-lab-10-scheduling-and-nodes',
      'k8s-lab-11-rbac-and-serviceaccounts',
      'k8s-lab-12-ingress-and-routing',
      'k8s-lab-13-troubleshooting-observability',
      'k8s-lab-14-helm-workflows',
    ];

    const progress: PersistedProgressV2 = {
      ...emptyPersistedV2(),
      labs: Object.fromEntries(
        liveLabs.map((labId) => [
          labId,
          {
            labId,
            status: 'self-completed',
            taskProgress: {},
          },
        ]),
      ),
    };

    const summary = computePathProgress(kubernetesLocalLabTrack, progress, defaultRegistry);

    expect(summary.completedSteps).toBe(14);
    expect(summary.executableSteps).toBe(14);
    expect(summary.percentComplete).toBe(100);
    expect(summary.isCompleted).toBe(true);
    expect(summary.nextRecommendedStep).toBeUndefined();
  });

  it('prioritizes in-progress steps over available steps in next recommended step selection', () => {
    const progress: PersistedProgressV2 = {
      ...emptyPersistedV2(),
      labs: {
        'k8s-lab-01-local-env-setup': {
          labId: 'k8s-lab-01-local-env-setup',
          status: 'self-completed',
          taskProgress: {},
        },
        'k8s-lab-02-kubectl-fundamentals': {
          labId: 'k8s-lab-02-kubectl-fundamentals',
          status: 'in-progress',
          taskProgress: {
            task1: { taskId: 'task1', completed: true, checklist: {} },
          },
        },
      },
    };

    const summary = computePathProgress(kubernetesLocalLabTrack, progress, defaultRegistry);

    expect(summary.nextRecommendedStep).toBeDefined();
    expect(summary.nextRecommendedStep?.stepState.step.id).toBe('step-02-kubectl-fundamentals');
    expect(summary.nextRecommendedStep?.rationale.reason).toBe('in-progress');
    expect(summary.nextRecommendedStep?.rationale.message).toContain('Resume');
  });

  it('safely handles circular prerequisite dependencies without infinite loops', () => {
    const cyclicPath: LearningPath = {
      id: 'cyclic-path',
      title: 'Cyclic Path',
      description: 'Path with circular dependency',
      domainId: 'kubernetes-fundamentals',
      modules: [
        {
          id: 'mod-1',
          title: 'Mod 1',
          description: 'Mod 1',
          steps: [
            {
              id: 'step-a',
              title: 'Step A',
              conceptId: 'what-is-kubernetes',
              prerequisites: ['step-b'],
            },
            {
              id: 'step-b',
              title: 'Step B',
              conceptId: 'pod',
              prerequisites: ['step-a'],
            },
          ],
        },
      ],
    };

    const summary = computePathProgress(cyclicPath, emptyPersistedV2(), defaultRegistry);
    expect(summary.stepStatesById.get('step-a')?.status).toBe('locked');
    expect(summary.stepStatesById.get('step-b')?.status).toBe('locked');
  });

  it('gracefully handles missing or unknown prerequisite IDs without throwing', () => {
    const pathWithMissingPrereq: LearningPath = {
      id: 'missing-prereq-path',
      title: 'Missing Prereq Path',
      description: 'Path with nonexistent prerequisite',
      domainId: 'kubernetes-fundamentals',
      modules: [
        {
          id: 'mod-1',
          title: 'Mod 1',
          description: 'Mod 1',
          steps: [
            {
              id: 'step-orphan',
              title: 'Step Orphan',
              conceptId: 'what-is-kubernetes',
              prerequisites: ['nonexistent-step-id'],
            },
          ],
        },
      ],
    };

    expect(() => {
      const summary = computePathProgress(pathWithMissingPrereq, emptyPersistedV2(), defaultRegistry);
      const step = summary.stepStatesById.get('step-orphan');
      expect(step?.status).toBe('locked');
      expect(step?.prerequisites[0]?.met).toBe(false);
      expect(step?.prerequisites[0]?.id).toBe('nonexistent-step-id');
    }).not.toThrow();
  });

  describe('advisory prerequisite safety', () => {
    it('treats explicitly prefixed advisory prerequisites as non-blocking', () => {
      const pathWithAdvisory: LearningPath = {
        id: 'advisory-path',
        title: 'Advisory Path',
        description: 'Path with advisory prerequisites',
        domainId: 'kubernetes-fundamentals',
        modules: [
          {
            id: 'mod-1',
            title: 'Mod 1',
            description: 'Mod 1',
            steps: [
              {
                id: 'step-advisory',
                title: 'Advisory Step',
                conceptId: 'what-is-kubernetes',
                prerequisites: [
                  'advisory:Basic terminal and Linux CLI familiarity',
                  'advisory-Docker basics',
                  'advisory_Git basics',
                ],
              },
            ],
          },
        ],
      };

      const summary = computePathProgress(pathWithAdvisory, emptyPersistedV2(), defaultRegistry);
      const step = summary.stepStatesById.get('step-advisory');
      expect(step?.status).toBe('available');
      expect(step?.prerequisites).toHaveLength(3);
      for (const p of step!.prerequisites) {
        expect(p.kind).toBe('advisory');
        expect(p.met).toBe(true);
      }
    });

    it('does not treat malformed whitespace prerequisites without advisory: prefix as advisory', () => {
      const pathWithMalformedWhitespace: LearningPath = {
        id: 'malformed-whitespace-path',
        title: 'Malformed Whitespace Path',
        description: 'Path with malformed whitespace prerequisite',
        domainId: 'kubernetes-fundamentals',
        modules: [
          {
            id: 'mod-1',
            title: 'Mod 1',
            description: 'Mod 1',
            steps: [
              {
                id: 'step-typo',
                title: 'Typo Step',
                conceptId: 'what-is-kubernetes',
                prerequisites: ['step-01-local-env-setup '],
              },
            ],
          },
        ],
      };

      const summary = computePathProgress(pathWithMalformedWhitespace, emptyPersistedV2(), defaultRegistry);
      const step = summary.stepStatesById.get('step-typo');
      // Should NOT be treated as advisory (which would make it met: true)
      expect(step?.status).toBe('locked');
      expect(step?.prerequisites[0]?.kind).toBe('step');
      expect(step?.prerequisites[0]?.met).toBe(false);
    });
  });

  describe('mixed executable and planned activities regression suite', () => {
    const mockMixedPath: LearningPath = {
      id: 'mock-mixed-path',
      title: 'Mock Mixed Path',
      description: 'Path for mixed executable and planned activities',
      domainId: 'kubernetes-fundamentals',
      modules: [
        {
          id: 'mod-1',
          title: 'Module 1',
          description: 'Module with mixed activities',
          steps: [
            {
              id: 'step-exec-only',
              title: 'Executable Step',
              conceptId: 'what-is-kubernetes',
              labId: 'k8s-lab-01-local-env-setup',
            },
            {
              id: 'step-planned-only',
              title: 'Planned Step',
              conceptId: 'what-is-kubernetes',
              prerequisites: ['step-exec-only'],
              plannedActivities: [
                {
                  id: 'future-lab',
                  kind: 'local-lab',
                  title: 'Future Lab',
                  summary: 'Coming soon',
                  status: 'planned',
                },
              ],
            },
            {
              id: 'step-mixed',
              title: 'Mixed Step',
              conceptId: 'rolling-updates',
              labId: 'deployment-rollout-simulator',
              prerequisites: ['step-exec-only'],
              plannedActivities: [
                {
                  id: 'future-helm-lab',
                  kind: 'local-lab',
                  title: 'Future Helm Lab',
                  summary: 'Coming soon',
                  status: 'planned',
                },
              ],
            },
          ],
        },
      ],
    };

    it('1. keeps a step with an executable simulation and a planned local lab executable', () => {
      const summary = computePathProgress(mockMixedPath, emptyPersistedV2(), defaultRegistry);
      const stepMixed = summary.stepStatesById.get('step-mixed');

      expect(stepMixed).toBeDefined();
      expect(stepMixed?.executable).toBe(true);
      expect(stepMixed?.step.labId).toBe('deployment-rollout-simulator');
      expect(stepMixed?.resolved.lab?.id).toBe('deployment-rollout-simulator');
    });

    it('2. keeps planned activities separately marked as planned', () => {
      const summary = computePathProgress(mockMixedPath, emptyPersistedV2(), defaultRegistry);
      const stepMixed = summary.stepStatesById.get('step-mixed');

      expect(stepMixed?.hasPlannedActivities).toBe(true);
      expect(stepMixed?.plannedActivities).toHaveLength(1);
      expect(stepMixed?.plannedActivities[0]?.id).toBe('future-helm-lab');
      expect(stepMixed?.plannedActivities[0]?.status).toBe('planned');
    });

    it('3. contributes correctly to the completion denominator', () => {
      const summary = computePathProgress(mockMixedPath, emptyPersistedV2(), defaultRegistry);

      expect(summary.totalSteps).toBe(3);
      expect(summary.executableSteps).toBe(2);
      expect(summary.plannedSteps).toBe(1);
      expect(summary.totalPlannedActivities).toBe(2);
    });

    it('4. completing the simulation updates step progress according to existing completion semantics', () => {
      const progress: PersistedProgressV2 = {
        ...emptyPersistedV2(),
        labs: {
          'deployment-rollout-simulator': {
            labId: 'deployment-rollout-simulator',
            status: 'self-completed',
            taskProgress: {},
          },
        },
      };

      const summary = computePathProgress(mockMixedPath, progress, defaultRegistry);
      const stepMixed = summary.stepStatesById.get('step-mixed');

      expect(stepMixed?.isCompleted).toBe(true);
      expect(stepMixed?.status).toBe('completed');
      expect(summary.completedSteps).toBe(1);
      // 1 / 2 = 50%
      expect(summary.percentComplete).toBe(50);
    });

    it('5. cannot infer planned activity completion from simulation completion', () => {
      const progress: PersistedProgressV2 = {
        ...emptyPersistedV2(),
        labs: {
          'deployment-rollout-simulator': {
            labId: 'deployment-rollout-simulator',
            status: 'self-completed',
            taskProgress: {},
          },
        },
      };

      const summary = computePathProgress(mockMixedPath, progress, defaultRegistry);
      const stepMixed = summary.stepStatesById.get('step-mixed');

      // The step's planned activity is never marked completed
      expect(stepMixed?.plannedActivities[0]?.status).toBe('planned');

      // Steps containing only planned activities cannot be completed
      const stepPlanned = summary.stepStatesById.get('step-planned-only');
      expect(stepPlanned?.isCompleted).toBe(false);
      expect(stepPlanned?.executable).toBe(false);
    });

    it('6. keeps steps containing only planned activities excluded from executable progress', () => {
      const summary = computePathProgress(mockMixedPath, emptyPersistedV2(), defaultRegistry);
      const stepPlanned = summary.stepStatesById.get('step-planned-only');
      expect(stepPlanned).toBeDefined();
      expect(stepPlanned?.executable).toBe(false);
      expect(stepPlanned?.hasPlannedActivities).toBe(true);
    });

    it('7. selects an available executable mixed-activity step in next recommended step selection', () => {
      // Complete step-exec-only so step-mixed is unlocked and recommended
      const progress: PersistedProgressV2 = {
        ...emptyPersistedV2(),
        labs: {
          'k8s-lab-01-local-env-setup': {
            labId: 'k8s-lab-01-local-env-setup',
            status: 'self-completed',
            taskProgress: {},
          },
        },
      };

      const summary = computePathProgress(mockMixedPath, progress, defaultRegistry);

      expect(summary.nextRecommendedStep).toBeDefined();
      expect(summary.nextRecommendedStep?.stepState.step.id).toBe('step-mixed');
      expect(summary.nextRecommendedStep?.stepState.executable).toBe(true);
      expect(summary.nextRecommendedStep?.rationale.reason).toBe('first-available');
    });
  });
});
