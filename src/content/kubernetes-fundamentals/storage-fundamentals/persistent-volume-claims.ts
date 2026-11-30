import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import { binderSimulation } from '../storage-simulations';
import { renderBindingState } from '../storage-simulation-views';
import { bindSimulation } from '../../../engines/lab/bind-simulation';

const whatAPvcIs: LessonBody = {
  learningObjectives: [
    'Describe a PVC as a request, not an allocation',
    'Enumerate the PVC fields that drive matching',
  ],
  sections: [
    {
      heading: 'A PVC is what the application asks for',
      blocks: [
        {
          type: 'paragraph',
          text: 'A PersistentVolumeClaim is a namespaced object declaring what the application needs: capacity, access modes, a StorageClass. It does not describe where the storage comes from. The control plane (static matching) or the external provisioner (dynamic) is responsible for producing a PV that satisfies the claim.',
        },
        {
          type: 'code',
          language: 'yaml',
          code: `apiVersion: v1
kind: PersistentVolumeClaim
metadata: { name: db-data, namespace: team-a }
spec:
  storageClassName: fast
  accessModes: [ReadWriteOnce]
  resources:
    requests: { storage: 10Gi }`,
        },
        {
          type: 'list',
          items: [
            'storageClassName — if set, only PVs of this class are considered. If omitted, cluster behavior depends on whether a default StorageClass exists.',
            'accessModes — what access modes the claim needs (a subset of what any matching PV supports).',
            'resources.requests.storage — minimum capacity. Matching PVs must be at least this size.',
            'volumeMode — Filesystem or Block.',
            'selector — a label selector to pick a specific PV. Rarely used; most workloads let the class-and-size matching decide.',
          ],
        },
      ],
    },
    {
      heading: 'What happens after apply',
      blocks: [
        {
          type: 'list',
          ordered: true,
          items: [
            'API Server stores the PVC in Pending state.',
            'The PV controller searches for a matching Available PV (static path).',
            'If nothing matches and the PVC\'s class names a provisioner, the external-provisioner creates a PV (dynamic path).',
            'Once a PV is matched or created, both sides are bound — PVC.status.phase = Bound and PV.status.phase = Bound.',
            'A Pod can reference the PVC; the kubelet mounts the backing storage per the PV\'s CSI driver.',
          ],
        },
      ],
    },
  ],
};

const pvcPendingReasons: LessonBody = {
  learningObjectives: ['List the distinct reasons a PVC stays Pending'],
  sections: [
    {
      heading: 'Pending is not one state',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Reason', 'What happened', 'Fix'],
          rows: [
            ['No StorageClass named AND no default exists', 'Static matching finds no PV; nothing to provision', 'Set storageClassName or create a matching PV'],
            ['StorageClass does not exist', 'Provisioner can\'t be identified', 'Create the class or fix the name'],
            ['Dynamic provisioner is unhealthy / missing credentials', 'CSI provisioner can\'t create a volume', 'Check external-provisioner Pod logs and IAM'],
            ['volumeBindingMode: WaitForFirstConsumer', 'By design — Pending until a Pod references this claim', 'Not an error; create the Pod'],
            ['Topology conflict', 'Storage can only exist in zones where the Pod cannot be scheduled', 'Switch to WaitForFirstConsumer or relax Pod nodeSelector'],
            ['Capacity exhausted on the storage backend', 'CSI returns ResourceExhausted', 'Free capacity or move to a different storage pool'],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Every one of these surfaces a distinct message in `kubectl describe pvc` Events. Reading events before guessing is almost always the fastest path.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'pvc-kc-1',
      type: 'single-choice',
      prompt: 'A PVC with storageClassName: standard-wfc stays Pending. kubectl describe shows no error — just that the volume will be bound when the first consumer is scheduled. What is happening?',
      difficulty: 'intermediate',
      learningObjective: 'List the distinct reasons a PVC stays Pending',
      options: [
        { id: 'a', label: 'The StorageClass is WaitForFirstConsumer; provisioning is deferred until a Pod references the claim', correct: true, explanation: 'Correct — this is intended behavior, not a failure.' },
        { id: 'b', label: 'The dynamic provisioner is broken', correct: false, explanation: 'A broken provisioner surfaces an error event; "waiting for first consumer" is distinct.' },
        { id: 'c', label: 'Capacity on the cloud backend is exhausted', correct: false, explanation: 'Exhaustion surfaces ProvisioningFailed; waiting-for-consumer is silent and intentional.' },
      ],
    },
  ],
};

const binderLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '15 minutes',
  description:
    'Walk through PV/PVC matching by hand. Change claim size, class, and access mode and see when it binds and when it stays Pending.',
  learningObjectives: [
    'See class, capacity, and access-mode matching in action',
    'Diagnose a Pending PVC from the exact matching step that failed',
  ],
  prerequisites: [
    { type: 'knowledge', label: 'PV and PVC shapes', description: 'Know the fields on each object.' },
  ],
  content: {
    simulationId: 'pv-pvc-binder-simulator',
    instructions: [
      { id: 'step-1', label: 'Baseline bind', description: 'class=fast, 10 GiB, RWO. Should bind to pv-fast-20 (tightest fit).' },
      { id: 'step-2', label: 'Oversize request', description: 'Bump to 80 GiB in class=fast. No class-fast PV has 80 GiB — Pending with a capacity reason.' },
      { id: 'step-3', label: 'Wrong class', description: 'Switch class to archive. No PV has that class — Pending with a class reason.' },
      { id: 'step-4', label: 'RWX request', description: 'class=shared, RWX, 50 GiB. Binds to the shared RWX PV.' },
      { id: 'step-5', label: 'Empty inventory', description: 'Switch scenario to "No shared PV". RWX claim becomes Pending — no PV supports the mode.' },
    ],
    parameters: [],
    validationRules: [
      {
        id: 'bound-or-pending-with-reason',
        label: 'A claim is either Bound or Pending with an explicit reason',
        check: (state) => {
          const s = state as { pvcs: { status: string; reason: string | null }[] };
          const c = s.pvcs[0];
          return !!c && (c.status === 'Bound' || !!c.reason);
        },
      },
    ],
  },
};

const appPvcManifest = `apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: app-data-pvc
  namespace: atlas-lab-08
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 100Mi
  storageClassName: standard`;

const writerPodManifest = `apiVersion: v1
kind: Pod
metadata:
  name: storage-writer
  namespace: atlas-lab-08
  labels:
    app: storage-demo
    role: writer
spec:
  containers:
    - name: writer
      image: busybox:1.36.1
      command:
        - sh
        - -c
        - |
          echo "Storage lab write at $(date -u)" >> /data/state.txt
          echo "Written successfully to /data/state.txt"
          sleep 3600
      volumeMounts:
        - name: data-volume
          mountPath: /data
  volumes:
    - name: data-volume
      persistentVolumeClaim:
        claimName: app-data-pvc`;

const readerPodManifest = `apiVersion: v1
kind: Pod
metadata:
  name: storage-reader
  namespace: atlas-lab-08
  labels:
    app: storage-demo
    role: reader
spec:
  containers:
    - name: reader
      image: busybox:1.36.1
      command:
        - sh
        - -c
        - |
          echo "Reading state from /data/state.txt:"
          cat /data/state.txt
          sleep 3600
      volumeMounts:
        - name: data-volume
          mountPath: /data
  volumes:
    - name: data-volume
      persistentVolumeClaim:
        claimName: app-data-pvc`;

const invalidScPvcManifest = `apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: invalid-sc-pvc
  namespace: atlas-lab-08
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 50Mi
  storageClassName: nonexistent-class`;

const k8sLab08StoragePvPvcSc: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '25 minutes',
  description:
    'Explore Kubernetes dynamic storage provisioning. Inspect cluster StorageClasses, deploy a PersistentVolumeClaim, observe the Pending phase under WaitForFirstConsumer binding mode, attach a writer Pod to dynamically trigger PV provisioning and write persistent state, verify data survival across Pod deletion with a reader Pod, and diagnose a failed claim with an invalid StorageClass.',
  learningObjectives: [
    'Inspect StorageClasses and analyze the volumeBindingMode (WaitForFirstConsumer vs Immediate) controlling PV provisioning.',
    'Deploy a PersistentVolumeClaim requesting dynamic storage and trace its lifecycle from Pending to Bound upon consumer Pod scheduling.',
    'Verify data persistence by writing state from one Pod, deleting it, and mounting the surviving volume to a second reader Pod.',
    'Diagnose and troubleshoot PVC binding failures caused by missing or invalid StorageClasses using kubectl describe and event logs.',
  ],
  prerequisites: [
    {
      type: 'knowledge',
      id: 'k8s-lab-02-kubectl-fundamentals',
      label: 'Lab 2: kubectl Fundamentals',
      description: 'Familiarity with kubectl contexts, resource queries, and basic output formatting.',
    },
    {
      type: 'concept',
      id: 'persistent-volumes',
      label: 'Persistent Volumes (PV)',
      description: 'Understanding cluster-level storage resources decoupled from Pods.',
    },
    {
      type: 'concept',
      id: 'persistent-volume-claims',
      label: 'Persistent Volume Claims (PVC)',
      description: 'Understanding claim semantics, requests, and access modes.',
    },
    {
      type: 'concept',
      id: 'storageclass',
      label: 'StorageClass',
      description: 'Understanding dynamic volume provisioners, parameters, and binding modes.',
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
        filename: 'app-pvc.yaml',
        language: 'yaml',
        description:
          'PersistentVolumeClaim requesting 100Mi with ReadWriteOnce access mode and standard StorageClass in namespace atlas-lab-08.',
        content: appPvcManifest,
      },
      {
        filename: 'writer-pod.yaml',
        language: 'yaml',
        description:
          'Pod mounting app-data-pvc at /data using busybox:1.36.1 and appending timestamped data to /data/state.txt.',
        content: writerPodManifest,
      },
      {
        filename: 'reader-pod.yaml',
        language: 'yaml',
        description:
          'Pod mounting the same app-data-pvc at /data using busybox:1.36.1 to verify surviving state across Pod lifecycle.',
        content: readerPodManifest,
      },
      {
        filename: 'invalid-sc-pvc.yaml',
        language: 'yaml',
        description:
          'Misconfigured PersistentVolumeClaim referencing nonexistent-class to demonstrate FailedBinding event diagnostics.',
        content: invalidScPvcManifest,
      },
    ],
    tasks: [
      {
        id: 'lab-08-task-1',
        title: 'Inspect StorageClasses, Create Namespace, and Submit PVC',
        instructions:
          'Query your cluster for configured StorageClasses to identify the default dynamic provisioner and binding mode. Next, create the isolated namespace atlas-lab-08, apply app-pvc.yaml, observe that the PVC enters Pending status, and inspect describe output to see WaitForFirstConsumer deferral.',
        commands: [
          {
            command: 'kubectl get storageclass',
            platform: 'any',
            description: 'List available StorageClasses in the cluster to identify the default provisioner.',
            expectedOutput:
              'NAME                 PROVISIONER                RECLAIMPOLICY   VOLUMEBINDINGMODE      ALLOWVOLUMEEXPANSION   AGE\nstandard (default)   rancher.io/local-path      Delete          WaitForFirstConsumer   false                  10d',
          },
          {
            command: 'kubectl get storageclass standard -o yaml',
            platform: 'any',
            description: 'Inspect full YAML specification of the standard StorageClass, specifically volumeBindingMode and provisioner.',
            expectedOutput:
              'apiVersion: storage.k8s.io/v1\nkind: StorageClass\nmetadata:\n  name: standard\nprovisioner: rancher.io/local-path\nreclaimPolicy: Delete\nvolumeBindingMode: WaitForFirstConsumer',
            platformVariants: {
              bash: 'kubectl get storageclass standard -o yaml',
              powershell: 'kubectl get storageclass standard -o yaml',
            },
          },
          {
            command: 'kubectl create namespace atlas-lab-08',
            platform: 'any',
            description: 'Create dedicated namespace atlas-lab-08 for storage isolation.',
            expectedOutput: 'namespace/atlas-lab-08 created',
          },
          {
            command: 'kubectl apply -f app-pvc.yaml',
            platform: 'any',
            description: 'Create the app-data-pvc claim requesting 100Mi with ReadWriteOnce access mode.',
            expectedOutput: 'persistentvolumeclaim/app-data-pvc created',
          },
          {
            command: 'kubectl get pvc -n atlas-lab-08',
            platform: 'any',
            description: 'View the PVC status immediately after creation. Note that it is in Pending status.',
            expectedOutput:
              'NAME           STATUS    VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   AGE\napp-data-pvc   Pending                                         standard       10s',
          },
          {
            command: 'kubectl describe pvc app-data-pvc -n atlas-lab-08',
            platform: 'any',
            description: 'Examine PVC details and events to observe WaitForFirstConsumer behavior.',
            expectedOutput:
              'Name:          app-data-pvc\nNamespace:     atlas-lab-08\nStorageClass:  standard\nStatus:        Pending\n...\nEvents:\n  Type    Reason                Age   From                         Message\n  ----    ------                ----  ----                         -------\n  Normal  WaitForFirstConsumer  15s   persistentvolume-controller  waiting for first consumer to be created before binding',
          },
        ],
        hints: [
          'In local clusters like kind or minikube, standard is typically the default StorageClass. If your cluster uses a different class name (such as local-path or gp2), update storageClassName in app-pvc.yaml.',
          'Pending with WaitForFirstConsumer is NOT an error. It indicates the storage provisioner is waiting for a Pod to be scheduled so it can place the storage in the node/zone where the Pod actually runs.',
        ],
        validationChecklist: [
          'kubectl get storageclass displays at least one active StorageClass with volumeBindingMode: WaitForFirstConsumer.',
          'Namespace atlas-lab-08 is created.',
          'kubectl get pvc -n atlas-lab-08 shows app-data-pvc in Pending status.',
          'kubectl describe pvc app-data-pvc -n atlas-lab-08 records the WaitForFirstConsumer event.',
        ],
        verificationCommands: [
          {
            command: 'kubectl get pvc app-data-pvc -n atlas-lab-08 -o jsonpath="{.status.phase}"',
            platform: 'any',
            description: 'Check initial status phase of app-data-pvc.',
            expectedOutput: 'Pending',
          },
        ],
      },
      {
        id: 'lab-08-task-2',
        title: 'Deploy Writer Pod, Observe Binding, and Verify Persistence with Reader Pod',
        instructions:
          'Deploy writer-pod.yaml to schedule storage-writer. As soon as the scheduler selects a node, observe the PVC transition from Pending to Bound and inspect the newly created PV. Next, write data inside storage-writer, delete the Pod, deploy storage-reader, and verify that the data survived Pod deletion.',
        commands: [
          {
            command: 'kubectl apply -f writer-pod.yaml',
            platform: 'any',
            description: 'Deploy storage-writer mounting app-data-pvc at /data.',
            expectedOutput: 'pod/storage-writer created',
          },
          {
            command: 'kubectl wait --for=condition=Ready pod/storage-writer -n atlas-lab-08 --timeout=60s',
            platform: 'any',
            description: 'Wait for storage-writer to reach Ready state.',
            expectedOutput: 'pod/storage-writer condition met',
          },
          {
            command: 'kubectl get pvc app-data-pvc -n atlas-lab-08',
            platform: 'any',
            description: 'Verify that app-data-pvc is now Bound to a dynamically provisioned PV.',
            expectedOutput:
              'NAME           STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   AGE\napp-data-pvc   Bound    pvc-8f2c3d4e-1234-5678-9abc-def012345678   100Mi      RWO            standard       1m',
          },
          {
            command: 'kubectl get pv',
            platform: 'any',
            description: 'List cluster PersistentVolumes to see the dynamic PV created by the provisioner.',
            expectedOutput:
              'NAME                                       CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS   CLAIM                        STORAGECLASS   REASON   AGE\npvc-8f2c3d4e-1234-5678-9abc-def012345678   100Mi      RWO            Delete           Bound    atlas-lab-08/app-data-pvc    standard                45s',
          },
          {
            command: 'kubectl logs storage-writer -n atlas-lab-08',
            platform: 'any',
            description: 'Check writer Pod startup logs.',
            expectedOutput: 'Written successfully to /data/state.txt',
          },
          {
            command: 'kubectl exec storage-writer -n atlas-lab-08 -- cat /data/state.txt',
            platform: 'any',
            description: 'Read initial timestamp written by the container script.',
            expectedOutput: 'Storage lab write at ...',
          },
          {
            command: 'kubectl exec storage-writer -n atlas-lab-08 -- sh -c "echo \\"manual-checkpoint-2\\" >> /data/state.txt"',
            platform: 'any',
            description: 'Append a second line of state data to test persistent file mutation.',
            platformVariants: {
              bash: 'kubectl exec storage-writer -n atlas-lab-08 -- sh -c "echo \\"manual-checkpoint-2\\" >> /data/state.txt"',
              powershell: 'kubectl exec storage-writer -n atlas-lab-08 -- sh -c "echo \\"manual-checkpoint-2\\" >> /data/state.txt"',
            },
          },
          {
            command: 'kubectl delete pod storage-writer -n atlas-lab-08',
            platform: 'any',
            description: 'Delete writer Pod to demonstrate that volume and PVC lifecycle outlives the Pod.',
            expectedOutput: 'pod "storage-writer" deleted',
          },
          {
            command: 'kubectl get pvc app-data-pvc -n atlas-lab-08',
            platform: 'any',
            description: 'Confirm PVC remains Bound even though no Pod is currently consuming it.',
            expectedOutput:
              'NAME           STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   AGE\napp-data-pvc   Bound    pvc-8f2c3d4e-1234-5678-9abc-def012345678   100Mi      RWO            standard       3m',
          },
          {
            command: 'kubectl apply -f reader-pod.yaml',
            platform: 'any',
            description: 'Deploy storage-reader mounting the existing app-data-pvc volume.',
            expectedOutput: 'pod/storage-reader created',
          },
          {
            command: 'kubectl wait --for=condition=Ready pod/storage-reader -n atlas-lab-08 --timeout=60s',
            platform: 'any',
            description: 'Wait for storage-reader to reach Ready state.',
            expectedOutput: 'pod/storage-reader condition met',
          },
          {
            command: 'kubectl logs storage-reader -n atlas-lab-08',
            platform: 'any',
            description: 'Inspect reader Pod logs to confirm data written by storage-writer survived Pod destruction.',
            expectedOutput:
              'Reading state from /data/state.txt:\nStorage lab write at ...\nWritten successfully to /data/state.txt\nmanual-checkpoint-2',
          },
          {
            command: 'kubectl exec storage-reader -n atlas-lab-08 -- cat /data/state.txt',
            platform: 'any',
            description: 'Execute cat inside storage-reader to directly read the persistent volume.',
            expectedOutput:
              'Storage lab write at ...\nWritten successfully to /data/state.txt\nmanual-checkpoint-2',
          },
        ],
        hints: [
          'Notice the contrast between emptyDir and PersistentVolumes: emptyDir is destroyed when its enclosing Pod is deleted, while PersistentVolumes persist across Pod replacements.',
          'The PVC VOLUME column matches the PV NAME in kubectl get pv. This bidirectional binding binds the claim to that exact storage volume until explicitly deleted.',
        ],
        validationChecklist: [
          'Scheduling storage-writer causes app-data-pvc to transition to Bound status.',
          'kubectl get pv shows a dynamic PV with CLAIM atlas-lab-08/app-data-pvc.',
          'Deleting storage-writer does not unbind or delete app-data-pvc.',
          'storage-reader mounts app-data-pvc and reads the state written by storage-writer.',
        ],
        verificationCommands: [
          {
            command: 'kubectl get pvc app-data-pvc -n atlas-lab-08 -o jsonpath="{.status.phase}"',
            platform: 'any',
            description: 'Check bound status phase of app-data-pvc after writer pod scheduling.',
            expectedOutput: 'Bound',
          },
        ],
      },
      {
        id: 'lab-08-task-3',
        title: 'Diagnose a Misconfigured StorageClass and FailedBinding Event',
        instructions:
          'Apply invalid-sc-pvc.yaml which requests storage using a nonexistent StorageClass (nonexistent-class). Observe that the PVC remains stuck in Pending, inspect describe output and namespace events to diagnose the FailedBinding / ProvisioningFailed error, and delete the invalid claim.',
        commands: [
          {
            command: 'kubectl apply -f invalid-sc-pvc.yaml',
            platform: 'any',
            description: 'Create PVC requesting storage from a nonexistent StorageClass.',
            expectedOutput: 'persistentvolumeclaim/invalid-sc-pvc created',
          },
          {
            command: 'kubectl get pvc invalid-sc-pvc -n atlas-lab-08',
            platform: 'any',
            description: 'Observe that invalid-sc-pvc remains in Pending status.',
            expectedOutput:
              'NAME             STATUS    VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS         AGE\ninvalid-sc-pvc   Pending                                         nonexistent-class    10s',
          },
          {
            command: 'kubectl describe pvc invalid-sc-pvc -n atlas-lab-08',
            platform: 'any',
            description: 'Inspect PVC events to diagnose the dynamic provisioning failure.',
            expectedOutput:
              'Name:          invalid-sc-pvc\nNamespace:     atlas-lab-08\nStorageClass:  nonexistent-class\nStatus:        Pending\n...\nEvents:\n  Type     Reason              Age   From                         Message\n  ----     ------              ----  ----                         -------\n  Warning  ProvisioningFailed  12s   persistentvolume-controller  storageclass.storage.k8s.io "nonexistent-class" not found',
          },
          {
            command: 'kubectl get events -n atlas-lab-08 --sort-by=.metadata.creationTimestamp | grep FailedBinding',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl get events -n atlas-lab-08 --sort-by=.metadata.creationTimestamp | grep FailedBinding',
              powershell: 'kubectl get events -n atlas-lab-08 --sort-by=.metadata.creationTimestamp | Select-String "FailedBinding"',
            },
            description: 'Filter namespace events to locate FailedBinding or ProvisioningFailed warnings.',
            expectedOutput:
              'Warning   ProvisioningFailed   persistentvolumeclaim/invalid-sc-pvc   storageclass.storage.k8s.io "nonexistent-class" not found',
          },
          {
            command: 'kubectl delete pvc invalid-sc-pvc -n atlas-lab-08',
            platform: 'any',
            description: 'Clean up the invalid PVC from the namespace.',
            expectedOutput: 'persistentvolumeclaim "invalid-sc-pvc" deleted',
          },
        ],
        hints: [
          'When a PVC specifies an explicit storageClassName, Kubernetes will ONLY look for a StorageClass with that exact name. It will NOT fall back to the default StorageClass.',
          'To use the cluster default StorageClass, either omit spec.storageClassName entirely or set it to an empty string ("") if you want to bypass dynamic provisioning and only bind statically provisioned PVs with no class.',
        ],
        validationChecklist: [
          'invalid-sc-pvc stays in Pending status.',
          'kubectl describe pvc invalid-sc-pvc -n atlas-lab-08 displays a Warning event stating that nonexistent-class was not found.',
          'invalid-sc-pvc is successfully deleted without impacting app-data-pvc.',
        ],
        verificationCommands: [
          {
            command: 'kubectl get pvc invalid-sc-pvc -n atlas-lab-08 -o jsonpath="{.status.phase}"',
            platform: 'any',
            description: 'Verify invalid-sc-pvc remains in Pending phase before deletion.',
            expectedOutput: 'Pending',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-08-ts-wait-for-consumer',
        symptom: 'PVC app-data-pvc remains in Pending state immediately after creation',
        likelyCause:
          'The StorageClass specifies volumeBindingMode: WaitForFirstConsumer. Dynamic volume creation is intentionally delayed until a Pod referencing the claim is scheduled to ensure the volume is placed in the topology/zone of the node.',
        diagnosticCommand: 'kubectl get storageclass standard -o jsonpath="{.volumeBindingMode}"',
        resolution:
          'This is normal and intended behavior. Deploy writer-pod.yaml (Task 2); once the scheduler assigns the Pod to a node, the CSI provisioner dynamically creates the PV and binds the claim.',
      },
      {
        id: 'lab-08-ts-storageclass-not-found',
        symptom: 'PVC shows Warning ProvisioningFailed with storageclass.storage.k8s.io "..." not found',
        likelyCause:
          'The PVC manifest references a storageClassName that does not exist in the cluster (e.g. nonexistent-class in Task 3, or standard on clusters using an alternative default name such as local-path).',
        diagnosticCommand: 'kubectl get storageclass',
        resolution:
          'Run kubectl get storageclass to inspect available classes in your cluster. If standard does not exist, update storageClassName in the PVC manifest to match an existing StorageClass or omit the field to use the cluster default.',
      },
      {
        id: 'lab-08-ts-image-or-mount-timeout',
        symptom: 'Pod storage-writer or storage-reader stays in ContainerCreating or ImagePullBackOff',
        likelyCause:
          'The cluster node cannot pull busybox:1.36.1 from the container registry, or the local storage driver failed to attach/format the volume.',
        diagnosticCommand: 'kubectl describe pod storage-writer -n atlas-lab-08',
        resolution:
          'Inspect the Events section of kubectl describe pod. If image pulling timed out, preload the image (kind load docker-image busybox:1.36.1 or minikube image load busybox:1.36.1). If volume attach failed, verify the CSI node driver is active in kube-system.',
      },
    ],
    cleanupInstructions:
      'Delete the reader Pod and delete the atlas-lab-08 Namespace. Verify that the dynamic PersistentVolume is cleaned up according to the StorageClass reclaim policy.',
    cleanupWarning:
      'Deleting namespace atlas-lab-08 deletes all PVCs inside it. Under the default Delete reclaimPolicy, the backing storage volume is permanently destroyed.',
    cleanupSteps: [
      {
        description: 'Delete the atlas-lab-08 namespace and all enclosed PVCs and Pods',
        command: 'kubectl delete namespace atlas-lab-08',
        platform: 'any',
        effect: 'Terminates pods, deletes PVCs, and triggers automatic reclamation of dynamically provisioned PVs',
        destructive: true,
      },
      {
        description: 'Confirm the dynamically provisioned PV was automatically released and removed',
        command: 'kubectl get pv',
        platform: 'any',
        effect: 'Ensures no orphaned dynamic storage assets linger after lab cleanup',
        destructive: false,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'what-a-pvc-is': whatAPvcIs,
    'pvc-pending-reasons': pvcPendingReasons,
  },
  labs: {
    'pv-pvc-binder-simulator': binderLab,
    'k8s-lab-08-storage-pv-pvc-sc': k8sLab08StoragePvPvcSc,
  },
  simulations: {
    'pv-pvc-binder-simulator': bindSimulation(binderSimulation, renderBindingState),
  },
};
