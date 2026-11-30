import type { ConceptContentModule, LabBody, LessonBody } from '../../types';

const theThreeEffects: LessonBody = {
  learningObjectives: [
    'Distinguish NoSchedule, PreferNoSchedule, and NoExecute',
    'Dedicate nodes to a workload class using taints',
  ],
  sections: [
    {
      heading: 'Taints are the inverse of affinity',
      blocks: [
        {
          type: 'paragraph',
          text: 'Affinity attracts Pods to nodes. Taints repel them. A taint is a triple (key, value, effect) attached to a node; a Pod must carry a matching toleration to be scheduled on (or stay on) that node.',
        },
        {
          type: 'code',
          language: 'bash',
          code: `# Taint a node so only GPU workloads with the matching toleration can land there.
$ kubectl taint nodes gpu-node-1 dedicated=gpu:NoSchedule

# A Pod that tolerates it.
tolerations:
- key: "dedicated"
  operator: "Equal"
  value: "gpu"
  effect: "NoSchedule"`,
        },
        {
          type: 'comparisonTable',
          headers: ['Effect', 'At scheduling time', 'During execution'],
          rows: [
            ['NoSchedule', 'Reject this node unless the Pod tolerates the taint', 'Existing Pods are unaffected'],
            ['PreferNoSchedule', 'Penalty in the score phase; use only as a last resort', 'Existing Pods are unaffected'],
            ['NoExecute', 'Reject at scheduling AND evict running Pods that do not tolerate it', 'Pods without toleration are evicted; tolerations can set tolerationSeconds for a grace period'],
          ],
        },
      ],
    },
    {
      heading: 'Operator: Equal vs Exists',
      blocks: [
        {
          type: 'list',
          items: [
            'operator: Equal — the Pod\'s toleration key, value, and effect must match the taint exactly.',
            'operator: Exists — the Pod\'s toleration matches any taint with the given key (value is ignored). Omitting the key entirely with operator: Exists tolerates ALL taints; used in rare system Pods like cluster-essential DaemonSets.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Toleration does not place the Pod on the node — it only permits the scheduler to consider the node. To actually target a tainted node class, combine toleration with nodeSelector or nodeAffinity. Otherwise the Pod is merely eligible to land there, not steered toward it.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'taint-kc-1',
      type: 'single-choice',
      prompt: 'An operator applies dedicated=gpu:NoExecute to an existing node running an untolerated Pod. What happens?',
      difficulty: 'intermediate',
      learningObjective: 'Distinguish NoSchedule, PreferNoSchedule, and NoExecute',
      options: [
        { id: 'a', label: 'The Pod is evicted immediately (or after tolerationSeconds if the Pod has a matching toleration with tolerationSeconds)', correct: true, explanation: 'Correct. NoExecute enforces at execution time, not just at scheduling.' },
        { id: 'b', label: 'The Pod stays — taints only affect new placements', correct: false, explanation: 'That is NoSchedule. NoExecute evicts running Pods too.' },
        { id: 'c', label: 'The Pod enters CrashLoopBackOff', correct: false, explanation: 'Eviction is a Pod-level deletion, not a container restart signal.' },
      ],
    },
  ],
};

const automaticTaints: LessonBody = {
  learningObjectives: ['Describe the node-condition taints Kubernetes applies automatically'],
  sections: [
    {
      heading: 'Built-in taints track node conditions',
      blocks: [
        {
          type: 'paragraph',
          text: 'The node controller in kube-controller-manager automatically applies NoExecute taints for abnormal node conditions. These are the mechanism behind "Pods got evicted when my node went down" — it is not a special path, it is a taint + toleration with a timer.',
        },
        {
          type: 'comparisonTable',
          headers: ['Taint', 'Applied when', 'Effect'],
          rows: [
            ['node.kubernetes.io/not-ready', 'Node Ready condition is False', 'NoExecute (and NoSchedule)'],
            ['node.kubernetes.io/unreachable', 'Node Ready condition is Unknown', 'NoExecute'],
            ['node.kubernetes.io/memory-pressure', 'Node is low on memory', 'NoSchedule for BestEffort Pods'],
            ['node.kubernetes.io/disk-pressure', 'Node is low on disk', 'NoSchedule'],
            ['node.kubernetes.io/unschedulable', 'Node is cordoned (unschedulable: true)', 'NoSchedule'],
          ],
        },
        {
          type: 'paragraph',
          text: 'Every Pod is admission-mutated to receive default tolerations for the first two taints with tolerationSeconds=300 (5 minutes). That is where the famous "node goes down, Pods take ~5 minutes to re-schedule elsewhere" number comes from — it is the tolerationSeconds on the auto-added toleration.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Reducing tolerationSeconds moves Pods off a NotReady node faster, at the cost of reacting to brief node blips. For stateless workloads 30–60s is a common tune; for StatefulSets with attached volumes, slower is safer.',
        },
      ],
    },
  ],
};

const pinnedPodManifest = `apiVersion: v1
kind: Pod
metadata:
  name: pinned-pod
  namespace: atlas-lab-10
  labels:
    app: pinned-app
spec:
  nodeSelector:
    workload: dedicated
  containers:
    - name: web
      image: nginx:1.27-alpine
      ports:
        - containerPort: 80
`;

const affinityPodManifest = `apiVersion: v1
kind: Pod
metadata:
  name: affinity-pod
  namespace: atlas-lab-10
  labels:
    app: affinity-app
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        nodeSelectorTerms:
          - matchExpressions:
              - key: workload
                operator: In
                values:
                  - dedicated
  containers:
    - name: web
      image: nginx:1.27-alpine
      ports:
        - containerPort: 80
`;

const untoleratedPodManifest = `apiVersion: v1
kind: Pod
metadata:
  name: untolerated-pod
  namespace: atlas-lab-10
  labels:
    app: untolerated-app
spec:
  nodeSelector:
    kubernetes.io/hostname: atlas-lab-worker2
  containers:
    - name: web
      image: nginx:1.27-alpine
      ports:
        - containerPort: 80
`;

const toleratedPodManifest = `apiVersion: v1
kind: Pod
metadata:
  name: tolerated-pod
  namespace: atlas-lab-10
  labels:
    app: tolerated-app
spec:
  nodeSelector:
    kubernetes.io/hostname: atlas-lab-worker2
  tolerations:
    - key: "maintenance"
      operator: "Equal"
      value: "true"
      effect: "NoSchedule"
  containers:
    - name: web
      image: nginx:1.27-alpine
      ports:
        - containerPort: 80
`;

const schedulingAndNodesLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '40 minutes',
  description:
    'Control Pod scheduling and node placement using nodeSelector, nodeAffinity, taints, tolerations, and node cordon/uncordon operations across a multi-node cluster.',
  learningObjectives: [
    'Pin workloads to specific worker nodes using label selectors and nodeAffinity match expressions.',
    'Apply taints to worker nodes and observe untolerated Pods remaining Pending with FailedScheduling events.',
    'Configure tolerations on Pod specs to permit scheduling onto tainted nodes.',
    'Cordon a worker node for maintenance and observe the scheduler redirecting new workload replicas while preserving running Pods.',
    'Restore cluster node state safely through clean uncordoning, label removal, and taint deletion.',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'k8s-lab-01-local-env-setup',
      label: 'Lab 1: Local Kubernetes Environment Setup',
      description: 'A multi-node local cluster (such as the 3-node atlas-lab kind cluster) with nodes atlas-lab-worker and atlas-lab-worker2.',
    },
    {
      type: 'concept',
      id: 'node-selectors',
      label: 'Node Selectors',
      description: 'Understanding hard node label matching constraints.',
    },
    {
      type: 'concept',
      id: 'node-affinity-and-anti-affinity',
      label: 'Node Affinity & Anti-affinity',
      description: 'Understanding requiredDuringSchedulingIgnoredDuringExecution expressions.',
    },
    {
      type: 'concept',
      id: 'taints-and-tolerations',
      label: 'Taints and Tolerations',
      description: 'Understanding how taints repel Pods and how tolerations allow placement on tainted nodes.',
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
        tool: 'kind or multi-node Kubernetes cluster',
        version: '1.29+',
        installUrl: 'https://kind.sigs.k8s.io/',
        verifyCommand: 'kubectl get nodes',
      },
    ],
    starterFiles: [
      {
        filename: 'pinned-pod.yaml',
        language: 'yaml',
        description:
          'Pod manifest using nodeSelector to target worker node labeled workload=dedicated with nginx:1.27-alpine.',
        content: pinnedPodManifest,
      },
      {
        filename: 'affinity-pod.yaml',
        language: 'yaml',
        description:
          'Pod manifest using requiredDuringSchedulingIgnoredDuringExecution nodeAffinity targeting workload=dedicated with nginx:1.27-alpine.',
        content: affinityPodManifest,
      },
      {
        filename: 'untolerated-pod.yaml',
        language: 'yaml',
        description:
          'Pod manifest targeting atlas-lab-worker2 without tolerations, demonstrating FailedScheduling on tainted node.',
        content: untoleratedPodManifest,
      },
      {
        filename: 'tolerated-pod.yaml',
        language: 'yaml',
        description:
          'Pod manifest targeting atlas-lab-worker2 with a matching toleration for maintenance=true:NoSchedule, demonstrating successful placement.',
        content: toleratedPodManifest,
      },
    ],
    tasks: [
      {
        id: 'lab-10-task-1',
        title: 'Multi-Node Placement via nodeSelector and nodeAffinity',
        instructions:
          'Confirm your 3-node cluster has worker nodes atlas-lab-worker and atlas-lab-worker2. Create the dedicated namespace atlas-lab-10. Label worker node atlas-lab-worker with workload=dedicated. Then apply pinned-pod.yaml (using nodeSelector: workload: dedicated) and affinity-pod.yaml (using requiredDuringSchedulingIgnoredDuringExecution). Inspect with kubectl get pods -n atlas-lab-10 -o wide to verify both Pods are scheduled on atlas-lab-worker.',
        commands: [
          {
            command: 'kubectl create namespace atlas-lab-10',
            platform: 'any',
            description: 'Create an isolated namespace for Lab 10 resources.',
            expectedOutput: 'namespace/atlas-lab-10 created',
          },
          {
            command: 'kubectl label nodes atlas-lab-worker workload=dedicated',
            platform: 'any',
            description: 'Apply custom label workload=dedicated to atlas-lab-worker.',
            expectedOutput: 'node/atlas-lab-worker labeled',
          },
          {
            command: 'kubectl get nodes --show-labels | grep workload=dedicated',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl get nodes --show-labels | grep workload=dedicated',
              powershell: 'kubectl get nodes --show-labels | Select-String -Pattern "workload=dedicated"',
            },
            description: 'Verify the custom label is present on atlas-lab-worker.',
            expectedOutput: 'atlas-lab-worker   Ready   <none>   ...   workload=dedicated',
          },
          {
            command: 'kubectl apply -f pinned-pod.yaml',
            platform: 'any',
            description: 'Deploy pinned-pod configured with nodeSelector: workload: dedicated.',
            expectedOutput: 'pod/pinned-pod created',
          },
          {
            command: 'kubectl apply -f affinity-pod.yaml',
            platform: 'any',
            description: 'Deploy affinity-pod configured with requiredDuringSchedulingIgnoredDuringExecution nodeAffinity.',
            expectedOutput: 'pod/affinity-pod created',
          },
          {
            command: 'kubectl get pods -n atlas-lab-10 -o wide',
            platform: 'any',
            description: 'Verify both Pods are placed and Running on atlas-lab-worker.',
            expectedOutput:
              'NAME           READY   STATUS    RESTARTS   AGE   IP           NODE               NOMINATED NODE   READINESS GATES\naffinity-pod   1/1     Running   0          12s   10.244.1.4   atlas-lab-worker   <none>           <none>\npinned-pod     1/1     Running   0          24s   10.244.1.3   atlas-lab-worker   <none>           <none>',
          },
        ],
        hints: [
          'Save pinned-pod.yaml and affinity-pod.yaml to your working directory before running kubectl apply.',
          'nodeAffinity provides rich set operators like In, NotIn, Exists, and DoesNotExist, superseding simple key:value nodeSelector equality.',
        ],
        validationChecklist: [
          'Namespace atlas-lab-10 appears in kubectl get namespaces.',
          'Node atlas-lab-worker has the label workload=dedicated.',
          'Both pinned-pod and affinity-pod show STATUS Running and NODE atlas-lab-worker.',
        ],
        verificationCommands: [
          {
            command: 'kubectl get pods -n atlas-lab-10 -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName,STATUS:.status.phase',
            platform: 'any',
            description: 'Verify node binding and Running phase for both Pods.',
            expectedOutput:
              'NAME           NODE               STATUS\naffinity-pod   atlas-lab-worker   Running\npinned-pod     atlas-lab-worker   Running',
          },
        ],
      },
      {
        id: 'lab-10-task-2',
        title: 'Taints and Tolerations on Worker Nodes',
        instructions:
          'Simulate dedicating or reserving a node. Apply a maintenance=true:NoSchedule taint to atlas-lab-worker2. Deploy untolerated-pod.yaml (pinned to atlas-lab-worker2 without toleration) and inspect its status: it remains Pending because kube-scheduler filters out tainted nodes. Then deploy tolerated-pod.yaml (with a matching toleration) and observe it successfully schedule and run on atlas-lab-worker2.',
        commands: [
          {
            command: 'kubectl taint nodes atlas-lab-worker2 maintenance=true:NoSchedule',
            platform: 'any',
            description: 'Apply NoSchedule taint to atlas-lab-worker2.',
            expectedOutput: 'node/atlas-lab-worker2 tainted',
          },
          {
            command: 'kubectl describe node atlas-lab-worker2 | grep Taints',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl describe node atlas-lab-worker2 | grep Taints',
              powershell: 'kubectl describe node atlas-lab-worker2 | Select-String -Pattern "Taints"',
            },
            description: 'Verify the taint is registered on atlas-lab-worker2.',
            expectedOutput: 'Taints:             maintenance=true:NoSchedule',
          },
          {
            command: 'kubectl apply -f untolerated-pod.yaml',
            platform: 'any',
            description: 'Deploy untolerated-pod targeting atlas-lab-worker2 without a toleration.',
            expectedOutput: 'pod/untolerated-pod created',
          },
          {
            command: 'kubectl get pod untolerated-pod -n atlas-lab-10',
            platform: 'any',
            description: 'Check untolerated-pod phase to confirm it stays Pending.',
            expectedOutput:
              'NAME              READY   STATUS    RESTARTS   AGE\nuntolerated-pod   0/1     Pending   0          15s',
          },
          {
            command: 'kubectl describe pod untolerated-pod -n atlas-lab-10 | grep -i FailedScheduling',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl describe pod untolerated-pod -n atlas-lab-10 | grep -i FailedScheduling',
              powershell: 'kubectl describe pod untolerated-pod -n atlas-lab-10 | Select-String -Pattern "FailedScheduling"',
            },
            description: 'Inspect the scheduler warning event confirming the taint barrier.',
            expectedOutput:
              'Warning  FailedScheduling  ...  0/3 nodes are available: 1 node(s) had untolerated taint {maintenance: true}, 2 node(s) didn\'t match Pod\'s node affinity/selector.',
          },
          {
            command: 'kubectl apply -f tolerated-pod.yaml',
            platform: 'any',
            description: 'Deploy tolerated-pod configured with a matching toleration for maintenance=true:NoSchedule.',
            expectedOutput: 'pod/tolerated-pod created',
          },
          {
            command: 'kubectl get pod tolerated-pod -n atlas-lab-10 -o wide',
            platform: 'any',
            description: 'Confirm tolerated-pod schedules cleanly onto tainted node atlas-lab-worker2.',
            expectedOutput:
              'NAME            READY   STATUS    RESTARTS   AGE   IP           NODE                NOMINATED NODE   READINESS GATES\ntolerated-pod   1/1     Running   0          18s   10.244.2.2   atlas-lab-worker2   <none>           <none>',
          },
        ],
        hints: [
          'A toleration permits scheduling on tainted nodes; it does not mandate it. In tolerated-pod.yaml, combining nodeSelector with tolerations steers the Pod directly to atlas-lab-worker2.',
          'Notice that untolerated-pod remains in Pending phase indefinitely without crashing; the scheduler continuously retries placement as cluster state changes.',
        ],
        validationChecklist: [
          'Node atlas-lab-worker2 has taint maintenance=true:NoSchedule.',
          'untolerated-pod remains in Pending phase with a FailedScheduling event.',
          'tolerated-pod achieves STATUS Running on atlas-lab-worker2.',
        ],
        verificationCommands: [
          {
            command: 'kubectl get pods -n atlas-lab-10 -l app=untolerated-app',
            platform: 'any',
            description: 'Confirm untolerated-pod is Pending.',
            expectedOutput:
              'NAME              READY   STATUS    RESTARTS   AGE\nuntolerated-pod   0/1     Pending   0          1m',
          },
          {
            command: 'kubectl get pods -n atlas-lab-10 -l app=tolerated-app -o wide',
            platform: 'any',
            description: 'Confirm tolerated-pod is Running on atlas-lab-worker2.',
            expectedOutput:
              'NAME            READY   STATUS    RESTARTS   AGE   IP           NODE                NOMINATED NODE   READINESS GATES\ntolerated-pod   1/1     Running   0          1m    10.244.2.2   atlas-lab-worker2   <none>           <none>',
          },
        ],
      },
      {
        id: 'lab-10-task-3',
        title: 'Node Maintenance with cordon and uncordon',
        instructions:
          'Prepare atlas-lab-worker for simulated maintenance by cordoning it. Verify its status displays SchedulingDisabled. Deploy a 3-replica Deployment maintenance-workload. Observe that kube-scheduler distributes new replicas exclusively to uncordoned schedulable nodes (atlas-lab-worker2 once un-tainted or tolerated), completely avoiding atlas-lab-worker. Verify that existing Pods (pinned-pod, affinity-pod) remain Running on atlas-lab-worker. Finally, test uncordoning atlas-lab-worker to return it to the Ready scheduling pool.',
        commands: [
          {
            command: 'kubectl cordon atlas-lab-worker',
            platform: 'any',
            description: 'Mark atlas-lab-worker as unschedulable (spec.unschedulable: true).',
            expectedOutput: 'node/atlas-lab-worker cordoned',
          },
          {
            command: 'kubectl get nodes',
            platform: 'any',
            description: 'Confirm atlas-lab-worker reports Ready,SchedulingDisabled.',
            expectedOutput:
              'NAME                      STATUS                     ROLES           AGE   VERSION\natlas-lab-control-plane   Ready                      control-plane   30m   v1.3x.x\natlas-lab-worker          Ready,SchedulingDisabled   <none>          30m   v1.3x.x\natlas-lab-worker2         Ready                      <none>          30m   v1.3x.x',
          },
          {
            command: 'kubectl get pods -n atlas-lab-10 -o wide',
            platform: 'any',
            description: 'Verify existing Pods on atlas-lab-worker continue running without eviction.',
            expectedOutput:
              'pinned-pod     1/1   Running   0   5m   10.244.1.3   atlas-lab-worker\naffinity-pod   1/1   Running   0   5m   10.244.1.4   atlas-lab-worker',
          },
          {
            command: 'kubectl create deployment maintenance-workload --image=nginx:1.27-alpine --replicas=3 -n atlas-lab-10',
            platform: 'any',
            description: 'Create a 3-replica test Deployment to observe scheduling avoidance on the cordoned node.',
            expectedOutput: 'deployment.apps/maintenance-workload created',
          },
          {
            command: 'kubectl get pods -n atlas-lab-10 -l app=maintenance-workload -o wide',
            platform: 'any',
            description: 'Verify no new replicas were scheduled onto atlas-lab-worker.',
            expectedOutput: 'No maintenance-workload Pod is bound to atlas-lab-worker while cordoned.',
          },
          {
            command: 'kubectl uncordon atlas-lab-worker',
            platform: 'any',
            description: 'Restore atlas-lab-worker to the active scheduling pool.',
            expectedOutput: 'node/atlas-lab-worker uncordoned',
          },
          {
            command: 'kubectl get nodes atlas-lab-worker',
            platform: 'any',
            description: 'Verify atlas-lab-worker returns to Ready status without SchedulingDisabled.',
            expectedOutput:
              'NAME               STATUS   ROLES    AGE   VERSION\natlas-lab-worker   Ready    <none>   35m   v1.3x.x',
          },
        ],
        hints: [
          'kubectl cordon prevents new Pod scheduling but does NOT evict existing workloads. Use kubectl drain when you want to evict running Pods gracefully before maintenance.',
          'kubectl uncordon re-enables scheduling for future Pods, but it does not move or rebalance currently running Pods.',
        ],
        validationChecklist: [
          'kubectl cordon atlas-lab-worker reports node cordoned.',
          'kubectl get nodes shows Ready,SchedulingDisabled for atlas-lab-worker.',
          'Existing Pods on atlas-lab-worker continue running.',
          'No replicas of maintenance-workload schedule onto atlas-lab-worker while cordoned.',
          'kubectl uncordon atlas-lab-worker restores the node to Ready status.',
        ],
        verificationCommands: [
          {
            command: 'kubectl get nodes',
            platform: 'any',
            description: 'Verify all nodes in the cluster report Ready status.',
            expectedOutput:
              'NAME                      STATUS   ROLES           AGE   VERSION\natlas-lab-control-plane   Ready    control-plane   40m   v1.3x.x\natlas-lab-worker          Ready    <none>          40m   v1.3x.x\natlas-lab-worker2         Ready    <none>          40m   v1.3x.x',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-10-ts-untolerated-pending',
        symptom: 'Pod untolerated-pod remains in Pending phase indefinitely and never reaches Running.',
        likelyCause:
          'atlas-lab-worker2 carries the maintenance=true:NoSchedule taint, and untolerated-pod lacks a matching toleration.',
        diagnosticCommand: 'kubectl describe pod untolerated-pod -n atlas-lab-10',
        diagnosticSteps: [
          'Run kubectl describe pod untolerated-pod -n atlas-lab-10 and inspect the Events: section.',
          'Look for the FailedScheduling event: "0/3 nodes are available: 1 node(s) had untolerated taint {maintenance: true}..."',
          'Note that this is the expected behavior for Task 2 to demonstrate taint rejection.',
        ],
        resolution:
          'Add a matching toleration in the Pod manifest under spec.tolerations (as shown in tolerated-pod.yaml) to allow placement on tainted nodes.',
      },
      {
        id: 'lab-10-ts-label-missing',
        symptom: 'Pod pinned-pod or affinity-pod stays Pending with 0/3 nodes available: 3 node(s) didn\'t match Pod\'s node affinity/selector.',
        likelyCause:
          'The worker node atlas-lab-worker does not have the label workload=dedicated, or the label was applied to the wrong node.',
        diagnosticCommand: 'kubectl get nodes --show-labels',
        diagnosticSteps: [
          'Run kubectl get nodes --show-labels and check if workload=dedicated is present under LABELS for atlas-lab-worker.',
          'Verify there are no typos in the key or value.',
        ],
        resolution:
          'Apply the label explicitly using: kubectl label nodes atlas-lab-worker workload=dedicated --overwrite',
      },
      {
        id: 'lab-10-ts-node-cordoned-blocked',
        symptom: 'Workloads cannot schedule on atlas-lab-worker because the node shows SchedulingDisabled.',
        likelyCause:
          'atlas-lab-worker was cordoned during maintenance testing in Task 3 and has not been uncordoned.',
        diagnosticCommand: 'kubectl get nodes',
        diagnosticSteps: [
          'Run kubectl get nodes and inspect the STATUS column for SchedulingDisabled.',
        ],
        resolution:
          'Uncordon the node by running: kubectl uncordon atlas-lab-worker',
      },
      {
        id: 'lab-10-ts-wrong-namespace',
        symptom: 'Error from server (NotFound): pods "pinned-pod" not found.',
        likelyCause:
          'The kubectl command was executed without -n atlas-lab-10, so kubectl queried the default namespace.',
        diagnosticCommand: 'kubectl get pods -A',
        diagnosticSteps: [
          'Run kubectl get pods -A to view workloads across all namespaces.',
          'Verify the metadata.namespace in your applied manifest matches atlas-lab-10.',
        ],
        resolution:
          'Include -n atlas-lab-10 on every command targeting resources in this lab (for example: kubectl get pods -n atlas-lab-10 -o wide).',
      },
    ],
    cleanupInstructions:
      'Perform all four cleanup operations in sequence: remove the maintenance taint from atlas-lab-worker2, remove the workload label from atlas-lab-worker, ensure both worker nodes are uncordoned, and delete the atlas-lab-10 namespace.',
    cleanupWarning:
      'Leaving taints, labels, or cordoned states on your worker nodes will alter scheduling behavior for all subsequent labs. Complete all cleanup steps.',
    cleanupSteps: [
      {
        description: 'Remove the maintenance taint from atlas-lab-worker2',
        command: 'kubectl taint nodes atlas-lab-worker2 maintenance-',
        platform: 'any',
        effect: 'Removes the NoSchedule taint so worker2 accepts workloads normally',
      },
      {
        description: 'Remove the workload label from atlas-lab-worker',
        command: 'kubectl label nodes atlas-lab-worker workload-',
        platform: 'any',
        effect: 'Removes custom label workload=dedicated from atlas-lab-worker',
      },
      {
        description: 'Ensure atlas-lab-worker is uncordoned',
        command: 'kubectl uncordon atlas-lab-worker',
        platform: 'any',
        effect: 'Restores scheduling capability on atlas-lab-worker',
      },
      {
        description: 'Ensure atlas-lab-worker2 is uncordoned',
        command: 'kubectl uncordon atlas-lab-worker2',
        platform: 'any',
        effect: 'Restores scheduling capability on atlas-lab-worker2',
      },
      {
        description: 'Delete the atlas-lab-10 namespace and all workloads inside it',
        command: 'kubectl delete namespace atlas-lab-10',
        platform: 'any',
        effect: 'Permanently terminates all Pods and removes the atlas-lab-10 namespace',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'the-three-effects': theThreeEffects,
    'automatic-taints': automaticTaints,
  },
  labs: {
    'k8s-lab-10-scheduling-and-nodes': schedulingAndNodesLab,
  },
  simulations: {},
};
