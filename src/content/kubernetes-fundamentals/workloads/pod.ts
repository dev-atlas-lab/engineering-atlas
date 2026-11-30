import type { ConceptContentModule, LabBody, LessonBody } from '../../types';

const whatAPodIs: LessonBody = {
  learningObjectives: [
    'Explain why Kubernetes schedules Pods rather than individual containers',
    'Describe what containers inside a Pod share',
  ],
  sections: [
    {
      heading: 'The smallest deployable thing',
      blocks: [
        {
          type: 'paragraph',
          text: 'A Pod is the smallest unit Kubernetes schedules and runs. A Pod wraps one or more containers that always run together on the same node, sharing a network namespace and (optionally) storage volumes. You do not deploy a bare container to Kubernetes; you deploy a Pod containing a container.',
        },
        {
          type: 'paragraph',
          text: 'The reason for the extra layer is co-location. Some containers are logically one unit but still want process-level isolation — a web server with a log-shipping sidecar, an application with an envoy proxy sidecar. The Pod models "these processes always run together, share a network, can talk to each other on localhost" without forcing them to be one container.',
        },
      ],
    },
    {
      heading: 'What containers in a Pod share',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Resource', 'Shared across a Pod?', 'Per-container?'],
          rows: [
            ['Network namespace (IP, ports)', 'Yes — all containers see the same localhost', 'No'],
            ['IPC namespace', 'Yes', 'No'],
            ['Storage volumes (if declared on the Pod)', 'Yes — same mount from each container', 'Per-container mount paths'],
            ['PID namespace', 'Optionally — off by default', 'On by default'],
            ['File system', 'No — each container has its own root filesystem', 'Yes'],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Because all containers in a Pod share the Pod\'s IP, two containers in the same Pod cannot both listen on the same port. If your sidecar needs port 8080 and your main container also needs port 8080, one of them has to change.',
        },
      ],
    },
  ],
};

const lifecycle: LessonBody = {
  learningObjectives: ['Trace a Pod through its phases'],
  sections: [
    {
      heading: 'The pod.status.phase field',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Phase', 'Meaning'],
          rows: [
            ['Pending', 'The Pod exists in the API but at least one container has not started (image pull, waiting for scheduling, waiting for a volume)'],
            ['Running', 'The Pod has been bound to a node and at least one container is running or starting'],
            ['Succeeded', 'All containers terminated with exit code 0 and will not be restarted. Only reached when restartPolicy is OnFailure or Never'],
            ['Failed', 'At least one container terminated in failure and will not be restarted'],
            ['Unknown', 'The kubelet could not be reached, so phase is indeterminate'],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Pods are immutable in important ways: once scheduled, pod.spec.nodeName does not change; the Pod is never "moved." If a Pod needs to run on a different node, it is deleted and a new Pod is created elsewhere. "Rescheduling" always means "replace with a new Pod," not "move the existing one."',
        },
      ],
    },
    {
      heading: 'Who creates and deletes Pods',
      blocks: [
        {
          type: 'paragraph',
          text: 'In production, you rarely create a Pod directly. You create a higher-level workload (Deployment, StatefulSet, Job, …) and the matching controller creates Pods for you. A directly-created Pod has no owner, so when it dies, nothing recreates it — this is the "standalone Pod" case, useful for one-off debugging and almost nothing else.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'pod-kc-1',
      type: 'single-choice',
      prompt: 'Two containers in the same Pod both try to bind to TCP port 8080. What happens?',
      difficulty: 'intermediate',
      learningObjective: 'Describe what containers inside a Pod share',
      options: [
        { id: 'a', label: 'One of them fails to bind — they share a network namespace and therefore the same localhost', correct: true, explanation: 'Correct. Shared network namespace is the Pod\'s defining feature and the source of this restriction.' },
        { id: 'b', label: 'Both succeed because each container has its own network namespace', correct: false, explanation: 'This would be true for separate Pods, not containers in the same Pod.' },
        { id: 'c', label: 'Kubernetes randomly routes traffic to one of them', correct: false, explanation: 'There is no such layer; the kernel refuses the second bind.' },
      ],
    },
  ],
};

const nginxPodManifest = `apiVersion: v1
kind: Pod
metadata:
  name: web-pod
  namespace: atlas-lab-03
  labels:
    app: web
    tier: frontend
spec:
  containers:
    - name: nginx
      image: nginx:1.27-alpine
      ports:
        - containerPort: 80
`;

const sidecarPodManifest = `apiVersion: v1
kind: Pod
metadata:
  name: shared-pod
  namespace: atlas-lab-03
  labels:
    app: shared-web
spec:
  volumes:
    - name: shared-content
      emptyDir: {}
  containers:
    - name: web
      image: nginx:1.27-alpine
      ports:
        - containerPort: 80
      volumeMounts:
        - name: shared-content
          mountPath: /usr/share/nginx/html
    - name: sidecar
      image: busybox:1.36
      command:
        - sh
        - -c
        - |
          echo "<h1>Served from shared emptyDir by sidecar</h1>" > /shared/index.html
          while true; do
            wget -qO- http://localhost:80
            sleep 10
          done
      volumeMounts:
        - name: shared-content
          mountPath: /shared
`;

const namespacesAndPodsLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '35 minutes',
  description:
    'Isolate workloads inside a dedicated Namespace, deploy single-container and multi-container sidecar Pods, inspect container logs and shared localhost networking, and forward ports to your workstation.',
  learningObjectives: [
    'Isolate workloads inside a dedicated Namespace and observe cross-namespace visibility.',
    'Create single-container and multi-container (sidecar) Pods and inspect shared network/localhost semantics.',
    'Execute commands inside containers, stream logs, and forward ports locally.',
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
      id: 'namespaces',
      label: 'Namespaces',
      description: 'Understanding how Kubernetes partitions a physical cluster into logical resource scopes.',
    },
    {
      type: 'concept',
      id: 'pod',
      label: 'Pods',
      description: 'Understanding the Pod abstraction, phases, and shared execution context.',
    },
    {
      type: 'concept',
      id: 'multi-container-pods',
      label: 'Multi-Container Pods',
      description: 'Understanding how sidecar containers share volumes and localhost networking within one Pod.',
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
        tool: 'curl',
        version: '8.0+',
        installUrl: 'https://curl.se/download.html',
        verifyCommand: 'curl --version',
      },
    ],
    starterFiles: [
      {
        filename: 'nginx-pod.yaml',
        language: 'yaml',
        description:
          'Single-container Pod manifest running nginx:1.27-alpine inside namespace atlas-lab-03 with app and tier labels.',
        content: nginxPodManifest,
      },
      {
        filename: 'sidecar-pod.yaml',
        language: 'yaml',
        description:
          'Two-container Pod manifest where a busybox:1.36 sidecar writes HTML into a shared emptyDir volume and queries nginx:1.27-alpine over localhost:80.',
        content: sidecarPodManifest,
      },
    ],
    tasks: [
      {
        id: 'lab-03-task-1',
        title: 'Create a Namespace and Launch a Single-Container Pod',
        instructions:
          'Confirm your active kubeconfig context points to your local lab cluster, create the dedicated atlas-lab-03 Namespace, save nginx-pod.yaml to your working directory, apply it, and compare Pod visibility between the default Namespace and atlas-lab-03.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            description: 'Check that your active context targets your local cluster (for example kind-atlas-lab or minikube).',
            expectedOutput: 'kind-atlas-lab',
          },
          {
            command: 'kubectl create namespace atlas-lab-03',
            platform: 'any',
            description: 'Create an isolated Namespace for Lab 3 resources.',
            expectedOutput: 'namespace/atlas-lab-03 created',
          },
          {
            command: 'kubectl apply -f nginx-pod.yaml',
            platform: 'any',
            description: 'Create the single-container web-pod inside namespace atlas-lab-03.',
            expectedOutput: 'pod/web-pod created',
          },
          {
            command: 'kubectl get pods',
            platform: 'any',
            description: 'Query Pods in the active context default Namespace to observe scope isolation.',
            expectedOutput: 'No resources found in default namespace.',
          },
          {
            command: 'kubectl get pods -n atlas-lab-03 --show-labels',
            platform: 'any',
            description: 'List Pods explicitly in namespace atlas-lab-03 along with their attached labels.',
            expectedOutput:
              'NAME      READY   STATUS    RESTARTS   AGE   LABELS\nweb-pod   1/1     Running   0          15s   app=web,tier=frontend',
          },
        ],
        hints: [
          'Save the starter file nginx-pod.yaml in your current directory before running kubectl apply -f nginx-pod.yaml.',
          'Because nginx-pod.yaml declares metadata.namespace: atlas-lab-03, the Pod is placed in atlas-lab-03 even if your current context defaults to the default Namespace.',
        ],
        validationChecklist: [
          'The namespace atlas-lab-03 appears in kubectl get namespaces.',
          'Running kubectl get pods without -n atlas-lab-03 does not list web-pod.',
          'Running kubectl get pods -n atlas-lab-03 shows web-pod with READY 1/1 and STATUS Running.',
        ],
      },
      {
        id: 'lab-03-task-2',
        title: 'Inspect Pod Lifecycle, Logs, and In-Container Execution',
        instructions:
          'Use kubectl describe to inspect the scheduling and container startup events for web-pod, stream the container standard output logs, and execute a command inside the running container.',
        commands: [
          {
            command: 'kubectl describe pod web-pod -n atlas-lab-03',
            platform: 'any',
            description: 'Inspect Pod metadata, assigned node, Pod IP, container status, and lifecycle events.',
            expectedOutput:
              'Name:             web-pod\nNamespace:        atlas-lab-03\nStatus:           Running\n...\nEvents:\n  Type    Reason     Age   From               Message\n  ----    ------     ----  ----               -------\n  Normal  Scheduled  45s   default-scheduler  Successfully assigned atlas-lab-03/web-pod to ...\n  Normal  Pulled     43s   kubelet            Container image "nginx:1.27-alpine" already present on machine\n  Normal  Created    43s   kubelet            Created container nginx\n  Normal  Started    43s   kubelet            Started container nginx',
          },
          {
            command: 'kubectl logs web-pod -n atlas-lab-03',
            platform: 'any',
            description: 'Read stdout/stderr logs emitted by the nginx process inside web-pod.',
            expectedOutput:
              '/docker-entrypoint.sh: Configuration complete; ready for start up',
          },
          {
            command: 'kubectl exec web-pod -n atlas-lab-03 -- nginx -v',
            platform: 'any',
            description: 'Execute nginx -v inside the running web-pod container.',
            expectedOutput: 'nginx version: nginx/1.27.x',
          },
        ],
        hints: [
          'The double-dash (--) in kubectl exec separates kubectl flags from the command executed inside the container.',
          'Notice the Events section at the bottom of kubectl describe pod: it shows the transition from Scheduled to Pulled, Created, and Started.',
        ],
        validationChecklist: [
          'The Events table in kubectl describe pod web-pod -n atlas-lab-03 shows Scheduled, Created, and Started events.',
          'Running kubectl logs web-pod -n atlas-lab-03 outputs the Nginx startup log entries.',
          'Running kubectl exec web-pod -n atlas-lab-03 -- nginx -v returns the Nginx 1.27 version string.',
        ],
      },
      {
        id: 'lab-03-task-3',
        title: 'Deploy a Sidecar Pod and Observe Shared Volume and Localhost',
        instructions:
          'Save sidecar-pod.yaml to your working directory and apply it. Observe that both containers run in the same Pod (2/2 Running), inspect the sidecar container logs using -c sidecar, and execute a request inside the sidecar to confirm both containers share the emptyDir mount and localhost network namespace.',
        commands: [
          {
            command: 'kubectl apply -f sidecar-pod.yaml',
            platform: 'any',
            description: 'Create the two-container shared-pod in namespace atlas-lab-03.',
            expectedOutput: 'pod/shared-pod created',
          },
          {
            command: 'kubectl get pod shared-pod -n atlas-lab-03',
            platform: 'any',
            description: 'Confirm both containers in shared-pod reach Running status.',
            expectedOutput:
              'NAME         READY   STATUS    RESTARTS   AGE\nshared-pod   2/2     Running   0          20s',
          },
          {
            command: 'kubectl logs shared-pod -n atlas-lab-03 -c sidecar --tail=3',
            platform: 'any',
            description: 'Read the most recent stdout lines from the sidecar container specifically.',
            expectedOutput: '<h1>Served from shared emptyDir by sidecar</h1>',
          },
          {
            command: 'kubectl exec shared-pod -n atlas-lab-03 -c sidecar -- wget -qO- http://localhost:80',
            platform: 'any',
            description: 'Run wget inside the sidecar container against localhost:80 to fetch the response served by the web container.',
            expectedOutput: '<h1>Served from shared emptyDir by sidecar</h1>',
          },
        ],
        hints: [
          'When a Pod has more than one container, use -c <container-name> with kubectl logs and kubectl exec to specify which container to target.',
          'The sidecar container has no HTTP server running inside its own root filesystem — localhost:80 resolves to the nginx process in the sibling web container because all containers in a Pod share one network namespace.',
        ],
        validationChecklist: [
          'kubectl get pod shared-pod -n atlas-lab-03 displays 2/2 under READY.',
          'kubectl logs shared-pod -n atlas-lab-03 -c sidecar shows the HTML written to the shared emptyDir volume.',
          'Executing wget -qO- http://localhost:80 inside the sidecar container returns the HTML served by the web container.',
        ],
        verificationCommands: [
          {
            command: 'kubectl get pods -n atlas-lab-03 -o wide',
            platform: 'any',
            description: 'Verify both web-pod (1/1 Running) and shared-pod (2/2 Running) are running in namespace atlas-lab-03 with their assigned Pod IPs and nodes.',
            expectedOutput:
              'NAME         READY   STATUS    RESTARTS   AGE   IP           NODE                   NOMINATED NODE   READINESS GATES\nshared-pod   2/2     Running   0          45s   10.244.2.3   atlas-lab-worker2      <none>           <none>\nweb-pod      1/1     Running   0          2m    10.244.1.2   atlas-lab-worker       <none>           <none>',
          },
        ],
      },
      {
        id: 'lab-03-task-4',
        title: 'Forward a Local Port to the Pod and Test with curl',
        instructions:
          'Forward local port 8080 on your machine to container port 80 on shared-pod, then send an HTTP request from a second terminal using curl to inspect the response headers and body.',
        commands: [
          {
            command: 'kubectl port-forward pod/shared-pod -n atlas-lab-03 8080:80',
            platform: 'any',
            description: 'Start forwarding localhost:8080 on your machine to port 80 inside shared-pod (keep this terminal open while testing).',
            expectedOutput:
              'Forwarding from 127.0.0.1:8080 -> 80\nForwarding from [::1]:8080 -> 80',
          },
          {
            command: 'curl -i http://localhost:8080',
            platform: 'any',
            description: 'In a second terminal window, send an HTTP GET request to localhost:8080 and display response headers and body.',
            expectedOutput:
              'HTTP/1.1 200 OK\nServer: nginx/1.27.x\n...\n\n<h1>Served from shared emptyDir by sidecar</h1>',
          },
        ],
        hints: [
          'kubectl port-forward runs in the foreground. Open a second terminal to run curl -i http://localhost:8080, then press Ctrl+C in the first terminal when finished.',
          'If local port 8080 is already bound by another service on your machine, use an unused local port such as 8088:80 and curl http://localhost:8088.',
        ],
        validationChecklist: [
          'kubectl port-forward establishes a listener on 127.0.0.1:8080 -> 80.',
          'curl -i http://localhost:8080 returns HTTP/1.1 200 OK and the custom HTML written by the sidecar container.',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-03-ts-not-found',
        symptom: 'Error from server (NotFound): pods "web-pod" not found',
        likelyCause:
          'The command was run without -n atlas-lab-03, so kubectl searched in the default Namespace of your current context.',
        diagnosticCommand: 'kubectl get pods -A',
        resolution:
          'Include -n atlas-lab-03 on every kubectl command targeting resources in this lab (for example: kubectl describe pod web-pod -n atlas-lab-03).',
      },
      {
        id: 'lab-03-ts-container-name-required',
        symptom: 'error: a container name must be specified for pod shared-pod, choose one of: [web sidecar]',
        likelyCause:
          'shared-pod contains two containers, and kubectl exec or kubectl logs was invoked without specifying which container to target.',
        diagnosticCommand: 'kubectl get pod shared-pod -n atlas-lab-03 -o jsonpath="{.spec.containers[*].name}"',
        resolution:
          'Pass the -c flag with either web or sidecar (for example: kubectl logs shared-pod -n atlas-lab-03 -c sidecar).',
      },
      {
        id: 'lab-03-ts-port-conflict',
        symptom: 'Unable to listen on port 8080: Listeners failed to create with the following errors: [unable to create listener: Error listen tcp4 127.0.0.1:8080: bind: address already in use]',
        likelyCause:
          'Another local process or a previous kubectl port-forward session is already listening on TCP port 8080.',
        resolution:
          'Stop the existing port-forward process with Ctrl+C, or bind a different local port such as kubectl port-forward pod/shared-pod -n atlas-lab-03 8088:80 and run curl -i http://localhost:8088.',
      },
    ],
    cleanupInstructions:
      'Stop any active kubectl port-forward process with Ctrl+C, then delete the atlas-lab-03 Namespace to remove all Pods created during this lab.',
    cleanupWarning:
      'Deleting a Namespace permanently terminates and removes every Pod and resource inside that Namespace.',
    cleanupSteps: [
      {
        description: 'Delete the atlas-lab-03 namespace and all Pods inside it',
        command: 'kubectl delete namespace atlas-lab-03',
        platform: 'any',
        effect: 'Terminates all Pods and removes the atlas-lab-03 namespace cleanly',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'what-a-pod-is': whatAPodIs,
    'pod-lifecycle': lifecycle,
  },
  labs: {
    'k8s-lab-03-namespaces-and-pods': namespacesAndPodsLab,
  },
  simulations: {},
};
