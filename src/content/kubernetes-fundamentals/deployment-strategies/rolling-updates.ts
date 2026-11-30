import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import { rollingUpdateScene } from '../operations-scenes';
import { deploymentRolloutSimulation } from '../operations-simulations';
import { renderRolloutState } from '../operations-simulation-views';
import { bindSimulation } from '../../../engines/lab/bind-simulation';

const controllerAlgorithm: LessonBody = {
  learningObjectives: [
    'Describe how the Deployment controller executes a rolling update',
    'State the invariants it maintains throughout the rollout',
  ],
  sections: [
    {
      heading: 'Two ReplicaSets, one controller',
      blocks: [
        {
          type: 'paragraph',
          text: 'A Deployment never creates Pods itself. When you edit its `spec.template` (e.g. `kubectl set image`), the Deployment controller creates a NEW ReplicaSet with the new template hash. The OLD ReplicaSet still exists and still owns its Pods. The rollout is the controlled transfer of replicas from old to new.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'Controller computes: desired new RS replicas, desired old RS replicas, max allowed Pods (replicas + maxSurge), min allowed Ready Pods (replicas - maxUnavailable).',
            'If adding a new-RS replica would stay within max allowed Pods → scale new RS up by one. Wait for the new Pod to become Ready.',
            'If scaling the old RS down by one would still satisfy min allowed Ready → scale old RS down by one.',
            'Repeat until new RS is at the desired count and old RS is at zero.',
          ],
        },
        {
          type: 'paragraph',
          text: 'The invariants: total Pods ≤ replicas + maxSurge; Ready Pods ≥ replicas - maxUnavailable. The algorithm picks the step at each tick that advances the rollout without breaching either invariant.',
        },
      ],
    },
    {
      heading: 'What happens inside one reconcile tick',
      blocks: [
        {
          type: 'code',
          language: 'bash',
          code: `# Progress of a rolling update, replicas=5, maxSurge=1, maxUnavailable=1
# Start:  old=5 (5 ready), new=0
# t1:     old=5 (5 ready), new=1 (0 ready, pulling image)   # surged
# t2:     old=5 (5 ready), new=1 (1 ready)                  # new ready
# t3:     old=4 (4 ready), new=1 (1 ready)                  # scaled old down
# t4:     old=4 (4 ready), new=2 (1 ready)                  # surged
# ...and so on until old=0, new=5.`,
        },
      ],
    },
  ],
  visualization: rollingUpdateScene,
  knowledgeCheck: [
    {
      id: 'rolling-kc-1',
      type: 'single-choice',
      prompt: 'During a rolling update, a new v2 Pod never becomes Ready (readiness probe fails). What does the Deployment controller do?',
      difficulty: 'intermediate',
      learningObjective: 'State the invariants it maintains throughout the rollout',
      options: [
        { id: 'a', label: 'The rollout stalls — the controller will not scale the old ReplicaSet down until maxUnavailable permits, which it cannot because the new Pod is not Ready', correct: true, explanation: 'Correct. The invariant that Ready Pods ≥ replicas-maxUnavailable blocks further old-side scale-down.' },
        { id: 'b', label: 'The controller automatically rolls back to the previous revision', correct: false, explanation: 'There is no automatic rollback. kubectl rollout undo is explicit.' },
        { id: 'c', label: 'The new Pod is killed and replaced after failureThreshold', correct: false, explanation: 'Readiness failure does not kill the Pod. The rollout stalls indefinitely.' },
      ],
    },
  ],
};

const readinessGatesRollout: LessonBody = {
  learningObjectives: ['Explain why readiness probes are essential for a safe rollout'],
  sections: [
    {
      heading: 'Ready, not just started',
      blocks: [
        {
          type: 'paragraph',
          text: 'The Deployment controller does not check "the new Pod is running." It checks "the new Pod is Ready." Without a readiness probe, a Pod becomes Ready as soon as its containers start — before the application can serve traffic. The rollout then races through, replacing all Pods in a few seconds, and the Service briefly points at Pods that have TCP ports listening but nothing serving yet.',
        },
        {
          type: 'list',
          items: [
            'Readiness probe + a real /readyz endpoint → the controller waits for actual readiness.',
            'minReadySeconds: 30 → the Pod must be Ready for at least 30s before counting; useful when readiness flaps on cold start.',
            'progressDeadlineSeconds (default 600) → if the rollout does not progress within this many seconds, the Deployment\'s Progressing condition goes False. Some CI systems watch this to fail the deploy.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'The Deployment does NOT automatically roll back when progressDeadlineSeconds expires — it just marks the condition False and stops trying. Automated rollback is tooling your CI adds; Kubernetes itself does not do it.',
        },
      ],
    },
  ],
};

const rolloutLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '25 minutes',
  description:
    'Run a Deployment rollout step by step for Rolling, Blue-Green, and Canary strategies, including the "new version fails readiness" scenario that stalls each one differently.',
  learningObjectives: [
    'See the surge/scale-down alternation of a rolling update',
    'See the hard cutover of blue-green',
    'See the gradual promotion and bounded blast-radius of canary',
    'Experience what a failed readiness does to each strategy',
  ],
  prerequisites: [
    { type: 'knowledge', label: 'Deployment rolling updates', description: 'Read the controller-algorithm lesson first.' },
  ],
  content: {
    simulationId: 'deployment-rollout-simulator',
    instructions: [
      { id: 'step-1', label: 'Baseline rolling update', description: 'Replicas=5, maxSurge=1, maxUnavailable=1, v2 succeeds. Step through and count surges and scale-downs.' },
      { id: 'step-2', label: 'Make readiness fail', description: 'Enable "Simulate v2 failing readiness" — the rollout stalls at the first surged Pod.' },
      { id: 'step-3', label: 'Switch to Blue-Green', description: 'Same failing readiness — the full green stack is created, but the cutover refuses because Ready is never achieved.' },
      { id: 'step-4', label: 'Switch to Canary', description: 'Same failing readiness — only the canary slice is deployed, and the promotion step aborts it, leaving v1 serving 100%.' },
      { id: 'step-5', label: 'Compare wall-time and blast-radius', description: 'Re-run with v2 succeeding across all three strategies; the controller log shows the shape of each rollout.' },
    ],
    parameters: [],
    validationRules: [
      {
        id: 'never-below-min-ready',
        label: 'During a successful rolling update, Ready replicas never drop below (total - maxUnavailable)',
        check: (state) => {
          const s = state as { oldRs: { ready: number }; newRs: { ready: number }; totalReplicas: number; maxUnavailable: number; phase: string; strategy: string };
          if (s.strategy !== 'rolling') return true;
          if (s.phase !== 'rolling-out') return true;
          return s.oldRs.ready + s.newRs.ready >= s.totalReplicas - s.maxUnavailable;
        },
      },
    ],
  },
};

const chartYaml = `apiVersion: v2
name: atlas-demo
description: Atlas Demo Chart for namespace: atlas-lab-14
type: application
version: 0.1.0
appVersion: "1.0.0"
`;

const valuesYaml = `# Default values for atlas-demo.
# namespace: atlas-lab-14
replicaCount: 2

service:
  type: ClusterIP
  port: 80

message: "Welcome to Atlas Demo Revision 1"
`;

const configMapTemplate = `# namespace: atlas-lab-14
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-config
  namespace: {{ .Release.Namespace | default "atlas-lab-14" }}
  labels:
    app.kubernetes.io/name: {{ .Chart.Name }}
    app.kubernetes.io/instance: {{ .Release.Name }}
data:
  MESSAGE: {{ .Values.message | quote }}
`;

const deploymentTemplate = `# namespace: atlas-lab-14
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}
  namespace: {{ .Release.Namespace | default "atlas-lab-14" }}
  labels:
    app.kubernetes.io/name: {{ .Chart.Name }}
    app.kubernetes.io/instance: {{ .Release.Name }}
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      app.kubernetes.io/name: {{ .Chart.Name }}
      app.kubernetes.io/instance: {{ .Release.Name }}
  template:
    metadata:
      labels:
        app.kubernetes.io/name: {{ .Chart.Name }}
        app.kubernetes.io/instance: {{ .Release.Name }}
    spec:
      containers:
        - name: {{ .Chart.Name }}
          image: hashicorp/http-echo:0.2.3
          imagePullPolicy: IfNotPresent
          args:
            - "-listen=:80"
            - "-text=$(APP_MESSAGE)"
          env:
            - name: APP_MESSAGE
              valueFrom:
                configMapKeyRef:
                  name: {{ .Release.Name }}-config
                  key: MESSAGE
          ports:
            - name: http
              containerPort: 80
              protocol: TCP
`;

const serviceTemplate = `# namespace: atlas-lab-14
apiVersion: v1
kind: Service
metadata:
  name: {{ .Release.Name }}
  namespace: {{ .Release.Namespace | default "atlas-lab-14" }}
  labels:
    app.kubernetes.io/name: {{ .Chart.Name }}
    app.kubernetes.io/instance: {{ .Release.Name }}
spec:
  type: {{ .Values.service.type }}
  ports:
    - port: {{ .Values.service.port }}
      targetPort: http
      protocol: TCP
      name: http
  selector:
    app.kubernetes.io/name: {{ .Chart.Name }}
    app.kubernetes.io/instance: {{ .Release.Name }}
`;

const valuesOverrideYaml = `# Override values for atlas-demo upgrade.
# namespace: atlas-lab-14
replicaCount: 4
message: "Updated Atlas Demo Revision 2"
`;

const helmWorkflowsLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '35 minutes',
  description:
    'Author and inspect a local Helm chart (atlas-demo) in namespace atlas-lab-14, execute client-side template rendering with helm template, install and upgrade the release using declarative workflows, inspect revision history, and execute a release rollback to restore previous replicas and configuration.',
  learningObjectives: [
    'Inspect and lint local Helm chart structures including Chart.yaml, values.yaml, and Go template manifests.',
    'Render Helm templates client-side with helm template to inspect declarative Kubernetes manifests before cluster deployment.',
    'Deploy releases idempotently with helm upgrade --install and inspect tracked release metadata.',
    'Execute configuration upgrades with values overrides, inspect revision history, and perform release rollbacks with helm rollback.',
  ],
  prerequisites: [
    {
      type: 'concept',
      label: 'Rolling Updates',
      id: 'rolling-updates',
      description: 'Understanding Deployment rollouts, ReplicaSets, and rollout invariants.',
    },
    {
      type: 'tool',
      label: 'Helm CLI v3',
      id: 'helm',
      description: 'Installed Helm package manager binary (v3.14+).',
      installUrl: 'https://helm.sh/docs/intro/install/',
    },
    {
      type: 'knowledge',
      label: 'Lab 4: Declarative Manifests',
      id: 'k8s-lab-04-yaml-manifests',
      description: 'Declarative Kubernetes resource definitions in YAML.',
    },
  ],
  content: {
    environment: [
      {
        tool: 'kubectl',
        version: '1.29+',
        installUrl: 'https://kubernetes.io/docs/tasks/tools/',
        verifyCommand: 'kubectl config current-context',
      },
      {
        tool: 'helm',
        version: '3.14+',
        installUrl: 'https://helm.sh/docs/intro/install/',
        verifyCommand: 'helm version --short',
      },
      {
        tool: 'kind (atlas-lab cluster)',
        version: '0.22+',
        installUrl: 'https://kind.sigs.k8s.io/docs/user/quick-start/',
        verifyCommand: 'kubectl cluster-info',
      },
    ],
    starterFiles: [
      {
        filename: 'atlas-demo/Chart.yaml',
        language: 'yaml',
        description: 'Chart metadata definition for atlas-demo in namespace atlas-lab-14.',
        content: chartYaml,
      },
      {
        filename: 'atlas-demo/values.yaml',
        language: 'yaml',
        description: 'Default release values for atlas-demo targeting namespace atlas-lab-14.',
        content: valuesYaml,
      },
      {
        filename: 'atlas-demo/templates/configmap.yaml',
        language: 'yaml',
        description: 'ConfigMap template rendering the application message in namespace atlas-lab-14.',
        content: configMapTemplate,
      },
      {
        filename: 'atlas-demo/templates/deployment.yaml',
        language: 'yaml',
        description: 'Deployment template running hashicorp/http-echo:0.2.3 in namespace atlas-lab-14.',
        content: deploymentTemplate,
      },
      {
        filename: 'atlas-demo/templates/service.yaml',
        language: 'yaml',
        description: 'ClusterIP Service template routing traffic to http-echo pods in namespace atlas-lab-14.',
        content: serviceTemplate,
      },
      {
        filename: 'values-override.yaml',
        language: 'yaml',
        description: 'Values override file for release upgrade (replicaCount 4, revision 2 message) in namespace atlas-lab-14.',
        content: valuesOverrideYaml,
      },
    ],
    tasks: [
      {
        id: 'task-1-cluster-context-and-namespace',
        title: 'Task 1: Verify Context, Helm CLI, and Create Namespace',
        instructions:
          'Verify that your active kubectl context points to the local kind-atlas-lab cluster. Check that Helm v3 is installed and report its version. Then create the isolated namespace atlas-lab-14 dedicated to this lab exercise.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl config current-context',
              powershell: 'kubectl config current-context',
            },
            description: 'Confirm that kubectl targets the kind-atlas-lab local cluster.',
            expectedOutput: 'kind-atlas-lab',
          },
          {
            command: 'helm version --short',
            platform: 'any',
            platformVariants: {
              bash: 'helm version --short',
              powershell: 'helm version --short',
            },
            description: 'Check the installed Helm CLI version.',
            expectedOutput: 'v3.14.0+g3b69748',
          },
          {
            command: 'kubectl create namespace atlas-lab-14',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl create namespace atlas-lab-14',
              powershell: 'kubectl create namespace atlas-lab-14',
            },
            description: 'Create isolated namespace atlas-lab-14 for Lab 14 Helm releases.',
            expectedOutput: 'namespace/atlas-lab-14 created',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get namespace atlas-lab-14',
            platform: 'any',
            description: 'Verify namespace atlas-lab-14 is active.',
            expectedOutput: 'NAME           STATUS   AGE\natlas-lab-14   Active   5s',
          },
        ],
        hints: [
          'Helm automatically uses the cluster and user credentials from your active kubectl context (~/.kube/config).',
          'Deploying Helm releases into dedicated namespaces prevents naming conflicts and simplifies resource lifecycle management.',
        ],
        validationChecklist: [
          'The active kubectl context is confirmed as kind-atlas-lab.',
          'Helm v3 CLI is confirmed installed and available on your system PATH.',
          'Namespace atlas-lab-14 is created in the cluster with Active status.',
          'Cluster connectivity and RBAC permissions allow Helm release management.',
        ],
      },
      {
        id: 'task-2-chart-inspection-and-template-render',
        title: 'Task 2: Chart Inspection & Client-Side Template Rendering',
        instructions:
          'Inspect the local standalone Helm chart structure in atlas-demo. Examine Chart.yaml, default parameter values in values.yaml, and manifest templates in the templates directory. Run helm lint to validate chart syntax, then execute client-side rendering with helm template to inspect the generated ConfigMap, Deployment, and Service manifests for namespace atlas-lab-14 without deploying to the cluster.',
        commands: [
          {
            command: 'helm lint ./atlas-demo',
            platform: 'any',
            platformVariants: {
              bash: 'helm lint ./atlas-demo',
              powershell: 'helm lint ./atlas-demo',
            },
            description: 'Lint the chart to verify YAML syntax and Go template formatting.',
            expectedOutput: '==> Linting ./atlas-demo\n1 chart(s) linted, 0 chart(s) failed',
          },
          {
            command: 'helm template atlas-demo ./atlas-demo --namespace atlas-lab-14',
            platform: 'any',
            platformVariants: {
              bash: 'helm template atlas-demo ./atlas-demo --namespace atlas-lab-14',
              powershell: 'helm template atlas-demo ./atlas-demo --namespace atlas-lab-14',
            },
            description: 'Render chart templates client-side for namespace atlas-lab-14 to inspect generated YAML.',
            expectedOutput:
              '# Source: atlas-demo/templates/configmap.yaml\napiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: atlas-demo-config\n  namespace: atlas-lab-14\n...\n# Source: atlas-demo/templates/service.yaml\napiVersion: v1\nkind: Service\nmetadata:\n  name: atlas-demo\n  namespace: atlas-lab-14\n...\n# Source: atlas-demo/templates/deployment.yaml\napiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: atlas-demo\n  namespace: atlas-lab-14\n...',
          },
        ],
        verificationCommands: [
          {
            command: 'helm template atlas-demo ./atlas-demo --namespace atlas-lab-14 --show-only templates/deployment.yaml',
            platform: 'any',
            description: 'Inspect only the rendered Deployment manifest to verify replica count and image tag.',
            expectedOutput: 'replicas: 2\n...\nimage: "hashicorp/http-echo:0.2.3"',
          },
        ],
        hints: [
          'helm template performs purely client-side evaluation without contacting the Kubernetes API server or consuming cluster resources.',
          'The --show-only flag allows you to isolate and inspect individual template outputs during development.',
        ],
        validationChecklist: [
          'Chart structure includes Chart.yaml, values.yaml, and templates directory.',
          'helm lint reports 0 chart failures and valid syntax.',
          'helm template renders valid ConfigMap, Deployment, and Service manifests scoped to namespace atlas-lab-14.',
          'Rendered Deployment reflects default replicaCount 2 and pinned image hashicorp/http-echo:0.2.3.',
        ],
      },
      {
        id: 'task-3-declarative-installation',
        title: 'Task 3: Declarative Installation with helm upgrade --install',
        instructions:
          'Install the release into the cluster using the idempotent command helm upgrade --install atlas-demo ./atlas-demo --namespace atlas-lab-14 --wait --timeout 2m. This installs the release if it does not exist or upgrades it if already present, waiting until all resources reach Ready state. Inspect release status with helm list -n atlas-lab-14 and verify all created Kubernetes workloads, services, and pods in namespace atlas-lab-14.',
        commands: [
          {
            command: 'helm upgrade --install atlas-demo ./atlas-demo --namespace atlas-lab-14 --wait --timeout 2m',
            platform: 'any',
            platformVariants: {
              bash: 'helm upgrade --install atlas-demo ./atlas-demo --namespace atlas-lab-14 --wait --timeout 2m',
              powershell: 'helm upgrade --install atlas-demo ./atlas-demo --namespace atlas-lab-14 --wait --timeout 2m',
            },
            description: 'Idempotently install or upgrade release atlas-demo in namespace atlas-lab-14 and wait for convergence.',
            expectedOutput:
              'Release "atlas-demo" does not exist. Installing it now.\nNAME: atlas-demo\nLAST DEPLOYED: ...\nNAMESPACE: atlas-lab-14\nSTATUS: deployed\nREVISION: 1\nTEST SUITE: None',
          },
          {
            command: 'helm list -n atlas-lab-14',
            platform: 'any',
            platformVariants: {
              bash: 'helm list -n atlas-lab-14',
              powershell: 'helm list -n atlas-lab-14',
            },
            description: 'List Helm releases in namespace atlas-lab-14 to verify revision and status.',
            expectedOutput:
              'NAME       \tNAMESPACE   \tREVISION\tUPDATED \tSTATUS  \tCHART           \tAPP VERSION\natlas-demo\tatlas-lab-14\t1       \t...\tdeployed\tatlas-demo-0.1.0\t1.0.0',
          },
          {
            command: 'kubectl get all -n atlas-lab-14',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get all -n atlas-lab-14',
              powershell: 'kubectl get all -n atlas-lab-14',
            },
            description: 'Verify all Pods, Services, Deployments, and ReplicaSets created by Helm in namespace atlas-lab-14.',
            expectedOutput:
              'NAME                              READY   STATUS    RESTARTS   AGE\npod/atlas-demo-...                1/1     Running   0          20s\npod/atlas-demo-...                1/1     Running   0          20s\n\nNAME                 TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)   AGE\nservice/atlas-demo   ClusterIP   10.96....    <none>        80/TCP    20s\n\nNAME                         READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/atlas-demo   2/2     2            2           20s',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl rollout status deployment/atlas-demo -n atlas-lab-14 --timeout=120s',
            platform: 'any',
            description: 'Wait for deployment rollout to report successful completion.',
            expectedOutput: 'deployment "atlas-demo" successfully rolled out',
          },
        ],
        hints: [
          'Using helm upgrade --install is the standard pattern in GitOps and CI/CD pipelines because it eliminates branching logic between initial deploy and subsequent updates.',
          'Helm maintains release state in Kubernetes Secret objects named sh.helm.release.v1.<release-name>.v<revision> inside the release namespace.',
        ],
        validationChecklist: [
          'Release atlas-demo is deployed in namespace atlas-lab-14 with REVISION 1 and STATUS deployed.',
          'helm list reports chart atlas-demo-0.1.0 and appVersion 1.0.0 in namespace atlas-lab-14.',
          'Deployment atlas-demo successfully rolls out 2/2 ready Pods.',
          'ClusterIP Service atlas-demo is created with port 80 and active endpoints.',
        ],
      },
      {
        id: 'task-4-upgrade-and-rollback',
        title: 'Task 4: Release Upgrade, Revision History, and Coordinated Rollback',
        instructions:
          'Upgrade the release using values-override.yaml (helm upgrade atlas-demo ./atlas-demo -f values-override.yaml -n atlas-lab-14 --wait --timeout 2m) to scale replicas from 2 to 4 and update the ConfigMap message to "Updated Atlas Demo Revision 2". The --wait flag ensures Helm blocks until the Deployment rollout converges before reporting success. Inspect the release revision history with helm history atlas-demo -n atlas-lab-14 to observe Revision 1 and Revision 2. Then execute a release rollback to Revision 1 (helm rollback atlas-demo 1 -n atlas-lab-14 --wait --timeout 2m), verify that a new sequential Revision 3 is created reflecting Revision 1 configuration, and confirm that Deployment replicas scale back down from 4 to 2.',
        commands: [
          {
            command: 'helm upgrade atlas-demo ./atlas-demo -f values-override.yaml -n atlas-lab-14 --wait --timeout 2m',
            platform: 'any',
            platformVariants: {
              bash: 'helm upgrade atlas-demo ./atlas-demo -f values-override.yaml -n atlas-lab-14 --wait --timeout 2m',
              powershell: 'helm upgrade atlas-demo ./atlas-demo -f values-override.yaml -n atlas-lab-14 --wait --timeout 2m',
            },
            description:
              'Upgrade release atlas-demo with values-override.yaml and wait for workloads to converge (scaling replicas to 4).',
            expectedOutput:
              'Release "atlas-demo" has been upgraded. Happy Helming!\nNAME: atlas-demo\nLAST DEPLOYED: ...\nNAMESPACE: atlas-lab-14\nSTATUS: deployed\nREVISION: 2\nTEST SUITE: None',
          },
          {
            command: 'helm history atlas-demo -n atlas-lab-14',
            platform: 'any',
            platformVariants: {
              bash: 'helm history atlas-demo -n atlas-lab-14',
              powershell: 'helm history atlas-demo -n atlas-lab-14',
            },
            description: 'Inspect revision history of release atlas-demo in namespace atlas-lab-14.',
            expectedOutput:
              'REVISION\tUPDATED                 \tSTATUS    \tCHART           \tAPP VERSION\tDESCRIPTION     \n1       \t...\tcompleted \tatlas-demo-0.1.0\t1.0.0      \tInstall complete\n2       \t...\tdeployed  \tatlas-demo-0.1.0\t1.0.0      \tUpgrade complete',
          },
          {
            command: 'kubectl get deployment atlas-demo -n atlas-lab-14',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get deployment atlas-demo -n atlas-lab-14',
              powershell: 'kubectl get deployment atlas-demo -n atlas-lab-14',
            },
            description: 'Confirm deployment scaled up to 4 replicas after the upgrade.',
            expectedOutput: 'NAME         READY   UP-TO-DATE   AVAILABLE   AGE\natlas-demo   4/4     4            4           2m',
          },
          {
            command: 'helm rollback atlas-demo 1 -n atlas-lab-14 --wait --timeout 2m',
            platform: 'any',
            platformVariants: {
              bash: 'helm rollback atlas-demo 1 -n atlas-lab-14 --wait --timeout 2m',
              powershell: 'helm rollback atlas-demo 1 -n atlas-lab-14 --wait --timeout 2m',
            },
            description: 'Roll back release atlas-demo to Revision 1 and wait for workloads to converge.',
            expectedOutput: 'Rollback to 1 was a success! Happy Helming!',
          },
          {
            command: 'helm history atlas-demo -n atlas-lab-14',
            platform: 'any',
            platformVariants: {
              bash: 'helm history atlas-demo -n atlas-lab-14',
              powershell: 'helm history atlas-demo -n atlas-lab-14',
            },
            description: 'Verify that Revision 3 is recorded with description Rollback to 1.',
            expectedOutput:
              'REVISION\tUPDATED                 \tSTATUS    \tCHART           \tAPP VERSION\tDESCRIPTION     \n1       \t...\tsuperseded\tatlas-demo-0.1.0\t1.0.0      \tInstall complete\n2       \t...\tsuperseded\tatlas-demo-0.1.0\t1.0.0      \tUpgrade complete\n3       \t...\tdeployed  \tatlas-demo-0.1.0\t1.0.0      \tRollback to 1   ',
          },
          {
            command: 'kubectl get deployment atlas-demo -n atlas-lab-14',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get deployment atlas-demo -n atlas-lab-14',
              powershell: 'kubectl get deployment atlas-demo -n atlas-lab-14',
            },
            description: 'Verify deployment replicas restored to 2 following the rollback.',
            expectedOutput: 'NAME         READY   UP-TO-DATE   AVAILABLE   AGE\natlas-demo   2/2     2            2           3m',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl rollout status deployment/atlas-demo -n atlas-lab-14 --timeout=120s',
            platform: 'any',
            description: 'Verify deployment rollout has converged successfully following rollback.',
            expectedOutput: 'deployment "atlas-demo" successfully rolled out',
          },
          {
            command: 'kubectl get configmap atlas-demo-config -n atlas-lab-14 -o jsonpath="{.data.MESSAGE}"',
            platform: 'any',
            description: 'Verify that ConfigMap MESSAGE reverted to Revision 1 value.',
            expectedOutput: 'Welcome to Atlas Demo Revision 1',
          },
        ],
        hints: [
          'Helm rollback creates a new sequential revision (Revision 3) whose release specification matches target Revision 1. Revision history is append-only and never overwritten.',
          'Helm coordinated rollbacks reconcile all chart resources (Deployments, ConfigMaps, Services) together. Note that helm rollback is an append-only revision transition; it differs from the optional --atomic flag on helm upgrade/install, which automatically triggers a rollback if a deployment fails to converge within the timeout.',
          'Passing --wait --timeout 2m ensures Helm blocks until all Pods reach Ready status before exiting, preventing race conditions during verification.',
        ],
        validationChecklist: [
          'Release atlas-demo is upgraded to REVISION 2 with replicas scaled to 4.',
          'helm history records Revision 1 (Install complete) and Revision 2 (Upgrade complete).',
          'helm rollback successfully reverts release to Revision 1 configuration.',
          'Revision 3 is recorded in helm history with status deployed and description Rollback to 1.',
          'Deployment replicas scale back down from 4 to 2 and ConfigMap reverts to Revision 1 content.',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-14-ts-release-not-found',
        symptom: 'Error: UPGRADE FAILED: "atlas-demo" has no deployed releases',
        likelyCause:
          'helm upgrade was run without the --install flag on a release that has not been installed yet in namespace atlas-lab-14.',
        diagnosticCommand: 'helm list -n atlas-lab-14 -a',
        diagnosticSteps: [
          'List all releases in namespace atlas-lab-14: helm list -n atlas-lab-14 -a.',
          'Check if the release was accidentally deployed into a different namespace such as default.',
        ],
        resolution:
          'Use helm upgrade --install atlas-demo ./atlas-demo --namespace atlas-lab-14 to ensure initial installation occurs if the release does not yet exist.',
      },
      {
        id: 'lab-14-ts-template-syntax-error',
        symptom: 'Error: YAML parse error on atlas-demo/templates/deployment.yaml: error converting YAML to JSON',
        likelyCause:
          'A Go template syntax error, unquoted variable containing special characters, or indentation mismatch in templates/ manifests.',
        diagnosticCommand: 'helm template atlas-demo ./atlas-demo --debug',
        diagnosticSteps: [
          'Run helm template with --debug flag to view line numbers and rendered YAML preceding the syntax error.',
          'Inspect values.yaml and templates/ for inconsistent spacing or unquoted template variables.',
        ],
        resolution:
          'Fix YAML indentation (standard 2 spaces) and ensure values with colons or special characters are quoted using {{ .Values.message | quote }}.',
      },
      {
        id: 'lab-14-ts-namespace-missing',
        symptom: 'Error: INSTALLATION FAILED: namespaces "atlas-lab-14" not found',
        likelyCause:
          'The target namespace atlas-lab-14 was not created prior to running helm install / upgrade, and --create-namespace was omitted.',
        diagnosticCommand: 'kubectl get namespace atlas-lab-14',
        diagnosticSteps: [
          'Check whether namespace atlas-lab-14 exists: kubectl get namespace atlas-lab-14.',
        ],
        resolution:
          'Create namespace explicitly with kubectl create namespace atlas-lab-14 or add the --create-namespace flag to your Helm command.',
      },
    ],
    cleanupInstructions:
      'Uninstall Helm release atlas-demo and delete namespace atlas-lab-14 to clean up all workloads, services, configmaps, and release secrets.',
    cleanupWarning:
      'Deleting namespace atlas-lab-14 permanently removes all Lab 14 resources and release state.',
    cleanupSteps: [
      {
        description: 'Uninstall Helm release atlas-demo from namespace atlas-lab-14',
        command: 'helm uninstall atlas-demo -n atlas-lab-14',
        platform: 'any',
        effect: 'Removes the deployment, service, configmap, and release tracking secrets for atlas-demo',
        destructive: true,
      },
      {
        description: 'Delete namespace atlas-lab-14 and all contained resources',
        command: 'kubectl delete namespace atlas-lab-14',
        platform: 'any',
        effect: 'Deletes namespace atlas-lab-14 and permanently removes all remaining objects',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'the-controller-algorithm': controllerAlgorithm,
    'readiness-gates-the-rollout': readinessGatesRollout,
  },
  labs: {
    'deployment-rollout-simulator': rolloutLab,
    'k8s-lab-14-helm-workflows': helmWorkflowsLab,
  },
  simulations: {
    'deployment-rollout-simulator': bindSimulation(deploymentRolloutSimulation, renderRolloutState),
  },
};

