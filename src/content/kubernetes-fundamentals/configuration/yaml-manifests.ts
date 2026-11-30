import type { ConceptContentModule, LabBody, LessonBody } from '../../types';

const readingAManifest: LessonBody = {
  learningObjectives: ['Read a basic manifest for a Pod, Deployment, and Service'],
  sections: [
    {
      heading: 'The three manifests you will meet first',
      blocks: [
        {
          type: 'code',
          language: 'yaml',
          caption: 'A single Pod',
          code: `apiVersion: v1
kind: Pod
metadata:
  name: hello
  labels: { app: hello }
spec:
  containers:
    - name: nginx
      image: nginx:1.26
      ports: [{ containerPort: 80 }]`,
        },
        {
          type: 'code',
          language: 'yaml',
          caption: 'A Deployment of the same image — the normal way to run a workload',
          code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: hello
spec:
  replicas: 3
  selector:
    matchLabels: { app: hello }
  template:
    metadata:
      labels: { app: hello }
    spec:
      containers:
        - name: nginx
          image: nginx:1.26`,
        },
        {
          type: 'code',
          language: 'yaml',
          caption: 'A Service in front of it',
          code: `apiVersion: v1
kind: Service
metadata:
  name: hello
spec:
  selector:
    app: hello
  ports:
    - port: 80
      targetPort: 80`,
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Notice the labels pattern: the Pod template labels (template.metadata.labels) must be selected by the Deployment\'s selector AND by the Service\'s selector. This is how three separate objects are "wired together" — by matching labels, not by direct references.',
        },
      ],
    },
  ],
  activityRefs: [
    {
      kind: 'practice',
      id: 'k8s-practice-fill-blank-manifest-fields',
      title: 'Complete Top-Level Kubernetes Manifest Fields',
      placement: 'end-of-lesson',
    },
    {
      kind: 'practice',
      id: 'k8s-practice-yaml-pod-manifest',
      title: 'Complete a Kubernetes Pod Manifest',
      placement: 'end-of-lesson',
    },
    {
      kind: 'practice',
      id: 'k8s-practice-debugging-service-selector',
      title: 'Debug a Service with Zero Endpoints',
      placement: 'end-of-lesson',
    },
  ],
};

const applyVsCreate: LessonBody = {
  learningObjectives: ['Explain what kubectl apply actually does, and how it differs from create'],
  sections: [
    {
      heading: 'apply is declarative',
      blocks: [
        {
          type: 'paragraph',
          text: 'kubectl apply -f file.yaml does one of three things depending on current cluster state: create the object if it does not exist, patch it to match the file if it does, or do nothing if it already matches. It is idempotent — re-running the same apply is safe. It is the normal command for GitOps-style workflows.',
        },
        {
          type: 'paragraph',
          text: 'kubectl create -f file.yaml is imperative — it creates the object, failing if one with the same name already exists. It does not know how to patch; it does not record its intent. Create is useful in scripts that explicitly want "fail if already there" semantics.',
        },
      ],
    },
    {
      heading: 'Server-Side Apply',
      blocks: [
        {
          type: 'paragraph',
          text: 'The older "client-side apply" computed the patch locally in kubectl and sent it to the API Server. Server-Side Apply (the default now) sends the full manifest and lets the API Server compute the diff, tracking which fields each "field manager" (a user, a controller) is responsible for. This means two managers can safely update different fields of the same object without stepping on each other.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'The main user-visible effect: "kubectl apply" no longer leaves a last-applied-configuration annotation on objects by default, and ownership of fields is tracked explicitly. Scripts that read that annotation needed updating when the default switched to Server-Side Apply.',
        },
      ],
    },
  ],
  activityRefs: [
    {
      kind: 'practice',
      id: 'k8s-practice-cli-kubectl-apply',
      title: 'Apply a Manifest to a Target Namespace',
      placement: 'end-of-lesson',
    },
  ],
};

const yamlManifestsLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '35 minutes',
  description:
    'Author, validate, diff, and apply multi-resource Kubernetes YAML manifests in an isolated namespace, catch schema errors with server-side dry-run, inspect declarative configuration state, and query workloads with equality-based and set-based label selectors.',
  learningObjectives: [
    'Author, validate, diff, and apply declarative YAML manifests (`apiVersion`, `kind`, `metadata`, `spec`).',
    'Understand `kubectl apply` vs. `kubectl create` and how `last-applied-configuration` tracks declarative drift.',
    'Diagnose indentation, schema, and label-selector errors before and during apply.',
  ],
  prerequisites: [
    {
      type: 'knowledge',
      label: 'Lab 3: Namespaces and Pods',
      id: 'k8s-lab-03-namespaces-and-pods',
      description: 'Comfort creating namespaces, deploying Pods, and inspecting object YAML with kubectl.',
    },
    {
      type: 'concept',
      label: 'Kubernetes Objects',
      id: 'kubernetes-objects',
      description: 'The canonical top-level fields (apiVersion, kind, metadata, spec, status) of every Kubernetes resource.',
    },
    {
      type: 'concept',
      label: 'YAML Manifests',
      id: 'yaml-manifests',
      description: 'How Kubernetes manifests are structured and how kubectl apply reconciles them.',
    },
    {
      type: 'concept',
      label: 'Declarative vs Imperative Configuration',
      id: 'declarative-vs-imperative-configuration',
      description: 'Why declarative manifests and three-way merge patching differ from one-shot imperative commands.',
    },
    {
      type: 'concept',
      label: 'Labels and Selectors',
      id: 'labels-and-selectors',
      description: 'How key-value labels identify objects and how equality-based and set-based selectors filter them.',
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
    ],
    starterFiles: [
      {
        filename: 'broken-app.yaml',
        language: 'yaml',
        description:
          'Multi-document YAML manifest for namespace atlas-lab-04 containing an intentional schema error (containerPorts instead of ports on the Deployment container spec) so server-side dry-run catches it before mutating cluster state.',
        content: `apiVersion: v1
kind: Namespace
metadata:
  name: atlas-lab-04
  labels:
    lab: yaml-manifests
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: frontend-web
  namespace: atlas-lab-04
  labels:
    app: web
    tier: frontend
spec:
  replicas: 1
  selector:
    matchLabels:
      app: web
      tier: frontend
  template:
    metadata:
      labels:
        app: web
        tier: frontend
    spec:
      containers:
        - name: nginx
          image: nginx:1.27-alpine
          # Intentional schema error: Kubernetes expects "ports", not "containerPorts"
          containerPorts:
            - containerPort: 80
          env:
            - name: APP_ENV
              value: staging
---
apiVersion: v1
kind: Pod
metadata:
  name: edge-cache
  namespace: atlas-lab-04
  labels:
    app: web
    tier: edge
spec:
  containers:
    - name: nginx
      image: nginx:1.27-alpine
      ports:
        - containerPort: 80
`,
      },
      {
        filename: 'fixed-app.yaml',
        language: 'yaml',
        description:
          'Corrected multi-document YAML manifest for namespace atlas-lab-04 defining the Namespace, the frontend-web Deployment (with app=web, tier=frontend, and APP_ENV=staging), and the edge-cache Pod (with app=web, tier=edge) using nginx:1.27-alpine.',
        content: `apiVersion: v1
kind: Namespace
metadata:
  name: atlas-lab-04
  labels:
    lab: yaml-manifests
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: frontend-web
  namespace: atlas-lab-04
  labels:
    app: web
    tier: frontend
spec:
  replicas: 1
  selector:
    matchLabels:
      app: web
      tier: frontend
  template:
    metadata:
      labels:
        app: web
        tier: frontend
    spec:
      containers:
        - name: nginx
          image: nginx:1.27-alpine
          ports:
            - containerPort: 80
          env:
            - name: APP_ENV
              value: staging
---
apiVersion: v1
kind: Pod
metadata:
  name: edge-cache
  namespace: atlas-lab-04
  labels:
    app: web
    tier: edge
spec:
  containers:
    - name: nginx
      image: nginx:1.27-alpine
      ports:
        - containerPort: 80
`,
      },
    ],
    tasks: [
      {
        id: 'lab-04-task-1-dry-run-validation',
        title: 'Task 1: Validate Manifests with Server-Side Dry-Run Before Apply',
        instructions:
          'First confirm your active kubeconfig context points to your local practice cluster. Next, save `broken-app.yaml` and `fixed-app.yaml` in your working directory, create the `atlas-lab-04` namespace, and run `kubectl apply --dry-run=server -f broken-app.yaml`. Server-side dry-run sends the full object through the API Server admission and OpenAPI schema validation pipeline without persisting anything to etcd, immediately exposing the invalid `containerPorts` field name.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            description: 'Confirm your kubectl context targets your local practice cluster (such as kind-atlas-lab or minikube).',
            expectedOutput: 'kind-atlas-lab (or your local cluster context name)',
          },
          {
            command: 'kubectl create namespace atlas-lab-04 --dry-run=client -o yaml | kubectl apply -f -',
            platform: 'any',
            description: 'Idempotently create the atlas-lab-04 namespace so server-side dry-run can validate namespaced resources against it.',
            expectedOutput: 'namespace/atlas-lab-04 created',
          },
          {
            command: 'kubectl apply --dry-run=server -f broken-app.yaml',
            platform: 'any',
            description: 'Run server-side schema validation against broken-app.yaml to catch the unknown containerPorts field.',
            expectedOutput:
              'namespace/atlas-lab-04 configured (server dry run)\npod/edge-cache created (server dry run)\nError from server (BadRequest): error when creating "broken-app.yaml": Deployment in version "v1" cannot be handled as a Deployment: strict decoding error: unknown field "spec.template.spec.containers[0].containerPorts"',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get all -n atlas-lab-04',
            platform: 'any',
            description: 'Confirm that server-side dry-run did not persist any Pod or Deployment in atlas-lab-04.',
            expectedOutput: 'No resources found in atlas-lab-04 namespace.',
          },
        ],
        expectedOutput:
          'The API Server rejects the Deployment with a strict decoding error pointing directly to spec.template.spec.containers[0].containerPorts, while leaving the atlas-lab-04 namespace empty.',
        hints: [
          'Always prefer --dry-run=server over --dry-run=client when you have cluster connectivity: server-side dry-run validates against the real API Server OpenAPI schema and admission webhooks.',
          'Because broken-app.yaml is a multi-document file separated by ---, the Namespace must exist before --dry-run=server can validate the namespaced objects inside it.',
        ],
        validationChecklist: [
          'Active kubeconfig context confirmed before running apply commands',
          'Server-side dry-run reported the strict decoding error on spec.template.spec.containers[0].containerPorts',
          'No Deployment or Pod objects were persisted in atlas-lab-04 during the failed dry-run',
        ],
      },
      {
        id: 'lab-04-task-2-apply-diff-and-update',
        title: 'Task 2: Apply Fixed Manifest, Inspect Last-Applied State, and Diff an In-Place Update',
        instructions:
          'Apply the corrected `fixed-app.yaml` manifest to create the `frontend-web` Deployment and `edge-cache` Pod in `atlas-lab-04`. Inspect the `kubectl.kubernetes.io/last-applied-configuration` annotation on the Deployment to see how client-side declarative state is recorded. Then edit `fixed-app.yaml` locally to add a `release: v2` label to `frontend-web` (both on the Deployment metadata and its Pod template) and change the container environment variable `APP_ENV` from `staging` to `production`. Run `kubectl diff -f fixed-app.yaml` to preview the exact live-vs-desired patch, and run `kubectl apply -f fixed-app.yaml` to roll out the update in place. Why use a Deployment here instead of a bare Pod? On a bare Pod, `spec.containers[*].env` is immutable after creation — attempting to change an environment variable on a running Pod fails with a `Forbidden: pod updates may not change fields other than...` error. Updating a Deployment\'s Pod template (`spec.template.spec.containers[*].env`) succeeds declaratively in place because the Deployment controller creates a new ReplicaSet with the updated Pod template and gracefully replaces the old Pod.',
        commands: [
          {
            command: 'kubectl apply -f fixed-app.yaml',
            platform: 'any',
            description: 'Apply the corrected multi-document manifest to create the Deployment and Pod in atlas-lab-04.',
            expectedOutput:
              'namespace/atlas-lab-04 configured\ndeployment.apps/frontend-web created\npod/edge-cache created',
          },
          {
            command:
              'kubectl get deployment frontend-web -n atlas-lab-04 -o jsonpath="{.metadata.annotations[\'kubectl\\.kubernetes\\.io/last-applied-configuration\']}"',
            platform: 'any',
            description: 'Inspect the last-applied-configuration JSON annotation recorded by kubectl apply on the Deployment.',
            expectedOutput:
              '{"apiVersion":"apps/v1","kind":"Deployment","metadata":{"annotations":{},"labels":{"app":"web","tier":"frontend"},"name":"frontend-web","namespace":"atlas-lab-04"},"spec":{...}}',
          },
          {
            command: 'kubectl diff -f fixed-app.yaml',
            platform: 'any',
            description:
              'After editing fixed-app.yaml to add label release: v2 and change APP_ENV from staging to production, preview the declarative diff against live cluster state.',
            expectedOutput:
              'diff -u -N .../apps.v1.Deployment.atlas-lab-04.frontend-web\n+    release: v2\n-          value: staging\n+          value: production',
          },
          {
            command: 'kubectl apply -f fixed-app.yaml',
            platform: 'any',
            description: 'Apply the updated manifest in place without deleting the Deployment.',
            expectedOutput:
              'namespace/atlas-lab-04 unchanged\ndeployment.apps/frontend-web configured\npod/edge-cache unchanged',
          },
        ],
        verificationCommands: [
          {
            command:
              'kubectl get deployment frontend-web -n atlas-lab-04 -o jsonpath="{.metadata.labels.release}={.spec.template.spec.containers[0].env[0].value}"',
            platform: 'any',
            description: 'Check that the Deployment now carries release=v2 and APP_ENV=production.',
            expectedOutput: 'v2=production',
          },
        ],
        expectedOutput:
          'kubectl diff shows the exact line additions/modifications for release: v2 and APP_ENV: production, and kubectl apply updates deployment.apps/frontend-web in place while reporting namespace and edge-cache as unchanged.',
        hints: [
          'Note that `kubectl diff` exits with status code 1 whenever differences are found (just like the Unix `diff` utility) and 0 when the cluster matches the file.',
          'Never edit `spec.selector.matchLabels` on an existing Deployment — `spec.selector` is immutable after creation. Add the new `release: v2` label to `metadata.labels` and `spec.template.metadata.labels`.',
        ],
        validationChecklist: [
          'Applied fixed-app.yaml and observed frontend-web and edge-cache running in atlas-lab-04',
          'Inspected the kubectl.kubernetes.io/last-applied-configuration annotation on frontend-web',
          'Ran kubectl diff -f fixed-app.yaml and applied the APP_ENV=production and release=v2 update in place',
        ],
      },
      {
        id: 'lab-04-task-3-label-selector-queries',
        title: 'Task 3: Query Resources with Equality-Based and Set-Based Label Selectors',
        instructions:
          'Both the `frontend-web` Deployment\'s Pod and the `edge-cache` Pod share the label `app=web`, while their `tier` label distinguishes `tier=frontend` from `tier=edge`. Use `--show-labels`, equality-based selectors (`-l app=web,tier=frontend`), and set-based selectors (`-l "app=web,tier in (frontend,edge)"`) to filter Pods precisely.',
        commands: [
          {
            command: 'kubectl get pods -n atlas-lab-04 --show-labels',
            platform: 'any',
            description: 'List all Pods in atlas-lab-04 along with their full label sets.',
            expectedOutput:
              'NAME                            READY   STATUS    RESTARTS   AGE   LABELS\nedge-cache                      1/1     Running   0          2m    app=web,tier=edge\nfrontend-web-6b7f8c9d4f-x9k2p   1/1     Running   0          1m    app=web,pod-template-hash=6b7f8c9d4f,release=v2,tier=frontend',
          },
          {
            command: 'kubectl get pods -n atlas-lab-04 -l app=web,tier=frontend',
            platform: 'any',
            description: 'Filter Pods using an equality-based compound selector matching both app=web AND tier=frontend.',
            expectedOutput:
              'NAME                            READY   STATUS    RESTARTS   AGE\nfrontend-web-6b7f8c9d4f-x9k2p   1/1     Running   0          1m',
          },
          {
            command: 'kubectl get pods -n atlas-lab-04 -l \'app=web,tier in (frontend,edge)\' --show-labels',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl get pods -n atlas-lab-04 -l \'app=web,tier in (frontend,edge)\' --show-labels',
              powershell: 'kubectl get pods -n atlas-lab-04 -l "app=web,tier in (frontend,edge)" --show-labels',
            },
            description: 'Filter Pods using a set-based selector matching app=web where tier is either frontend or edge.',
            expectedOutput:
              'NAME                            READY   STATUS    RESTARTS   AGE   LABELS\nedge-cache                      1/1     Running   0          2m    app=web,tier=edge\nfrontend-web-6b7f8c9d4f-x9k2p   1/1     Running   0          1m    app=web,pod-template-hash=6b7f8c9d4f,release=v2,tier=frontend',
          },
          {
            command: 'kubectl get pods -n atlas-lab-04 -l \'tier notin (frontend)\'',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl get pods -n atlas-lab-04 -l \'tier notin (frontend)\'',
              powershell: 'kubectl get pods -n atlas-lab-04 -l "tier notin (frontend)"',
            },
            description: 'Use a set-based exclusion selector (notin) to return only Pods whose tier is not frontend.',
            expectedOutput:
              'NAME         READY   STATUS    RESTARTS   AGE\nedge-cache   1/1     Running   0          2m',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get pods -n atlas-lab-04 -l release=v2 -o name',
            platform: 'any',
            description: 'Confirm only the updated Deployment Pod matches the release=v2 label.',
            expectedOutput: 'pod/frontend-web-6b7f8c9d4f-x9k2p',
          },
        ],
        expectedOutput:
          'Equality-based selector -l app=web,tier=frontend returns only the frontend-web Pod, while the set-based selector -l "app=web,tier in (frontend,edge)" returns both frontend-web and edge-cache.',
        hints: [
          'Always quote set-based selectors containing spaces and parentheses so your shell does not interpret `(frontend,edge)` as a subshell or glob.',
          'Notice that the Deployment automatically adds a `pod-template-hash` label to its managed Pods so each ReplicaSet revision can uniquely select its own Pods.',
        ],
        validationChecklist: [
          'Listed all Pods in atlas-lab-04 with --show-labels',
          'Filtered solely the frontend Pod with -l app=web,tier=frontend',
          'Queried both tiers at once using the set-based selector -l "app=web,tier in (frontend,edge)"',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-04-ts-strict-decoding-error',
        symptom: 'strict decoding error: unknown field "spec.template.spec.containers[0].containerPorts"',
        likelyCause:
          'A field name in the YAML manifest is misspelled or indented at the wrong hierarchy level according to the Kubernetes OpenAPI schema.',
        diagnosticCommand: 'kubectl explain deployment.spec.template.spec.containers',
        diagnosticSteps: [
          'Run `kubectl explain deployment.spec.template.spec.containers` to list the valid field names on a Container spec.',
          'Compare the field name and indentation in your YAML file against the explain output (`ports` is a list of ContainerPort objects).',
        ],
        resolution:
          'Rename `containerPorts` to `ports` under `spec.template.spec.containers[0]` (as shown in `fixed-app.yaml`) and re-run `kubectl apply --dry-run=server -f fixed-app.yaml`.',
      },
      {
        id: 'lab-04-ts-immutable-pod-env',
        symptom:
          'The Pod "edge-cache" is invalid: spec: Forbidden: pod updates may not change fields other than `spec.containers[*].image`, `spec.initContainers[*].image`, `spec.activeDeadlineSeconds`, `spec.tolerations`',
        likelyCause:
          'You attempted to add or modify an environment variable (`spec.containers[*].env`) or ports directly on a bare Pod (`kind: Pod`) instead of on a Deployment\'s Pod template (`spec.template.spec.containers[*].env`).',
        diagnosticCommand: 'kubectl get pod edge-cache -n atlas-lab-04 -o yaml',
        diagnosticSteps: [
          'Check whether the manifest resource being modified is a bare `kind: Pod` or a controller such as `kind: Deployment`.',
          'Recall that most fields under `Pod.spec` are immutable once the Pod is scheduled.',
        ],
        resolution:
          'Modify `env` on the `frontend-web` Deployment (`spec.template.spec.containers[0].env`) so the Deployment controller rolls out a replacement Pod, or use `kubectl replace --force -f` if you genuinely need to delete and recreate a standalone Pod.',
      },
      {
        id: 'lab-04-ts-kubectl-diff-exit-code',
        symptom: '`kubectl diff -f fixed-app.yaml` prints a unified diff and exits with non-zero exit code 1',
        likelyCause:
          'By design, `kubectl diff` mirrors the standard POSIX `diff` exit convention: exit status `0` means no differences exist, exit status `1` means differences were detected, and exit status `>1` indicates an actual error.',
        diagnosticCommand: 'kubectl apply --dry-run=server -f fixed-app.yaml',
        diagnosticSteps: [
          'Check whether the output shows unified diff lines (`+` and `-`) or an API Server `Error from server` message.',
          'Run `kubectl apply --dry-run=server -f fixed-app.yaml` to confirm the manifest is schema-valid.',
        ],
        resolution:
          'If `kubectl diff` printed the expected `+` / `-` lines and exited with code `1`, no fix is needed — proceed with `kubectl apply -f fixed-app.yaml`.',
      },
    ],
    cleanupInstructions:
      'Delete the `atlas-lab-04` namespace to remove the `frontend-web` Deployment, its ReplicaSet and Pod, and the `edge-cache` Pod in a single operation.',
    cleanupWarning:
      'Deleting `namespace/atlas-lab-04` permanently terminates every resource inside that namespace.',
    cleanupSteps: [
      {
        description: 'Delete the atlas-lab-04 namespace and all resources inside it',
        command: 'kubectl delete namespace atlas-lab-04',
        platform: 'any',
        effect: 'Removes namespace atlas-lab-04 and all manifests applied during Lab 4',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'reading-a-manifest': readingAManifest,
    'apply-vs-create': applyVsCreate,
  },
  labs: {
    'k8s-lab-04-yaml-manifests': yamlManifestsLab,
  },
  simulations: {},
};
