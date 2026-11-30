import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import { apiRequestLifecycleScene } from '../scenes';

const apiServerRole: LessonBody = {
  learningObjectives: [
    'Describe the API Server\'s role in a Kubernetes cluster',
    'Explain why it is both the only etcd client and the hub for every other component',
  ],
  sections: [
    {
      heading: 'The front door — and the only door',
      blocks: [
        {
          type: 'paragraph',
          text: 'The API Server (kube-apiserver) is a stateless REST service. It serves every read and write of Kubernetes objects, from "kubectl get pods" to a kubelet reporting Pod status back home. If you can\'t talk to the API Server, you can\'t do anything with the cluster — and nothing in the cluster can update its view of the world.',
        },
        {
          type: 'paragraph',
          text: 'It is deliberately the only component that reads or writes etcd. Everything else (schedulers, controllers, kubelets, operators you write) interacts with cluster state through the API Server\'s REST interface. This separation lets etcd be treated as an implementation detail: the API surface is stable, the storage layer underneath is not something applications are allowed to touch.',
        },
      ],
    },
    {
      heading: 'Stateless by design, scalable horizontally',
      blocks: [
        {
          type: 'paragraph',
          text: 'The API Server itself holds no state — every write is persisted through etcd, every read goes back to etcd (or a local watch cache fed from it). That means you can run many API Server replicas behind a load balancer and they all behave identically. HA clusters typically have 3 API Server replicas.',
        },
      ],
    },
  ],
};

const requestLifecycle: LessonBody = {
  learningObjectives: [
    'List the stages a request passes through inside the API Server',
    'Describe what happens at each stage and what can reject the request',
  ],
  sections: [
    {
      heading: 'Four stages, in order',
      blocks: [
        {
          type: 'paragraph',
          text: 'An API Server request passes through four pipeline stages before etcd ever sees it. Each stage can reject the request. The ordering matters: each stage assumes the previous one has already done its job.',
        },
        {
          type: 'comparisonTable',
          headers: ['Stage', 'Decides', 'Rejection code'],
          rows: [
            ['Authentication', 'Who is making this request?', '401 Unauthorized'],
            ['Authorization', 'Is this identity allowed to do this action on this resource?', '403 Forbidden'],
            ['Admission', 'Mutate the object if needed; validate against cluster policy', '400 (validating), 500 (webhook timeout, usually)'],
            ['Schema validation', 'Does the object conform to its OpenAPI schema?', '400 Bad Request'],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Authentication uses pluggable authenticators (client certs, bearer tokens, OIDC, service account tokens). Authorization is almost always RBAC in modern clusters. Admission is where most custom security and policy ends up: mutating and validating admission webhooks let you enforce "no privileged containers," "images must come from our registry," and similar rules.',
        },
      ],
    },
    {
      heading: 'What happens when the API Server is down',
      blocks: [
        {
          type: 'list',
          items: [
            'kubectl stops working — the user can\'t read or change anything.',
            'The scheduler and controllers can\'t re-establish their watches; they keep acting on cached state until that gets stale, then they stop making progress.',
            'The kubelet on each node loses its watch, so new assignments stop arriving — but existing Pods keep running.',
            'The cluster is frozen, not broken. When the API Server comes back, components reconnect and resume where they left off.',
          ],
        },
      ],
    },
  ],
  visualization: apiRequestLifecycleScene,
  knowledgeCheck: [
    {
      id: 'api-server-kc-1',
      type: 'single-choice',
      prompt: 'Why is admission the stage where custom cluster policy (e.g. "no privileged containers") is enforced?',
      difficulty: 'intermediate',
      learningObjective: 'List the stages a request passes through inside the API Server',
      options: [
        { id: 'a', label: 'Admission runs after authentication and authorization, has the full object in hand, and can mutate it or reject it before anything is persisted', correct: true, explanation: 'Correct. By admission time the request is known-safe (authenticated, authorized) but not yet written — the perfect point to inspect and gate it.' },
        { id: 'b', label: 'Admission is the only stage that can read the request body', correct: false, explanation: 'All stages can read the request; the question is what they are empowered to decide.' },
        { id: 'c', label: 'Admission runs on the kubelet', correct: false, explanation: 'Admission is inside the API Server, not on the node.' },
      ],
    },
  ],
};

const kubectlFundamentalsLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '30 minutes',
  description:
    'Explore the Kubernetes API surface directly from your terminal using kubectl api-resources, kubectl explain, label selectors, custom-columns, jsonpath expressions, client-side dry-run YAML generation, and sorted event streams.',
  learningObjectives: [
    'Navigate Kubernetes API resources, shortnames, and schema docs using kubectl api-resources and kubectl explain.',
    'Inspect cluster state across output formats (-o wide, -o yaml, -o jsonpath) and dry-run modes (--dry-run=client).',
    'Distinguish client-side inspection commands from API mutations.',
  ],
  prerequisites: [
    {
      type: 'knowledge',
      label: 'Lab 1: Local Kubernetes Environment Setup (running kind-atlas-lab cluster)',
      id: 'k8s-lab-01-local-env-setup',
      description: 'An active local kind-atlas-lab cluster with kubectl configured and pointing to the kind-atlas-lab context.',
    },
    {
      type: 'concept',
      label: 'Kubernetes Cluster Architecture',
      id: 'kubernetes-cluster-architecture',
      description: 'Familiarity with control plane components and how worker nodes coordinate through the API Server.',
    },
    {
      type: 'concept',
      label: 'Kubernetes API Server',
      id: 'kubernetes-api-server',
      description: 'Understand how kube-apiserver exposes RESTful resource endpoints, OpenAPI schemas, and admission stages.',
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
    tasks: [
      {
        id: 'lab-02-task-1-api-discovery-and-explain',
        title: 'Task 1: Confirm context and explore API groups, shortnames, and OpenAPI schemas',
        instructions:
          'Every `kubectl` command translates into an HTTP request against `kube-apiserver` (except purely client-side flags). First, confirm your active context is `kind-atlas-lab`. Then query the API server discovery endpoint with `kubectl api-resources` to see namespaced resource kinds, their API groups (`APIVERSION`), and shortnames, and inspect the live OpenAPI schema for Pod containers with `kubectl explain`.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            description: 'Confirm your kubectl session points at the local kind-atlas-lab cluster.',
            expectedOutput: 'kind-atlas-lab',
          },
          {
            command: 'kubectl api-resources --namespaced=true',
            platform: 'any',
            description: 'List all namespaced API resource types, their shortnames (po, svc, deploy), and APIVERSION.',
            expectedOutput:
              'NAME                  SHORTNAMES   APIVERSION              NAMESPACED   KIND\nconfigmaps            cm           v1                      true         ConfigMap\npods                  po           v1                      true         Pod\nservices              svc          v1                      true         Service\ndeployments           deploy       apps/v1                 true         Deployment ...',
          },
          {
            command: 'kubectl explain pod.spec.containers',
            platform: 'any',
            description: 'Fetch the API Server OpenAPI documentation for the containers array inside a Pod spec.',
            expectedOutput:
              'KIND:       Pod\nVERSION:    v1\nField: containers <[]Container -required->\nDESCRIPTION: List of containers belonging to the pod ...',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl api-versions',
            platform: 'any',
            description: 'List all API group/version combinations active on the API server.',
            expectedOutput: 'apps/v1\nautoscaling/v2\nbatch/v1\nnetworking.k8s.io/v1\nrbac.authorization.k8s.io/v1\nv1 ...',
          },
        ],
        hints: [
          'You can pass `--recursive` to `kubectl explain` (for example, `kubectl explain pod.spec --recursive`) to view the full tree of field names and types.',
          'To see cluster-scoped resources such as `Namespace`, `Node`, and `ClusterRole`, run `kubectl api-resources --namespaced=false`.',
        ],
        validationChecklist: [
          'kubectl config current-context returns kind-atlas-lab',
          'kubectl api-resources --namespaced=true lists shortnames and API versions for core and apps/v1 resources',
          'kubectl explain pod.spec.containers displays the schema fields for Container objects',
        ],
      },
      {
        id: 'lab-02-task-2-selectors-and-output-formats',
        title: 'Task 2: Query nodes and kube-system Pods with label selectors, custom-columns, and jsonpath',
        instructions:
          'Practice extracting structured information from the API server using label selectors (`-l`), `-o custom-columns`, and `-o jsonpath`. Because single quotes and nested quotes behave differently in Bash versus PowerShell, use the platform variants below that match your shell.',
        commands: [
          {
            command: 'kubectl get pods -n kube-system -l k8s-app=kube-dns -o wide',
            platform: 'any',
            description: 'Filter kube-system Pods by the label selector k8s-app=kube-dns and show node placement and Pod IPs.',
            expectedOutput: 'Two Running coredns-* Pods with their assigned IP addresses and NODE column.',
          },
          {
            command: "kubectl get nodes -o custom-columns='NAME:.metadata.name,INTERNAL-IP:.status.addresses[0].address,KUBELET:.status.nodeInfo.kubeletVersion'",
            platform: 'bash',
            platformVariants: {
              bash: "kubectl get nodes -o custom-columns='NAME:.metadata.name,INTERNAL-IP:.status.addresses[0].address,KUBELET:.status.nodeInfo.kubeletVersion'",
              powershell:
                'kubectl get nodes -o custom-columns="NAME:.metadata.name,INTERNAL-IP:.status.addresses[0].address,KUBELET:.status.nodeInfo.kubeletVersion"',
            },
            description: 'Render a custom table showing each node name, internal IP, and kubelet version.',
            expectedOutput:
              'NAME                      INTERNAL-IP   KUBELET\natlas-lab-control-plane   172.18.0.x    v1.3x.x\natlas-lab-worker          172.18.0.x    v1.3x.x\natlas-lab-worker2         172.18.0.x    v1.3x.x',
          },
          {
            command: "kubectl get nodes -o jsonpath='{.items[*].metadata.name}'",
            platform: 'bash',
            platformVariants: {
              bash: "kubectl get nodes -o jsonpath='{.items[*].metadata.name}'",
              powershell: 'kubectl get nodes -o jsonpath="{.items[*].metadata.name}"',
            },
            description: 'Extract a space-separated list of all node names using a JSONPath expression.',
            expectedOutput: 'atlas-lab-control-plane atlas-lab-worker atlas-lab-worker2',
          },
        ],
        verificationCommands: [
          {
            command: "kubectl get pod -n kube-system -l component=kube-apiserver -o jsonpath='{.items[0].spec.containers[0].image}'",
            platform: 'bash',
            platformVariants: {
              bash: "kubectl get pod -n kube-system -l component=kube-apiserver -o jsonpath='{.items[0].spec.containers[0].image}'",
              powershell:
                'kubectl get pod -n kube-system -l component=kube-apiserver -o jsonpath="{.items[0].spec.containers[0].image}"',
            },
            description: 'Retrieve the exact container image running the kube-apiserver static Pod.',
            expectedOutput: 'registry.k8s.io/kube-apiserver:v1.3x.x',
          },
        ],
        hints: [
          'If you are unsure of the exact JSON path for a field, run `kubectl get node atlas-lab-control-plane -o yaml` first to inspect the object structure.',
          'In PowerShell 5.1 and 7+, double-quoting the outer `-o jsonpath="{...}"` string avoids single-quote stripping issues when indexing arrays.',
        ],
        validationChecklist: [
          'The label selector -l k8s-app=kube-dns returns only the CoreDNS Pods in kube-system',
          'Both the custom-columns table and the jsonpath expression output the 3 atlas-lab node names cleanly',
        ],
      },
      {
        id: 'lab-02-task-3-dry-run-scaffolding',
        title: 'Task 3: Generate YAML manifests with --dry-run=client without mutating the cluster',
        instructions:
          'When authoring manifests under time pressure, `kubectl create ... --dry-run=client -o yaml` constructs a clean YAML scaffold locally on the client without sending a write request to the API server. Generate a Deployment manifest for `nginx:1.27-alpine`, save it to `preview-deployment.yaml`, and confirm that the `default` namespace in your cluster remains untouched.',
        commands: [
          {
            command:
              'kubectl create deployment web-preview --image=nginx:1.27-alpine --replicas=2 --dry-run=client -o yaml > preview-deployment.yaml',
            platform: 'any',
            description:
              'Generate a 2-replica Deployment YAML scaffold locally using client-side dry-run and redirect it to preview-deployment.yaml.',
            expectedOutput: 'No terminal output (the YAML manifest is written to preview-deployment.yaml).',
          },
          {
            command: 'kubectl get all -n default',
            platform: 'any',
            description: 'Confirm that no Deployment, ReplicaSet, or Pod was created in the default namespace.',
            expectedOutput: 'NAME                 TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)   AGE\nservice/kubernetes   ClusterIP   10.96.0.1    <none>        443/TCP   ...',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl apply -f preview-deployment.yaml --dry-run=server',
            platform: 'any',
            description:
              'Send the generated YAML through the API server admission and schema validation pipeline without persisting it to etcd.',
            expectedOutput: 'deployment.apps/web-preview created (server dry run)',
          },
        ],
        hints: [
          '`--dry-run=client` never contacts the API server for mutation; `--dry-run=server` sends the object through API server authentication, authorization, admission webhooks, and OpenAPI schema validation, then discards it before writing to etcd.',
          'Always specify an explicit container image version tag such as `nginx:1.27-alpine` rather than an unpinned tag.',
        ],
        validationChecklist: [
          'preview-deployment.yaml exists locally and contains kind: Deployment with image: nginx:1.27-alpine',
          'kubectl get all -n default lists only service/kubernetes and no web-preview Pods or Deployments',
        ],
      },
      {
        id: 'lab-02-task-4-inspect-sorted-events',
        title: 'Task 4: Inspect and sort cluster-wide events chronologically',
        instructions:
          'Kubernetes controllers and kubelets emit `Event` objects to the API server whenever state changes or errors occur. Because `kubectl get events` does not sort chronologically by default, sorting by `.metadata.creationTimestamp` is one of the most useful inspection commands in cluster operations.',
        commands: [
          {
            command: 'kubectl get events -A --sort-by=.metadata.creationTimestamp',
            platform: 'any',
            description: 'List events across all namespaces (-A) ordered from oldest to newest.',
            expectedOutput:
              'NAMESPACE     LAST SEEN   TYPE     REASON      OBJECT              MESSAGE\nkube-system   ...         Normal   Scheduled   pod/coredns-...     Successfully assigned kube-system/coredns-...',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get events -n kube-system --field-selector type=Normal',
            platform: 'any',
            description: 'Filter events in kube-system using a server-side field selector.',
            expectedOutput: 'A list of Normal events recorded in the kube-system namespace.',
          },
        ],
        hints: [
          'When debugging a failing workload, combine `--field-selector type=Warning` with `--sort-by=.metadata.creationTimestamp` to surface warnings immediately.',
        ],
        validationChecklist: [
          'kubectl get events -A --sort-by=.metadata.creationTimestamp prints cluster events ordered chronologically',
          'Server-side field-selector filtering returns matching events from kube-system',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-02-trouble-jsonpath-quotes',
        symptom: 'error: error parsing jsonpath ... or empty output when running -o jsonpath in PowerShell',
        likelyCause:
          'PowerShell and Bash parse single quotes and inner double quotes differently, causing unescaped inner quotes or braces to be stripped before reaching kubectl.',
        diagnosticCommand: 'kubectl get nodes -o jsonpath="{.items[*].metadata.name}"',
        resolution:
          'Switch the command block platform toggle to PowerShell and use double quotes around the outer jsonpath expression (`-o jsonpath="{.items[*].metadata.name}"`).',
      },
      {
        id: 'lab-02-trouble-unknown-resource-type',
        symptom: 'error: the server doesn\'t have a resource type "deployments" (or similar typo)',
        likelyCause: 'The resource name or shortname was misspelled, or the active kubeconfig context is not pointing at a running cluster.',
        diagnosticCommand: 'kubectl api-resources',
        resolution:
          'Run `kubectl api-resources` to check the exact plural resource name, shortname, and API group registered on the API server.',
      },
      {
        id: 'lab-02-trouble-omitted-dry-run',
        symptom: 'kubectl get all -n default shows deployment.apps/web-preview and running web-preview Pods',
        likelyCause: '`kubectl create deployment web-preview` was executed without the `--dry-run=client` flag, persisting the Deployment to etcd.',
        diagnosticCommand: 'kubectl get deploy -n default',
        resolution:
          'Delete the accidentally created Deployment with `kubectl delete deployment web-preview -n default` and confirm `kubectl get all -n default` only lists `service/kubernetes`.',
      },
    ],
    cleanupInstructions:
      'Remove the temporary `preview-deployment.yaml` scaffold file from your working directory and confirm that the `default` namespace has no stray workloads before moving on to Lab 3.',
    cleanupSteps: [
      {
        description: 'Remove the temporary preview-deployment.yaml file (Bash / macOS / Linux)',
        command: 'rm -f preview-deployment.yaml',
        platform: 'bash',
        effect: 'Deletes the local preview-deployment.yaml file from your current working directory',
        destructive: false,
      },
      {
        description: 'Remove the temporary preview-deployment.yaml file (PowerShell)',
        command: 'Remove-Item -Force -ErrorAction SilentlyContinue preview-deployment.yaml',
        platform: 'powershell',
        effect: 'Deletes the local preview-deployment.yaml file from your current working directory',
        destructive: false,
      },
      {
        description: 'Confirm the default namespace contains only the built-in kubernetes Service',
        command: 'kubectl get all -n default',
        platform: 'any',
        effect: 'Read-only check confirming no stray Pods or Deployments remain in the default namespace',
        destructive: false,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'api-server-role': apiServerRole,
    'request-lifecycle': requestLifecycle,
  },
  labs: {
    'k8s-lab-02-kubectl-fundamentals': kubectlFundamentalsLab,
  },
  simulations: {},
};
