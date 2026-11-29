import {
  createPracticeRegistry,
  mergePracticeLoaders,
  type PracticeExerciseLoader,
} from '../engines/practice/registry';

// Domain-neutral lazy practice exercise loader registry (ADR-010 Slice B).
// Each entry dynamically imports its owning domain's practice chunk on demand
// so practice definitions never enter the eager app bundle or unrelated pages.

const loadKubernetesPilot = () => import('./kubernetes-fundamentals/practice/pilot-exercises');

const kubernetesPracticeLoaders: Record<string, PracticeExerciseLoader> = {
  'k8s-practice-choice-pod-restart': () =>
    loadKubernetesPilot().then((m) => m.k8sPilotExercises['k8s-practice-choice-pod-restart']),
  'k8s-practice-ordering-deployment-rollout': () =>
    loadKubernetesPilot().then((m) => m.k8sPilotExercises['k8s-practice-ordering-deployment-rollout']),
  'k8s-practice-matching-core-objects': () =>
    loadKubernetesPilot().then((m) => m.k8sPilotExercises['k8s-practice-matching-core-objects']),
  'k8s-practice-fill-blank-manifest-fields': () =>
    loadKubernetesPilot().then((m) => m.k8sPilotExercises['k8s-practice-fill-blank-manifest-fields']),
  'k8s-practice-yaml-pod-manifest': () =>
    loadKubernetesPilot().then((m) => m.k8sPilotExercises['k8s-practice-yaml-pod-manifest']),
  'k8s-practice-json-patch-replicas': () =>
    loadKubernetesPilot().then((m) => m.k8sPilotExercises['k8s-practice-json-patch-replicas']),
  'k8s-practice-cli-kubectl-apply': () =>
    loadKubernetesPilot().then((m) => m.k8sPilotExercises['k8s-practice-cli-kubectl-apply']),
  'k8s-practice-debugging-service-selector': () =>
    loadKubernetesPilot().then((m) => m.k8sPilotExercises['k8s-practice-debugging-service-selector']),
  'k8s-practice-scenario-config-vs-secret': () =>
    loadKubernetesPilot().then((m) => m.k8sPilotExercises['k8s-practice-scenario-config-vs-secret']),
};

export const practiceLoaders: Record<string, PracticeExerciseLoader> = mergePracticeLoaders(
  kubernetesPracticeLoaders,
);

export const practiceRegistry = createPracticeRegistry(practiceLoaders);
