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

const loadNetworkingExercises = () =>
  import('./networking-fundamentals/practice/networking-exercises');

const networkingPracticeLoaders: Record<string, PracticeExerciseLoader> = {
  'net-practice-matching-osi-layers': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-matching-osi-layers'],
    ),
  'net-practice-fill-blank-cidr-subnet': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-fill-blank-cidr-subnet'],
    ),
  'net-practice-ordering-packet-journey': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-ordering-packet-journey'],
    ),
  'net-practice-choice-tcp-vs-udp': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-choice-tcp-vs-udp'],
    ),
  'net-practice-cli-dns-lookup': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-cli-dns-lookup'],
    ),
  'net-practice-cli-curl-tls-headers': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-cli-curl-tls-headers'],
    ),
  'net-practice-json-firewall-rules': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-json-firewall-rules'],
    ),
  'net-practice-debugging-broken-route': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-debugging-broken-route'],
    ),
  'net-practice-yaml-k8s-service-selector': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-yaml-k8s-service-selector'],
    ),
  'net-practice-scenario-cloud-egress': () =>
    loadNetworkingExercises().then(
      (m) => m.networkingPracticeExercises['net-practice-scenario-cloud-egress'],
    ),
};

const loadCloudExercises = () =>
  import('./cloud-fundamentals/practice/cloud-exercises');

const cloudPracticeLoaders: Record<string, PracticeExerciseLoader> = {
  'cloud-practice-matching-service-models': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-matching-service-models'],
    ),
  'cloud-practice-scenario-deployment-model': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-scenario-deployment-model'],
    ),
  'cloud-practice-choice-edge-vs-az': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-choice-edge-vs-az'],
    ),
  'cloud-practice-debugging-serverless-timeout': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-debugging-serverless-timeout'],
    ),
  'cloud-practice-fill-blank-block-iops': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-fill-blank-block-iops'],
    ),
  'cloud-practice-json-alb-routing-rules': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-json-alb-routing-rules'],
    ),
  'cloud-practice-scenario-l4-load-balancing': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-scenario-l4-load-balancing'],
    ),
  'cloud-practice-json-iam-least-privilege': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-json-iam-least-privilege'],
    ),
  'cloud-practice-json-storage-lifecycle-policy': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-json-storage-lifecycle-policy'],
    ),
  'cloud-practice-ordering-dr-failover': () =>
    loadCloudExercises().then(
      (m) => m.cloudPracticeExercises['cloud-practice-ordering-dr-failover'],
    ),
};

export const practiceLoaders: Record<string, PracticeExerciseLoader> = mergePracticeLoaders(
  kubernetesPracticeLoaders,
  networkingPracticeLoaders,
  cloudPracticeLoaders,
);

export const practiceRegistry = createPracticeRegistry(practiceLoaders);
