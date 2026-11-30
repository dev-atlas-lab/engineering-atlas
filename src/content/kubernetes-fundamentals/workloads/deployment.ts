import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import { deploymentReplicaSetScene } from '../scenes';
import { deploymentScalingSimulation } from '../simulations';
import { renderDeploymentState } from '../simulation-views';
import { bindSimulation } from '../../../engines/lab/bind-simulation';

const deploymentOverReplicaSet: LessonBody = {
  learningObjectives: [
    'Explain the relationship between Deployment, ReplicaSet, and Pod',
    'Trace a scaling operation through the object hierarchy',
  ],
  sections: [
    {
      heading: 'Three tiers, one hierarchy',
      blocks: [
        {
          type: 'paragraph',
          text: 'A Deployment owns one or more ReplicaSets; each ReplicaSet owns zero or more Pods. In steady state, one Deployment has exactly one active ReplicaSet with the current Pod template, and the previous ReplicaSets (from earlier rollouts) exist with replicas: 0 for rollback. Scaling, updates, and rollbacks all flow through this hierarchy — the Deployment never creates Pods directly.',
        },
      ],
    },
    {
      heading: 'What happens when you change replicas',
      blocks: [
        {
          type: 'list',
          ordered: true,
          items: [
            'You run "kubectl scale deployment/web --replicas=5". That updates deployment.spec.replicas via the API Server.',
            'The Deployment controller sees the change on its watch. It updates the active ReplicaSet\'s spec.replicas to 5.',
            'The ReplicaSet controller sees that change. It creates (or deletes) Pods until its matching-Pod count is 5.',
            'The scheduler assigns the new Pods to nodes; the kubelets start them.',
            'Each component is watching; the chain happens in milliseconds end to end.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'You can edit deployment.spec.replicas via kubectl scale, kubectl edit, kubectl patch, or a GitOps apply of a new manifest. All four routes end up in the same place: a field value in etcd, with controllers reacting to it.',
        },
      ],
    },
  ],
  visualization: deploymentReplicaSetScene,
};

const rollingUpdates: LessonBody = {
  learningObjectives: [
    'Describe the rolling update strategy (maxSurge, maxUnavailable)',
    'Trace a rollout and a rollback through the Deployment hierarchy',
  ],
  sections: [
    {
      heading: 'Rolling update, one Pod at a time',
      blocks: [
        {
          type: 'paragraph',
          text: 'A rolling update replaces old Pods with new ones gradually. The Deployment controller creates a new ReplicaSet for the new Pod template and scales it up while scaling the old ReplicaSet down. Two settings control the pace: maxSurge (how many extra Pods can temporarily exist above spec.replicas) and maxUnavailable (how many Pods can be missing below spec.replicas during the rollout).',
        },
        {
          type: 'comparisonTable',
          headers: ['Setting', 'Default', 'Effect'],
          rows: [
            ['maxSurge', '25%', 'During a rollout, at most this many extra Pods exist above the replica target'],
            ['maxUnavailable', '25%', 'During a rollout, at most this many Pods are below the replica target'],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'With both at 25% and replicas=4, the rollout can run with 5 Pods temporarily (maxSurge) and 3 Pods at minimum (maxUnavailable). Setting maxUnavailable=0 is a common choice — a strict "never drop below spec.replicas" rollout, at the cost of needing capacity for the surge.',
        },
      ],
    },
    {
      heading: 'Rollback: just change the old ReplicaSet',
      blocks: [
        {
          type: 'paragraph',
          text: '"kubectl rollout undo deployment/web" does not restore the old Deployment manifest. It reactivates the previous ReplicaSet — scaling the new one down and the old one back up. That old ReplicaSet was sitting with replicas: 0 but its Pod template intact, waiting for exactly this.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'deployment-kc-1',
      type: 'single-choice',
      prompt: 'Why does a Deployment create a brand new ReplicaSet when you change the Pod template image, rather than editing the old ReplicaSet in place?',
      difficulty: 'intermediate',
      learningObjective: 'Trace a rollout and a rollback through the Deployment hierarchy',
      options: [
        { id: 'a', label: 'Keeping both ReplicaSets lets the Deployment roll out gradually and roll back instantly by re-scaling', correct: true, explanation: 'Correct. The old ReplicaSet is retained (at replicas=0 after rollout) specifically to enable rollback.' },
        { id: 'b', label: 'A ReplicaSet\'s template is immutable, so a new one is the only option', correct: false, explanation: 'ReplicaSet templates can technically be changed, but the Deployment controller does not change them — it creates a new one on purpose.' },
        { id: 'c', label: 'ReplicaSets have a size limit of one template over their lifetime', correct: false, explanation: 'There is no such limit; the pattern is a choice.' },
      ],
    },
  ],
};

const scalingLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '20 minutes',
  description:
    'Start a Deployment, scale it up and down, kill a Pod to see the ReplicaSet self-heal, and perform a rolling update to v2. Watch the Pod list react at each step.',
  learningObjectives: [
    'Observe a Deployment scaling via its ReplicaSet',
    'See self-healing happen automatically when a Pod fails',
    'Perform a rolling update and understand that it creates a new ReplicaSet',
  ],
  prerequisites: [{ type: 'knowledge', label: 'ReplicaSet concept', description: 'You should know what a ReplicaSet is before working through a Deployment.' }],
  content: {
    simulationId: 'deployment-scaling-simulator',
    instructions: [
      { id: 'step-1', label: 'Scale the Deployment', description: 'Advance one step to scale from the initial replica count to the configured target.' },
      { id: 'step-2', label: 'Kill a running Pod', description: 'Advance again (if enabled) to see one Pod fail and the ReplicaSet create a replacement without any human intervention.' },
      { id: 'step-3', label: 'Roll out to v2', description: 'Advance once more (if enabled) to perform a rolling update — every Pod ends up on the new image.' },
    ],
    parameters: [],
    validationRules: [
      {
        id: 'running-matches-desired',
        label: 'The number of running Pods equals the Deployment\'s desired replicas',
        check: (state) => {
          const s = state as { desiredReplicas: number; pods: { health: string }[] };
          return s.pods.filter((p) => p.health === 'running').length === s.desiredReplicas;
        },
      },
    ],
  },
};

const webDeploymentManifest = `apiVersion: v1
kind: Namespace
metadata:
  name: atlas-lab-05
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-app
  namespace: atlas-lab-05
  annotations:
    kubernetes.io/change-cause: "Initial deployment with nginx 1.26-alpine"
spec:
  replicas: 3
  revisionHistoryLimit: 5
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: web-app
  template:
    metadata:
      labels:
        app: web-app
    spec:
      containers:
        - name: nginx
          image: nginx:1.26-alpine
          ports:
            - containerPort: 80
`;

const deploymentsAndReplicaSetsLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '40 minutes',
  description:
    'Deploy a multi-replica application, inspect how Deployments manage ReplicaSets and reconcile deleted Pods, execute a zero-downtime rolling update, observe maxSurge and maxUnavailable protection during a broken image rollout, and roll back to a healthy revision.',
  learningObjectives: [
    'Observe how a Deployment owns ReplicaSets and how ReplicaSets reconcile deleted Pods.',
    'Perform a zero-downtime rolling update, inspect rollout history, and trigger a rollback after a faulty image update.',
    'Scale replicas declaratively and observe maxSurge / maxUnavailable behavior.',
  ],
  prerequisites: [
    {
      type: 'knowledge',
      id: 'k8s-lab-04-yaml-manifests',
      label: 'Lab 4: YAML Manifests',
      description: 'Comfort authoring and applying multi-resource YAML manifests with kubectl apply.',
    },
    {
      type: 'concept',
      id: 'replicaset',
      label: 'ReplicaSets',
      description: 'Understanding how a ReplicaSet maintains a desired Pod count via label selectors and ownerReferences.',
    },
    {
      type: 'concept',
      id: 'deployment',
      label: 'Deployments',
      description: 'Understanding the three-tier hierarchy: Deployment -> ReplicaSet -> Pod.',
    },
    {
      type: 'concept',
      id: 'rolling-updates',
      label: 'Rolling Updates',
      description: 'Understanding how maxSurge and maxUnavailable govern Pod replacement velocity and availability.',
    },
    {
      type: 'concept',
      id: 'rollback',
      label: 'Rollbacks',
      description: 'Understanding how retained ReplicaSet revisions allow rapid rollback to a previous Pod template.',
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
        filename: 'web-deployment.yaml',
        language: 'yaml',
        description:
          'Multi-document manifest creating namespace atlas-lab-05 and a 3-replica Deployment named web-app running nginx:1.26-alpine with maxSurge: 1 and maxUnavailable: 0.',
        content: webDeploymentManifest,
      },
    ],
    tasks: [
      {
        id: 'lab-05-task-1',
        title: 'Apply the Deployment, Inspect Hierarchy, and Observe Self-Healing',
        instructions:
          'Confirm your active kubeconfig context targets your local cluster, save web-deployment.yaml to your working directory and apply it. Inspect the Deployment, ReplicaSet, and Pod hierarchy inside atlas-lab-05, then delete the running Pods matching app=web-app to watch the ReplicaSet immediately create replacements.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            description: 'Confirm your active context points to your local Kubernetes cluster (for example kind-atlas-lab or minikube).',
            expectedOutput: 'kind-atlas-lab',
          },
          {
            command: 'kubectl apply -f web-deployment.yaml',
            platform: 'any',
            description: 'Create namespace atlas-lab-05 and the 3-replica web-app Deployment.',
            expectedOutput:
              'namespace/atlas-lab-05 created\ndeployment.apps/web-app created',
          },
          {
            command: 'kubectl get deploy,rs,pods -n atlas-lab-05',
            platform: 'any',
            description: 'View the Deployment, its owned ReplicaSet (named web-app-<pod-template-hash>), and the 3 Pods.',
            expectedOutput:
              'NAME                      READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/web-app   3/3     3            3           20s\n\nNAME                                 DESIRED   CURRENT   READY   AGE\nreplicaset.apps/web-app-6b7f8c9d4f   3         3         3       20s\n\nNAME                           READY   STATUS    RESTARTS   AGE\npod/web-app-6b7f8c9d4f-abc12   1/1     Running   0          20s\npod/web-app-6b7f8c9d4f-def34   1/1     Running   0          20s\npod/web-app-6b7f8c9d4f-ghi56   1/1     Running   0          20s',
          },
          {
            command: 'kubectl delete pod -n atlas-lab-05 -l app=web-app',
            platform: 'any',
            description: 'Delete the Pods managed by the ReplicaSet to trigger reconciliation.',
            expectedOutput:
              'pod "web-app-6b7f8c9d4f-abc12" deleted\npod "web-app-6b7f8c9d4f-def34" deleted\npod "web-app-6b7f8c9d4f-ghi56" deleted',
          },
          {
            command: 'kubectl get pods -n atlas-lab-05',
            platform: 'any',
            description: 'Observe that the ReplicaSet controller immediately created 3 replacement Pods with new suffixes.',
            expectedOutput:
              'NAME                           READY   STATUS    RESTARTS   AGE\npod/web-app-6b7f8c9d4f-jkl78   1/1     Running   0          5s\npod/web-app-6b7f8c9d4f-mno90   1/1     Running   0          5s\npod/web-app-6b7f8c9d4f-pqr12   1/1     Running   0          5s',
          },
        ],
        hints: [
          'Notice how each Pod name is prefixed with the ReplicaSet name (web-app-<hash>-<random>), showing the Deployment -> ReplicaSet -> Pod ownership chain.',
          'You can also delete a single Pod by name (kubectl delete pod <pod-name> -n atlas-lab-05) and watch only that one missing replica get replaced.',
        ],
        validationChecklist: [
          'kubectl get deploy,rs,pods -n atlas-lab-05 shows 1 Deployment, 1 ReplicaSet with DESIRED 3, and 3 Running Pods.',
          'After deleting Pods matching app=web-app, kubectl get pods -n atlas-lab-05 shows 3 newly created Pods with recent AGE values.',
        ],
      },
      {
        id: 'lab-05-task-2',
        title: 'Scale Replicas and Perform a Rolling Update to nginx:1.27-alpine',
        instructions:
          'Scale web-app to 4 replicas, then trigger a rolling update from nginx:1.26-alpine to nginx:1.27-alpine. Record the revision change cause using the kubernetes.io/change-cause annotation (note: the legacy --record flag was deprecated and removed in modern kubectl, so annotating kubernetes.io/change-cause is the standard way to populate CHANGE-CAUSE in rollout history). Watch the rollout complete and inspect the old and new ReplicaSets.',
        commands: [
          {
            command: 'kubectl scale deployment/web-app -n atlas-lab-05 --replicas=4',
            platform: 'any',
            description: 'Scale the Deployment target replica count from 3 to 4.',
            expectedOutput: 'deployment.apps/web-app scaled',
          },
          {
            command: 'kubectl set image deployment/web-app -n atlas-lab-05 nginx=nginx:1.27-alpine',
            platform: 'any',
            description: 'Update the nginx container image in the Pod template to nginx:1.27-alpine.',
            expectedOutput: 'deployment.apps/web-app image updated',
          },
          {
            command:
              'kubectl annotate deployment/web-app -n atlas-lab-05 kubernetes.io/change-cause="Update nginx to 1.27-alpine" --overwrite',
            platform: 'any',
            description:
              'Set the kubernetes.io/change-cause annotation on the Deployment (replaces the removed --record flag).',
            expectedOutput: 'deployment.apps/web-app annotated',
          },
          {
            command: 'kubectl rollout status deployment/web-app -n atlas-lab-05',
            platform: 'any',
            description: 'Monitor the rolling update as the new ReplicaSet scales up and the old ReplicaSet scales down.',
            expectedOutput: 'deployment "web-app" successfully rolled out',
          },
          {
            command: 'kubectl get rs -n atlas-lab-05 -o wide',
            platform: 'any',
            description: 'Inspect both ReplicaSets: the active revision at 4 replicas and the previous revision retained at 0 replicas.',
            expectedOutput:
              'NAME                 DESIRED   CURRENT   READY   AGE   CONTAINERS   IMAGES\nweb-app-6b7f8c9d4f   0         0         0       3m    nginx        nginx:1.26-alpine\nweb-app-7c8d9e1f2a   4         4         4       45s   nginx        nginx:1.27-alpine',
          },
        ],
        hints: [
          'If you edit web-deployment.yaml directly instead of running kubectl scale and kubectl set image, be sure to set both replicas: 4 and image: nginx:1.27-alpine before running kubectl apply -f web-deployment.yaml so the replica count stays at 4 for Tasks 3–4 (otherwise re-applying the starter file with replicas: 3 would scale the Deployment back down to 3).',
          'Notice that scaling replicas to 4 did not create a new ReplicaSet — only changing spec.template (the container image) created a second ReplicaSet.',
        ],
        validationChecklist: [
          'kubectl rollout status deployment/web-app -n atlas-lab-05 reports that web-app rolled out.',
          'kubectl get rs -n atlas-lab-05 -o wide shows the nginx:1.27-alpine ReplicaSet at DESIRED 4 and the nginx:1.26-alpine ReplicaSet retained at DESIRED 0.',
        ],
      },
      {
        id: 'lab-05-task-3',
        title: 'Simulate a Faulty Image Update and Observe maxSurge / maxUnavailable Protection',
        instructions:
          'Trigger an update to a nonexistent image tag (nginx:1.99-nonexistent) and record a change-cause annotation. Inspect the ReplicaSets and Pods to observe how maxUnavailable: 0 and maxSurge: 1 keep all 4 healthy nginx:1.27-alpine Pods running while the single surge Pod on the new ReplicaSet stalls in ErrImagePull / ImagePullBackOff.',
        commands: [
          {
            command: 'kubectl set image deployment/web-app -n atlas-lab-05 nginx=nginx:1.99-nonexistent',
            platform: 'any',
            description: 'Attempt to roll out a nonexistent container image tag.',
            expectedOutput: 'deployment.apps/web-app image updated',
          },
          {
            command:
              'kubectl annotate deployment/web-app -n atlas-lab-05 kubernetes.io/change-cause="Faulty update to nginx:1.99-nonexistent" --overwrite',
            platform: 'any',
            description: 'Annotate the change cause for the faulty revision.',
            expectedOutput: 'deployment.apps/web-app annotated',
          },
          {
            command: 'kubectl get deploy,rs,pods -n atlas-lab-05',
            platform: 'any',
            description:
              'Observe that 4/4 existing Pods remain AVAILABLE and Running while 1 extra surge Pod (4 + maxSurge 1 = 5 total Pods) fails to pull the image.',
            expectedOutput:
              'NAME                      READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/web-app   4/4     1            4           5m\n\nNAME                                 DESIRED   CURRENT   READY   AGE\nreplicaset.apps/web-app-6b7f8c9d4f   0         0         0       5m\nreplicaset.apps/web-app-7c8d9e1f2a   4         4         4       2m\nreplicaset.apps/web-app-9f1e2d3c4b   1         1         0       20s\n\nNAME                           READY   STATUS             RESTARTS   AGE\npod/web-app-7c8d9e1f2a-111aa   1/1     Running            0          2m\npod/web-app-7c8d9e1f2a-222bb   1/1     Running            0          2m\npod/web-app-7c8d9e1f2a-333cc   1/1     Running            0          2m\npod/web-app-7c8d9e1f2a-444dd   1/1     Running            0          2m\npod/web-app-9f1e2d3c4b-555ee   0/1     ImagePullBackOff   0          20s',
          },
        ],
        hints: [
          'Because maxUnavailable is set to 0, the Deployment controller refuses to scale down the nginx:1.27-alpine ReplicaSet below 4 until the surge Pod on the new ReplicaSet becomes Ready.',
          'Because maxSurge is 1, only 1 extra Pod (total 5 Pods) is created for the new ReplicaSet while waiting for it to become Ready.',
        ],
        validationChecklist: [
          'kubectl get deploy web-app -n atlas-lab-05 shows READY 4/4, UP-TO-DATE 1, and AVAILABLE 4.',
          'kubectl get pods -n atlas-lab-05 shows 4 Running Pods from the previous ReplicaSet and 1 Pod in ErrImagePull or ImagePullBackOff from the new ReplicaSet.',
        ],
      },
      {
        id: 'lab-05-task-4',
        title: 'Inspect Rollout History and Roll Back to the Healthy Revision',
        instructions:
          'Check the Deployment rollout history to see the recorded revisions and their CHANGE-CAUSE annotations, undo the faulty rollout with kubectl rollout undo, and confirm that all 4 replicas return to Running on the healthy nginx:1.27-alpine ReplicaSet.',
        commands: [
          {
            command: 'kubectl rollout history deployment/web-app -n atlas-lab-05',
            platform: 'any',
            description: 'List all recorded revisions of web-app and their change-cause annotations.',
            expectedOutput:
              'deployment.apps/web-app \nREVISION  CHANGE-CAUSE\n1         Initial deployment with nginx 1.26-alpine\n2         Update nginx to 1.27-alpine\n3         Faulty update to nginx:1.99-nonexistent',
          },
          {
            command: 'kubectl rollout undo deployment/web-app -n atlas-lab-05',
            platform: 'any',
            description: 'Roll back the Deployment to the previous revision (nginx:1.27-alpine).',
            expectedOutput: 'deployment.apps/web-app rolled back',
          },
          {
            command: 'kubectl rollout status deployment/web-app -n atlas-lab-05',
            platform: 'any',
            description: 'Confirm the rollback finishes and the faulty surge Pod is terminated.',
            expectedOutput: 'deployment "web-app" successfully rolled out',
          },
          {
            command: 'kubectl get rs,pods -n atlas-lab-05 -o wide',
            platform: 'any',
            description: 'Confirm the faulty ReplicaSet is scaled down to 0 and all 4 Running Pods use nginx:1.27-alpine.',
            expectedOutput:
              'NAME                                 DESIRED   CURRENT   READY   AGE   CONTAINERS   IMAGES\nreplicaset.apps/web-app-6b7f8c9d4f   0         0         0       7m    nginx        nginx:1.26-alpine\nreplicaset.apps/web-app-7c8d9e1f2a   4         4         4       4m    nginx        nginx:1.27-alpine\nreplicaset.apps/web-app-9f1e2d3c4b   0         0         0       2m    nginx        nginx:1.99-nonexistent',
          },
        ],
        hints: [
          'Notice in kubectl rollout history after the rollback that revision 2 is promoted to revision 4 when reactivated.',
          'You can also roll back to a specific revision number using --to-revision=<number> (for example, --to-revision=1 to revert to nginx:1.26-alpine).',
        ],
        validationChecklist: [
          'kubectl rollout history deployment/web-app -n atlas-lab-05 lists the revisions with their CHANGE-CAUSE messages.',
          'After kubectl rollout undo, the faulty ImagePullBackOff Pod is terminated and all 4 Pods are Running on nginx:1.27-alpine.',
        ],
        verificationCommands: [
          {
            command: 'kubectl get deploy,rs,pods -n atlas-lab-05',
            platform: 'any',
            description: 'Verify web-app shows READY 4/4, only the healthy nginx:1.27-alpine ReplicaSet holds 4 desired/ready replicas, and all 4 Pods are Running.',
            expectedOutput:
              'NAME                      READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/web-app   4/4     4            4           7m\n\nNAME                                 DESIRED   CURRENT   READY   AGE\nreplicaset.apps/web-app-6b7f8c9d4f   0         0         0       7m\nreplicaset.apps/web-app-7c8d9e1f2a   4         4         4       4m\nreplicaset.apps/web-app-9f1e2d3c4b   0         0         0       2m',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-05-ts-selector-mismatch',
        symptom:
          'The Deployment "web-app" is invalid: spec.template.metadata.labels: Invalid value: ...: `selector` does not match template `labels`',
        likelyCause:
          'spec.selector.matchLabels in the Deployment manifest does not match spec.template.metadata.labels, or spec.selector was modified after initial creation (spec.selector is immutable on apps/v1 Deployments).',
        diagnosticCommand: 'kubectl get deployment web-app -n atlas-lab-05 -o yaml',
        resolution:
          'Ensure spec.selector.matchLabels and spec.template.metadata.labels both contain app: web-app. If you changed spec.selector on an existing Deployment, delete the Deployment first and re-apply web-deployment.yaml.',
      },
      {
        id: 'lab-05-ts-rollout-stalled',
        symptom:
          'Waiting for deployment "web-app" rollout to finish: 1 out of 4 new replicas have been updated...',
        likelyCause:
          'The active rollout targets an image that cannot be pulled (such as nginx:1.99-nonexistent in Task 3), so the surge Pod stays in ErrImagePull / ImagePullBackOff and maxUnavailable: 0 prevents further progress.',
        diagnosticCommand: 'kubectl describe pods -n atlas-lab-05 -l app=web-app',
        resolution:
          'Press Ctrl+C to exit kubectl rollout status if it is blocking your terminal, then run kubectl rollout undo deployment/web-app -n atlas-lab-05 to revert to the last working ReplicaSet.',
      },
      {
        id: 'lab-05-ts-empty-change-cause',
        symptom: 'kubectl rollout history shows <none> under the CHANGE-CAUSE column',
        likelyCause:
          'The kubernetes.io/change-cause annotation was not set on the Deployment metadata when the revision was created or updated.',
        diagnosticCommand:
          'kubectl get deployment web-app -n atlas-lab-05 -o jsonpath="{.metadata.annotations}"',
        resolution:
          'Run kubectl annotate deployment/web-app -n atlas-lab-05 kubernetes.io/change-cause="Your description" --overwrite after updating the Deployment template.',
      },
    ],
    cleanupInstructions:
      'Delete the atlas-lab-05 Namespace to clean up the Deployment, all retained ReplicaSets, and all Pods created in this lab.',
    cleanupWarning:
      'Deleting namespace atlas-lab-05 permanently removes the web-app Deployment, its ReplicaSet revision history, and all running Pods inside that Namespace.',
    cleanupSteps: [
      {
        description: 'Delete the atlas-lab-05 namespace and all Deployment/ReplicaSet/Pod resources',
        command: 'kubectl delete namespace atlas-lab-05',
        platform: 'any',
        effect: 'Deletes namespace atlas-lab-05 and all owned Deployments, ReplicaSets, and Pods',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'deployment-over-replicaset': deploymentOverReplicaSet,
    'rolling-updates-and-rollbacks': rollingUpdates,
  },
  labs: {
    'deployment-scaling-simulator': scalingLab,
    'k8s-lab-05-deployments-and-replicasets': deploymentsAndReplicaSetsLab,
  },
  simulations: {
    'deployment-scaling-simulator': bindSimulation(deploymentScalingSimulation, renderDeploymentState),
  },
};
