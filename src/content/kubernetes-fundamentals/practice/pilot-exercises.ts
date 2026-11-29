import type { PracticeExercise } from '../../../engines/practice/types';

// Pilot Kubernetes practice exercises proving all MVP Practice Engine types.
// Loaded lazily via src/content/practice-loaders.ts — never imported eagerly.

export const k8sPilotExercises: Record<string, PracticeExercise> = {
  'k8s-practice-choice-pod-restart': {
    id: 'k8s-practice-choice-pod-restart',
    type: 'choice',
    title: 'Container Restarts vs. Pod Replacement',
    instructions:
      'Select every statement that accurately describes how Kubernetes handles a crashing container inside a Deployment-managed Pod.',
    difficulty: 'beginner',
    learningObjective: 'Distinguish kubelet in-place container restarts from controller-level Pod replacement',
    selectionMode: 'multiple',
    allowPartialCredit: true,
    options: [
      {
        id: 'kubelet-restarts',
        label: 'kubelet restarts the container in place on the same node using exponential backoff.',
        correct: true,
        explanation:
          'When a container exits and restartPolicy allows it, kubelet restarts that container inside the existing Pod (entering CrashLoopBackOff if failures repeat).',
      },
      {
        id: 'pod-ip-retained',
        label: 'The Pod keeps its name, UID, and Pod IP across container restarts.',
        correct: true,
        explanation:
          'Restarting a container does not recreate the Pod object or its network namespace, so Pod identity and IP remain unchanged.',
      },
      {
        id: 'scheduler-moves-pod',
        label: 'kube-scheduler immediately reschedules the existing Pod to a healthier node.',
        correct: false,
        explanation:
          'A bound Pod is never moved to another node; replacement on a different node only happens when a controller creates a brand-new Pod after the old one is deleted or evicted.',
      },
      {
        id: 'deployment-edits-image',
        label: 'The Deployment controller automatically rolls back the container image after three restarts.',
        correct: false,
        explanation:
          'Deployments do not auto-rollback on CrashLoopBackOff; rollout pauses or manual/automated CD tooling must initiate a rollback.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Think about which component owns container execution on a node versus which component owns Pod count.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Once a Pod is scheduled to a node, its nodeName field is immutable.',
      },
    ],
    explanation:
      'kubelet handles container restarts inside the same Pod sandbox (preserving Pod IP and UID). Rescheduling onto another node requires creating a new Pod object.',
  },

  'k8s-practice-ordering-deployment-rollout': {
    id: 'k8s-practice-ordering-deployment-rollout',
    type: 'ordering',
    title: 'Trace a Deployment Creation Flow',
    instructions:
      'Arrange the Kubernetes control-plane steps in the order they occur after you run `kubectl apply` on a new Deployment manifest.',
    difficulty: 'beginner',
    learningObjective: 'Trace the asynchronous controller chain from Deployment to running Pod',
    items: [
      { id: 'schedule', label: 'kube-scheduler assigns pending Pods to worker nodes' },
      { id: 'apply-deploy', label: 'API Server validates and stores the Deployment in etcd' },
      { id: 'kubelet-start', label: 'kubelet pulls images and starts containers via the container runtime' },
      { id: 'rs-create', label: 'Deployment controller creates a ReplicaSet matching the Pod template' },
      { id: 'pods-create', label: 'ReplicaSet controller creates Pod objects up to spec.replicas' },
    ],
    acceptedOrders: [['apply-deploy', 'rs-create', 'pods-create', 'schedule', 'kubelet-start']],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Every Kubernetes state change enters through the API Server and etcd first.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'A Deployment does not create Pods directly — an intermediate controller owns the replica count.',
      },
    ],
    explanation:
      'Kubernetes composes small asynchronous controllers: API Server persists the Deployment → Deployment controller creates a ReplicaSet → ReplicaSet controller creates Pods → kube-scheduler binds each Pod to a node → kubelet runs the containers.',
  },

  'k8s-practice-matching-core-objects': {
    id: 'k8s-practice-matching-core-objects',
    type: 'matching',
    title: 'Match Core Kubernetes Objects to Their Responsibilities',
    instructions: 'Match each Kubernetes resource kind to its primary architectural responsibility.',
    difficulty: 'beginner',
    learningObjective: 'Map core Kubernetes workload, networking, and configuration objects to their roles',
    prompts: [
      { id: 'deployment', label: 'Deployment' },
      { id: 'service', label: 'Service' },
      { id: 'configmap', label: 'ConfigMap' },
      { id: 'secret', label: 'Secret' },
    ],
    targets: [
      { id: 't-config', label: 'Stores non-confidential key-value configuration decoupled from images' },
      { id: 't-deploy', label: 'Declaratively manages ReplicaSets, rolling updates, and rollbacks' },
      { id: 't-secret', label: 'Holds sensitive credentials or tokens with dedicated access controls' },
      { id: 't-service', label: 'Provides a stable virtual IP and DNS name in front of ephemeral Pods' },
    ],
    expectedPairs: {
      deployment: 't-deploy',
      service: 't-service',
      configmap: 't-config',
      secret: 't-secret',
    },
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Pod IPs change whenever Pods are replaced — which object gives callers a stable endpoint?',
      },
    ],
    explanation:
      'Deployments manage stateless ReplicaSets and rollouts, Services give ephemeral Pods a stable endpoint, ConfigMaps hold non-sensitive config, and Secrets isolate sensitive credentials.',
  },

  'k8s-practice-fill-blank-manifest-fields': {
    id: 'k8s-practice-fill-blank-manifest-fields',
    type: 'fill-blank',
    title: 'Complete Top-Level Kubernetes Manifest Fields',
    instructions:
      'Fill in the four mandatory top-level Kubernetes object keys (case-sensitive) required in every declarative Pod manifest.',
    difficulty: 'beginner',
    learningObjective: 'Recall the four canonical top-level fields of a Kubernetes YAML manifest',
    language: 'yaml',
    template: `{{apiField}}: v1
{{kindField}}: Pod
{{metaField}}:
  name: web-frontend
{{specField}}:
  containers:
    - name: nginx
      image: nginx:1.27-alpine`,
    blanks: [
      { id: 'apiField', label: 'API group/version key', placeholder: 'e.g. ...', acceptedValues: ['apiVersion'] },
      { id: 'kindField', label: 'Resource type key', placeholder: 'e.g. ...', acceptedValues: ['kind'] },
      { id: 'metaField', label: 'Object identity key', placeholder: 'e.g. ...', acceptedValues: ['metadata'] },
      { id: 'specField', label: 'Desired state key', placeholder: 'e.g. ...', acceptedValues: ['spec'] },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Kubernetes YAML field names use lowerCamelCase (for example, `apiVersion` has a capital V).',
      },
    ],
    explanation:
      'Every declarative Kubernetes manifest declares `apiVersion`, `kind`, `metadata` (name, namespace, labels), and `spec` (the desired state reconciled by controllers).',
  },

  'k8s-practice-yaml-pod-manifest': {
    id: 'k8s-practice-yaml-pod-manifest',
    type: 'yaml-config',
    title: 'Complete a Kubernetes Pod Manifest',
    instructions:
      'Update the starter manifest so the Pod is named `api-server`, carries label `app: api`, runs image `nginx:1.27-alpine` on `containerPort: 8080`, and requests `64Mi` of memory.',
    difficulty: 'beginner',
    learningObjective: 'Author valid Kubernetes Pod YAML with labels, ports, and resource requests',
    starterYaml: `apiVersion: v1
kind: Pod
metadata:
  name: change-me
  labels:
    app: change-me
spec:
  containers:
    - name: api
      image: nginx:1.26
      ports:
        - containerPort: 80
      resources:
        requests:
          memory: "32Mi"
`,
    rules: [
      { id: 'r-api', path: 'apiVersion', operator: 'equals', expected: 'v1', message: 'Set `apiVersion` to `v1`.' },
      { id: 'r-kind', path: 'kind', operator: 'equals', expected: 'Pod', message: 'Keep `kind` set to `Pod`.' },
      {
        id: 'r-name',
        path: 'metadata.name',
        operator: 'equals',
        expected: 'api-server',
        message: 'Set `metadata.name` to `api-server`.',
      },
      {
        id: 'r-label',
        path: 'metadata.labels.app',
        operator: 'equals',
        expected: 'api',
        message: 'Set `metadata.labels.app` to `api`.',
      },
      {
        id: 'r-image',
        path: 'spec.containers[0].image',
        operator: 'equals',
        expected: 'nginx:1.27-alpine',
        message: 'Update the first container image to `nginx:1.27-alpine`.',
      },
      {
        id: 'r-port',
        path: 'spec.containers[0].ports[0].containerPort',
        operator: 'equals',
        expected: 8080,
        message: 'Set `containerPort` to numeric `8080`.',
      },
      {
        id: 'r-mem',
        path: 'spec.containers[0].resources.requests.memory',
        operator: 'equals',
        expected: '64Mi',
        message: 'Set `resources.requests.memory` to `"64Mi"`.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Keep 2-space indentation consistent and make sure `containerPort` is an unquoted integer (`8080`), not a string.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Memory quantities like `"64Mi"` live under `spec.containers[0].resources.requests.memory`.',
      },
    ],
    explanation:
      'Well-formed Pod manifests specify exact image tags, numeric container ports, selector-friendly labels, and explicit resource requests so the scheduler can place the Pod accurately.',
  },

  'k8s-practice-json-patch-replicas': {
    id: 'k8s-practice-json-patch-replicas',
    type: 'json-config',
    title: 'Author a JSON Merge Patch for a Deployment',
    instructions:
      'Edit the JSON patch payload to scale `spec.replicas` to `4` and set `spec.strategy.type` to `"RollingUpdate"` with `maxUnavailable` set to `0`.',
    difficulty: 'intermediate',
    learningObjective: 'Construct a nested JSON merge patch payload for a Kubernetes Deployment',
    starterJson: `{
  "spec": {
    "replicas": 1,
    "strategy": {
      "type": "Recreate",
      "rollingUpdate": {
        "maxUnavailable": 1
      }
    }
  }
}`,
    rules: [
      {
        id: 'r-replicas',
        path: 'spec.replicas',
        operator: 'equals',
        expected: 4,
        message: 'Set `spec.replicas` to numeric `4`.',
      },
      {
        id: 'r-strategy',
        path: 'spec.strategy.type',
        operator: 'equals',
        expected: 'RollingUpdate',
        message: 'Set `spec.strategy.type` to `"RollingUpdate"`.',
      },
      {
        id: 'r-max-unavail',
        path: 'spec.strategy.rollingUpdate.maxUnavailable',
        operator: 'equals',
        expected: 0,
        message: 'Set `spec.strategy.rollingUpdate.maxUnavailable` to `0`.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'JSON requires double-quoted keys and strings, and does not permit trailing commas.',
      },
    ],
    explanation:
      'Setting `RollingUpdate` with `maxUnavailable: 0` instructs the Deployment controller to bring new Ready Pods online before terminating old Pods during a rollout.',
  },

  'k8s-practice-cli-kubectl-apply': {
    id: 'k8s-practice-cli-kubectl-apply',
    type: 'cli-command',
    title: 'Apply a Manifest to a Target Namespace',
    instructions:
      'Write a declarative `kubectl` command that applies `deployment.yaml` into the `staging` namespace.',
    difficulty: 'beginner',
    learningObjective: 'Construct declarative kubectl apply commands with filename and namespace flags',
    placeholder: 'kubectl ...',
    spec: {
      executable: 'kubectl',
      subcommands: ['apply'],
      requiredFlags: [
        {
          names: ['-f', '--filename'],
          acceptedValues: ['deployment.yaml', './deployment.yaml'],
          description: 'manifest file `deployment.yaml` (`-f` or `--filename`)',
        },
        {
          names: ['-n', '--namespace'],
          acceptedValues: ['staging'],
          description: 'target namespace `staging` (`-n` or `--namespace`)',
        },
      ],
      forbiddenFlags: ['--force'],
    },
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Use the declarative `apply` subcommand rather than `create`.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Pass both `-f` (or `--filename`) and `-n` (or `--namespace`); flag order does not matter.',
      },
    ],
    explanation:
      '`kubectl apply -f deployment.yaml -n staging` is idempotent: it creates the Deployment if missing or reconciles changes if it already exists in `staging`.',
  },

  'k8s-practice-debugging-service-selector': {
    id: 'k8s-practice-debugging-service-selector',
    type: 'debugging',
    title: 'Debug a Service with Zero Endpoints',
    instructions:
      'The Deployment below has 3 Ready Pods, yet `kubectl get endpoints web-svc` is empty. Identify the root cause and fix the Service manifest.',
    difficulty: 'intermediate',
    learningObjective: 'Diagnose Service-to-Pod selector and targetPort mismatches in Kubernetes manifests',
    artifact: {
      language: 'yaml',
      caption: 'Deployment Pod template (healthy, 3/3 Ready)',
      code: `metadata:
  labels:
    app: web-frontend
    tier: edge
spec:
  containers:
    - name: nginx
      image: nginx:1.27-alpine
      ports:
        - containerPort: 8080`,
    },
    diagnosisPrompt: 'Why does the Service below route traffic to zero Endpoints?',
    diagnosisOptions: [
      {
        id: 'wrong-selector-and-port',
        label: 'The Service selector (`app: web`) does not match the Pod label (`app: web-frontend`), and `targetPort` points to 80 instead of 8080.',
        correct: true,
        explanation:
          'Services discover Pods strictly by matching every key-value pair in `spec.selector` against Pod labels, and forward traffic to the container port named in `targetPort`.',
      },
      {
        id: 'missing-nodeport',
        label: 'ClusterIP Services cannot create Endpoints; type must be NodePort.',
        correct: false,
        explanation:
          'ClusterIP is the default Service type and populates Endpoints/EndpointSlices whenever its selector matches Ready Pods.',
      },
      {
        id: 'wrong-apiversion',
        label: 'Service manifests require `apiVersion: apps/v1` instead of `v1`.',
        correct: false,
        explanation:
          'Services belong to the core API group (`apiVersion: v1`), unlike Deployments (`apps/v1`).',
      },
    ],
    fix: {
      kind: 'yaml-config',
      starterCode: `apiVersion: v1
kind: Service
metadata:
  name: web-svc
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 80
`,
      rules: [
        { id: 'd-kind', path: 'kind', operator: 'equals', expected: 'Service', message: 'Keep `kind: Service`.' },
        {
          id: 'd-selector',
          path: 'spec.selector.app',
          operator: 'equals',
          expected: 'web-frontend',
          message: 'Match the Pod template label: `spec.selector.app: web-frontend`.',
        },
        {
          id: 'd-port',
          path: 'spec.ports[0].port',
          operator: 'equals',
          expected: 80,
          message: 'Keep the Service port set to `80`.',
        },
        {
          id: 'd-target-port',
          path: 'spec.ports[0].targetPort',
          operator: 'equals',
          expected: 8080,
          message: 'Set `spec.ports[0].targetPort` to `8080` to match `containerPort`.',
        },
      ],
    },
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Compare the Pod `metadata.labels.app` value and `containerPort` against the Service `spec.selector` and `spec.ports[0].targetPort`.',
      },
    ],
    explanation:
      'Kubernetes wires Services to Pods via label selectors, not names. Both the selector (`app: web-frontend`) and `targetPort: 8080` must align with the Pod template.',
  },

  'k8s-practice-scenario-config-vs-secret': {
    id: 'k8s-practice-scenario-config-vs-secret',
    type: 'scenario-decision',
    title: 'Separating Feature Flags from Database Credentials',
    instructions:
      'Choose the most appropriate Kubernetes configuration approach for the scenario constraints below.',
    difficulty: 'intermediate',
    learningObjective: 'Select appropriate Kubernetes primitives for non-sensitive config vs. sensitive credentials',
    scenario:
      'Your team deploys a checkout API across dev, staging, and production clusters using the same container image. It needs a non-sensitive `LOG_LEVEL` flag and a PostgreSQL password.',
    constraints: [
      'Container images must remain immutable and identical across environments.',
      'Database credentials must never be committed in plaintext to application config files or baked into images.',
      'RBAC should allow developers to read non-sensitive config without granting access to production passwords.',
    ],
    options: [
      {
        id: 'bake-into-image',
        label: 'Build separate container images per environment with ENV directives',
        summary: 'Put `LOG_LEVEL` and the database password inside environment-specific Dockerfiles.',
        correct: false,
        reasoning:
          'Violates image immutability across environments and leaks production credentials into image layers and registries.',
      },
      {
        id: 'single-configmap',
        label: 'Store both `LOG_LEVEL` and the database password in one ConfigMap',
        summary: 'Use one ConfigMap per environment to keep manifests simple.',
        correct: false,
        reasoning:
          'ConfigMaps are intended for non-sensitive data; placing passwords inside a ConfigMap prevents scoping RBAC and encryption-at-rest policies specifically to Secrets.',
      },
      {
        id: 'configmap-plus-secret',
        label: 'Use a ConfigMap for `LOG_LEVEL` and a RBAC-scoped Secret for the DB password',
        summary: 'Inject the ConfigMap and Secret separately into the Deployment Pod template per environment.',
        correct: true,
        reasoning:
          'Keeps the container image identical across environments while letting operators restrict RBAC permissions and enable encryption at rest for Secrets independently of ConfigMaps.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Focus on the RBAC constraint: developers need read access to non-sensitive config, not production passwords.',
      },
    ],
    explanation:
      'Separating non-sensitive configuration (ConfigMap) from sensitive credentials (Secret) enables least-privilege RBAC and encryption at rest without rebuilding container images per environment.',
  },
};
