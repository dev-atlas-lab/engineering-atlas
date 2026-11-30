import type { ConceptContentModule, LessonBody, LabBody } from '../../types';

const readinessAndEndpoints: LessonBody = {
  learningObjectives: [
    'Explain how readiness drives Service endpoint membership',
    'Describe the kube-proxy path from readiness flip to actual traffic change',
  ],
  sections: [
    {
      heading: 'Readiness toggles traffic, not life',
      blocks: [
        {
          type: 'paragraph',
          text: 'A readiness probe decides whether a Pod is included in the EndpointSlice of its Services. When the probe passes the configured `successThreshold`, the Pod\'s Ready condition flips to True and the endpoints controller adds its IP to the EndpointSlice. When it fails `failureThreshold` times, the Pod flips to Ready=False and the IP is removed. The container is never killed.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'kubelet runs the readiness probe against the container.',
            'kubelet updates the Pod status (Ready condition).',
            'The endpoints (or endpointslice) controller watches Pods and updates the matching EndpointSlice objects.',
            'kube-proxy on every node watches EndpointSlices and reprograms iptables/IPVS rules.',
            'New connections stop (or start) landing on the Pod.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Readiness only affects new connections. In-flight TCP connections to the Pod are not broken when readiness flips to False — this is why graceful shutdown still needs a preStop hook plus an in-process drain, not just readiness.',
        },
      ],
    },
    {
      heading: 'readinessGates: adding your own gate',
      blocks: [
        {
          type: 'paragraph',
          text: 'By default the Ready condition is driven by ContainersReady AND all readiness probes. You can add additional PodReadinessGates — a list of condition types that must also be True. External controllers (e.g. a cloud-LB controller that waits until a Pod is registered in the LB backend) use this to delay the Ready flip until their own work is done.',
        },
        {
          type: 'code',
          language: 'yaml',
          code: `spec:
  readinessGates:
    - conditionType: "cloud.aws/load-balancer-pod-ready"`,
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'readiness-kc-1',
      type: 'single-choice',
      prompt: 'A Pod\'s readiness probe starts failing. What happens to in-flight HTTP requests already being served by that Pod?',
      difficulty: 'advanced',
      learningObjective: 'Explain how readiness drives Service endpoint membership',
      options: [
        { id: 'a', label: 'They continue to completion — readiness only prevents new connections', correct: true, explanation: 'Correct. Endpoint removal stops new DNAT rules from pointing here; it does not break TCP connections already established.' },
        { id: 'b', label: 'The kubelet cancels them by sending TCP RST', correct: false, explanation: 'The kubelet does not interfere with existing connections on readiness failure.' },
        { id: 'c', label: 'They get retried on another Pod', correct: false, explanation: 'Only if the client retries; Kubernetes itself does not retry application traffic.' },
      ],
    },
  ],
};

const whenToPickReadiness: LessonBody = {
  learningObjectives: ['Pick the right probe kind for a given failure mode'],
  sections: [
    {
      heading: 'The decision rule',
      blocks: [
        {
          type: 'paragraph',
          text: 'For any failure signal, ask: "would restarting this Pod fix the problem?" If yes, it is a liveness probe candidate. If no — restarting would do nothing or make things worse — it is a readiness probe candidate.',
        },
        {
          type: 'comparisonTable',
          headers: ['Signal', 'Pick', 'Why'],
          rows: [
            ['App has deadlocked on a goroutine / thread', 'Liveness', 'Restart genuinely clears the state'],
            ['Database connection pool is exhausted', 'Readiness', 'Removing the Pod from LB relieves pressure; restart would just reconnect to the same DB'],
            ['Dependent downstream API is down', 'Readiness (or no probe)', 'Restart will not bring the downstream back'],
            ['In-memory cache warming up after start', 'Readiness, gated by a startup probe', 'Takes traffic only once ready; startup suppresses liveness until warm'],
            ['Node clock skew exceeds tolerance', 'Neither — alert instead', 'Not an app-level condition'],
          ],
        },
      ],
    },
    {
      heading: 'The "no probe at all" answer',
      blocks: [
        {
          type: 'paragraph',
          text: 'If a container cannot articulate a meaningful health check beyond "my process is still running", Kubernetes already gets that signal from the kernel reporting the process exited. Adding a trivial probe (TCP to the main port, HTTP to /) adds complexity without new information. A probe is only valuable when it reflects real application readiness.',
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'A readiness probe that checks `TCP port 80` on an HTTP server says almost nothing — the port is listening before the app can serve a request. Use httpGet with a real `/readyz` endpoint the application owns.',
        },
      ],
    },
  ],
};

const probesDeploymentYaml = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: health-demo
  namespace: atlas-lab-09
  labels:
    app: health-demo
spec:
  replicas: 1
  selector:
    matchLabels:
      app: health-demo
  template:
    metadata:
      labels:
        app: health-demo
    spec:
      containers:
        - name: web
          image: nginx:1.27-alpine
          ports:
            - containerPort: 80
          command:
            - /bin/sh
            - -c
            - touch /tmp/ready /tmp/healthy && nginx -g 'daemon off;'
          readinessProbe:
            exec:
              command:
                - cat
                - /tmp/ready
            initialDelaySeconds: 5
            periodSeconds: 5
            failureThreshold: 2
            successThreshold: 1
          livenessProbe:
            exec:
              command:
                - cat
                - /tmp/healthy
            initialDelaySeconds: 5
            periodSeconds: 5
            failureThreshold: 2
          resources:
            requests:
              cpu: 50m
              memory: 64Mi
            limits:
              cpu: 100m
              memory: 128Mi
`;

const probesServiceYaml = `apiVersion: v1
kind: Service
metadata:
  name: health-demo-svc
  namespace: atlas-lab-09
  labels:
    app: health-demo
spec:
  type: ClusterIP
  selector:
    app: health-demo
  ports:
    - name: http
      port: 80
      targetPort: 80
`;

const qosPodsYaml = `apiVersion: v1
kind: Pod
metadata:
  name: qos-guaranteed
  namespace: atlas-lab-09
  labels:
    app: qos-demo
    qos: guaranteed
spec:
  containers:
    - name: worker
      image: busybox:1.36.1
      command: ["/bin/sh", "-c", "sleep 3600"]
      resources:
        requests:
          cpu: 100m
          memory: 64Mi
        limits:
          cpu: 100m
          memory: 64Mi
---
apiVersion: v1
kind: Pod
metadata:
  name: qos-burstable
  namespace: atlas-lab-09
  labels:
    app: qos-demo
    qos: burstable
spec:
  containers:
    - name: worker
      image: busybox:1.36.1
      command: ["/bin/sh", "-c", "sleep 3600"]
      resources:
        requests:
          cpu: 50m
          memory: 32Mi
        limits:
          cpu: 200m
          memory: 128Mi
---
apiVersion: v1
kind: Pod
metadata:
  name: qos-besteffort
  namespace: atlas-lab-09
  labels:
    app: qos-demo
    qos: besteffort
spec:
  containers:
    - name: worker
      image: busybox:1.36.1
      command: ["/bin/sh", "-c", "sleep 3600"]
`;

const oomPodYaml = `apiVersion: v1
kind: Pod
metadata:
  name: memory-hog
  namespace: atlas-lab-09
  labels:
    app: memory-hog
spec:
  restartPolicy: Never
  containers:
    - name: mem-allocator
      image: busybox:1.36.1
      command:
        - /bin/sh
        - -c
        - echo 'Allocating 64Mi in container with 32Mi memory limit...' && dd if=/dev/zero of=/dev/shm/fill bs=1M count=64
      resources:
        requests:
          cpu: 50m
          memory: 16Mi
        limits:
          cpu: 100m
          memory: 32Mi
`;

const probesAndResourcesLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '40 minutes',
  description:
    'Hands-on investigation of Pod health probes, Kubernetes Quality of Service (QoS) classes, and cgroup memory limits. Deploy a web workload and contrast readiness isolation (stopping traffic without restarts) against liveness failures (triggering container restarts), inspect QoS assignment across Guaranteed, Burstable, and BestEffort pods, and observe kernel OOMKilled termination under memory pressure.',
  learningObjectives: [
    'Contrast readiness probes (which isolate traffic via EndpointSlices) with liveness probes (which trigger container restarts via kubelet).',
    'Verify that removing a readiness flag removes the Pod endpoint from service routing while keeping the container running without restarts.',
    'Verify that failing a liveness probe triggers a kubelet container termination, restarts the process, and increments the RESTARTS counter.',
    'Explain how Kubernetes derives Guaranteed, Burstable, and BestEffort QoS classes from container CPU and memory requests/limits.',
    'Observe Linux cgroup memory limit enforcement triggering OOMKilled container termination with Exit Code 137.',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'readiness-probes',
      label: 'Readiness Probes',
      description: 'Understanding how readiness gates service endpoint membership.',
    },
    {
      type: 'concept',
      id: 'liveness-probes',
      label: 'Liveness Probes',
      description: 'Understanding kubelet health checks, failure thresholds, and container restarts.',
    },
    {
      type: 'knowledge',
      id: 'k8s-lab-02-kubectl-fundamentals',
      label: 'Lab 2: kubectl Fundamentals',
      description: 'Familiarity with kubectl contexts, resource queries, and basic output formatting.',
    },
    {
      type: 'concept',
      id: 'pod-lifecycle-phases',
      label: 'Pod Lifecycle Phases',
      description: 'Understanding Pod phases, container states, and conditions.',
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
        filename: 'probes-deployment.yaml',
        language: 'yaml',
        description:
          'Deployment running nginx:1.27-alpine with exec readiness (/tmp/ready) and liveness (/tmp/healthy) probes in namespace atlas-lab-09.',
        content: probesDeploymentYaml,
      },
      {
        filename: 'probes-service.yaml',
        language: 'yaml',
        description:
          'ClusterIP Service health-demo-svc routing port 80 traffic to app=health-demo pods in namespace atlas-lab-09.',
        content: probesServiceYaml,
      },
      {
        filename: 'qos-pods.yaml',
        language: 'yaml',
        description:
          'Three Pod manifests demonstrating Guaranteed (requests == limits), Burstable (requests < limits), and BestEffort (no requests or limits) QoS classes using busybox:1.36.1.',
        content: qosPodsYaml,
      },
      {
        filename: 'oom-pod.yaml',
        language: 'yaml',
        description:
          'Single-container Pod running busybox:1.36.1 with restartPolicy: Never and memory limit 32Mi allocating 64Mi to trigger cgroup OOMKilled termination.',
        content: oomPodYaml,
      },
    ],
    tasks: [
      {
        id: 'lab-09-task-1-probes-lifecycle',
        title: 'Task 1: Contrast Readiness Traffic Isolation vs Liveness Container Restarts',
        instructions:
          'Confirm your active kubectl context targets your local practice cluster, create the dedicated atlas-lab-09 Namespace, and apply probes-deployment.yaml and probes-service.yaml. Once the web Pod is 1/1 Running, verify its endpoint is active in the Service EndpointSlice. Next, exec into the container and remove /tmp/ready to fail the readiness probe; observe that the Pod READY status flips to 0/1 and its endpoint disappears from traffic routing, while RESTARTS stays 0 (the container is never killed). Finally, exec into the container and remove /tmp/healthy; observe that the kubelet detects the liveness failure, terminates and restarts the container, and increments the RESTARTS counter to 1.',
        commands: [
          {
            command: 'kubectl create namespace atlas-lab-09',
            platform: 'any',
            description: 'Create an isolated Namespace for Lab 9 resources.',
            expectedOutput: 'namespace/atlas-lab-09 created',
          },
          {
            command: 'kubectl apply -f probes-deployment.yaml -f probes-service.yaml',
            platform: 'any',
            description: 'Create the health-demo Deployment and health-demo-svc ClusterIP Service.',
            expectedOutput:
              'deployment.apps/health-demo created\nservice/health-demo-svc created',
          },
          {
            command: 'kubectl rollout status deployment/health-demo -n atlas-lab-09 --timeout=60s',
            platform: 'any',
            description: 'Wait for the health-demo Deployment rollout to complete successfully.',
            expectedOutput: 'deployment "health-demo" successfully rolled out',
          },
          {
            command: 'kubectl get pods -n atlas-lab-09 -l app=health-demo',
            platform: 'any',
            description: 'Verify the health-demo Pod is in Running state with READY 1/1.',
            expectedOutput:
              'NAME                           READY   STATUS    RESTARTS   AGE\nhealth-demo-xxxxxxxxxx-xxxxx   1/1     Running   0          25s',
          },
          {
            command: 'kubectl get endpointslice -n atlas-lab-09 -l kubernetes.io/service-name=health-demo-svc -o wide',
            platform: 'any',
            description: 'Inspect the EndpointSlice to confirm the Pod IP is registered and marked ready.',
            expectedOutput:
              'NAME                    ADDRESSTYPE   PORTS   ENDPOINTS     AGE\nhealth-demo-svc-xxxxx   IPv4          80      10.244.x.x    30s',
          },
          {
            command: 'kubectl exec -n atlas-lab-09 deploy/health-demo -c web -- rm -f /tmp/ready',
            platform: 'any',
            description: 'Remove /tmp/ready inside the running container to trigger readiness probe failure.',
          },
          {
            command: 'kubectl get pods -n atlas-lab-09 -l app=health-demo',
            platform: 'any',
            description: 'After 10 seconds (2 failure checks x 5s period), check Pod status to observe READY 0/1 without any restart.',
            expectedOutput:
              'NAME                           READY   STATUS    RESTARTS   AGE\nhealth-demo-xxxxxxxxxx-xxxxx   0/1     Running   0          45s',
          },
          {
            command: 'kubectl get endpointslice -n atlas-lab-09 -l kubernetes.io/service-name=health-demo-svc -o wide',
            platform: 'any',
            description: 'Verify that the Pod endpoint is removed or marked unready in the EndpointSlice, cutting traffic without terminating the container.',
            expectedOutput:
              'NAME                    ADDRESSTYPE   PORTS   ENDPOINTS   AGE\nhealth-demo-svc-xxxxx   IPv4          80      <none>      50s',
          },
          {
            command: 'kubectl exec -n atlas-lab-09 deploy/health-demo -c web -- rm -f /tmp/healthy',
            platform: 'any',
            description: 'Remove /tmp/healthy inside the container to trigger liveness probe failure.',
          },
          {
            command: 'kubectl get pods -n atlas-lab-09 -l app=health-demo',
            platform: 'any',
            description: 'After 10-15 seconds, verify the kubelet restarted the container and incremented RESTARTS to 1.',
            expectedOutput:
              'NAME                           READY   STATUS    RESTARTS   AGE\nhealth-demo-xxxxxxxxxx-xxxxx   1/1     Running   1 (10s ago) 75s',
          },
          {
            command: 'kubectl describe pod -n atlas-lab-09 -l app=health-demo | grep -E "Warning|Unhealthy|Killing"',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl describe pod -n atlas-lab-09 -l app=health-demo | grep -E "Warning|Unhealthy|Killing"',
              powershell: 'kubectl describe pod -n atlas-lab-09 -l app=health-demo | Select-String -Pattern "Warning|Unhealthy|Killing"',
            },
            description: 'Inspect pod events to observe kubelet probe failure warnings and container killing for liveness failure.',
            expectedOutput:
              'Warning  Unhealthy  ...  kubelet  Liveness probe failed: cat: /tmp/healthy: No such file or directory\nNormal   Killing    ...  kubelet  Container web failed liveness probe, will be restarted',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get pod -n atlas-lab-09 -l app=health-demo -o jsonpath="{.items[0].status.containerStatuses[0].restartCount}"',
            platform: 'any',
            description: 'Confirm the container restart count has incremented to at least 1.',
            expectedOutput: '1',
          },
          {
            command: 'kubectl get pod -n atlas-lab-09 -l app=health-demo -o jsonpath="{.items[0].status.containerStatuses[0].ready}"',
            platform: 'any',
            description: 'Confirm the container has recovered to Ready=true after restart re-executed the container startup command.',
            expectedOutput: 'true',
          },
        ],
        expectedOutput:
          'When /tmp/ready is removed, the Pod transitions to READY 0/1 and its endpoint is removed from the EndpointSlice while RESTARTS stays 0. When /tmp/healthy is removed, the kubelet kills and restarts the container, incrementing RESTARTS to 1.',
        hints: [
          'Readiness probes control traffic routing via EndpointSlices, whereas liveness probes control container lifecycle via kubelet restarts.',
          'Initial delay (5s) and periodSeconds (5s) with failureThreshold (2) mean the kubelet requires 2 consecutive probe failures (10 seconds total) before flipping status or restarting.',
          'When the container restarts, the entrypoint command executes again, recreating both /tmp/ready and /tmp/healthy and returning the Pod to 1/1 Running.',
        ],
        validationChecklist: [
          'Created namespace atlas-lab-09 and applied probes-deployment.yaml and probes-service.yaml.',
          'Observed Pod reach READY 1/1 and confirm active endpoint in EndpointSlice.',
          'Removed /tmp/ready and observed READY flip to 0/1 and endpoint removed while RESTARTS remained 0.',
          'Removed /tmp/healthy and observed kubelet restart the container with RESTARTS incremented to 1.',
        ],
      },
      {
        id: 'lab-09-task-2-qos-classes',
        title: 'Task 2: Deploy Workloads and Verify Guaranteed, Burstable, and BestEffort QoS Classes',
        instructions:
          'Kubernetes assigns each Pod a Quality of Service (QoS) class based on its container resource requests and limits. Guaranteed Pods have requests equal to limits for all resources (CPU and memory); Burstable Pods have at least one request or limit defined but do not meet Guaranteed criteria; BestEffort Pods have zero requests and limits. Apply qos-pods.yaml, wait for all three Pods to become Ready, and verify each Pod\'s assigned QoS class using kubectl custom-columns and jsonpath.',
        commands: [
          {
            command: 'kubectl apply -f qos-pods.yaml',
            platform: 'any',
            description: 'Create the three sample Pods with different resource configurations.',
            expectedOutput:
              'pod/qos-guaranteed created\npod/qos-burstable created\npod/qos-besteffort created',
          },
          {
            command: 'kubectl wait --for=condition=Ready pods -n atlas-lab-09 -l app=qos-demo --timeout=30s',
            platform: 'any',
            description: 'Wait until all three QoS demonstration pods are running and ready.',
            expectedOutput:
              'pod/qos-guaranteed condition met\npod/qos-burstable condition met\npod/qos-besteffort condition met',
          },
          {
            command: 'kubectl get pods -n atlas-lab-09 -l app=qos-demo -o custom-columns=NAME:.metadata.name,QOS:.status.qosClass',
            platform: 'any',
            description: 'Display each pod name alongside its assigned QoS class.',
            expectedOutput:
              'NAME             QOS\nqos-besteffort   BestEffort\nqos-burstable    Burstable\nqos-guaranteed   Guaranteed',
          },
          {
            command: 'kubectl get pods -n atlas-lab-09 -l app=qos-demo -o jsonpath=\'{range .items[*]}{.metadata.name}{"\\t"}{.status.qosClass}{"\\n"}{end}\' | sort',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl get pods -n atlas-lab-09 -l app=qos-demo -o jsonpath=\'{range .items[*]}{.metadata.name}{"\\t"}{.status.qosClass}{"\\n"}{end}\' | sort',
              powershell: 'kubectl get pods -n atlas-lab-09 -l app=qos-demo -o jsonpath=\'{range .items[*]}{.metadata.name}{"\\t"}{.status.qosClass}{"\\n"}{end}\' | Sort-Object',
            },
            description: 'Query pod names and QoS classes using jsonpath and sort output alphabetically.',
            expectedOutput:
              'qos-besteffort\tBestEffort\nqos-burstable\tBurstable\nqos-guaranteed\tGuaranteed',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get pod qos-guaranteed -n atlas-lab-09 -o jsonpath="{.status.qosClass}"',
            platform: 'any',
            description: 'Verify qos-guaranteed is assigned Guaranteed QoS class.',
            expectedOutput: 'Guaranteed',
          },
          {
            command: 'kubectl get pod qos-burstable -n atlas-lab-09 -o jsonpath="{.status.qosClass}"',
            platform: 'any',
            description: 'Verify qos-burstable is assigned Burstable QoS class.',
            expectedOutput: 'Burstable',
          },
          {
            command: 'kubectl get pod qos-besteffort -n atlas-lab-09 -o jsonpath="{.status.qosClass}"',
            platform: 'any',
            description: 'Verify qos-besteffort is assigned BestEffort QoS class.',
            expectedOutput: 'BestEffort',
          },
        ],
        expectedOutput:
          'kubectl reports Guaranteed for qos-guaranteed (requests == limits), Burstable for qos-burstable (requests < limits), and BestEffort for qos-besteffort (no requests or limits set).',
        hints: [
          'If a Pod has multiple containers, every container must meet the Guaranteed criteria for the Pod to be Guaranteed. If even one container only specifies limits without requests or specifies different requests, the Pod is Burstable.',
          'Under node memory pressure, the kubelet evicts BestEffort pods first, followed by Burstable pods exceeding requests, protecting Guaranteed pods until last.',
        ],
        validationChecklist: [
          'Applied qos-pods.yaml containing the three demo Pods.',
          'Confirmed qos-guaranteed is assigned Guaranteed QoS class.',
          'Confirmed qos-burstable is assigned Burstable QoS class.',
          'Confirmed qos-besteffort is assigned BestEffort QoS class.',
        ],
      },
      {
        id: 'lab-09-task-3-memory-limits-and-oomkilled',
        title: 'Task 3: Enforce Memory Limits and Inspect OOMKilled Termination',
        instructions:
          'Unlike CPU (which the Linux CFS scheduler throttles when limits are exceeded), memory is an incompressible resource. When a container exceeds its memory limit, the Linux cgroup controller triggers the Out-Of-Memory (OOM) killer to terminate the process with SIGKILL (Exit Code 137). Apply oom-pod.yaml, which configures a 32Mi memory limit and attempts to write 64Mi to tmpfs. Observe the Pod terminate with status OOMKilled, inspect kubectl describe pod for Reason: OOMKilled and Exit Code: 137, and query the container termination state via jsonpath.',
        commands: [
          {
            command: 'kubectl apply -f oom-pod.yaml',
            platform: 'any',
            description: 'Deploy the memory-hog Pod configured with 32Mi memory limit and restartPolicy: Never.',
            expectedOutput: 'pod/memory-hog created',
          },
          {
            command: 'kubectl get pod memory-hog -n atlas-lab-09',
            platform: 'any',
            description: 'Check Pod status to observe termination with OOMKilled status.',
            expectedOutput:
              'NAME         READY   STATUS      RESTARTS   AGE\nmemory-hog   0/1     OOMKilled   0          10s',
          },
          {
            command: 'kubectl describe pod memory-hog -n atlas-lab-09 | grep -E "State:|Reason:|Exit Code:"',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl describe pod memory-hog -n atlas-lab-09 | grep -E "State:|Reason:|Exit Code:"',
              powershell: 'kubectl describe pod memory-hog -n atlas-lab-09 | Select-String -Pattern "State:|Reason:|Exit Code:"',
            },
            description: 'Filter describe output to inspect container termination state, reason, and exit code.',
            expectedOutput:
              '    State:          Terminated\n      Reason:       OOMKilled\n      Exit Code:    137',
          },
          {
            command: 'kubectl get pod memory-hog -n atlas-lab-09 -o jsonpath="{.spec.containers[0].resources.limits.memory}"',
            platform: 'any',
            description: 'Query the configured container memory limit (32Mi).',
            expectedOutput: '32Mi',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get pod memory-hog -n atlas-lab-09 -o jsonpath="{.status.containerStatuses[0].state.terminated.reason}"',
            platform: 'any',
            description: 'Verify the container termination reason is OOMKilled.',
            expectedOutput: 'OOMKilled',
          },
          {
            command: 'kubectl get pod memory-hog -n atlas-lab-09 -o jsonpath="{.status.containerStatuses[0].state.terminated.exitCode}"',
            platform: 'any',
            description: 'Verify the container termination exit code is 137 (128 + 9 for SIGKILL).',
            expectedOutput: '137',
          },
        ],
        expectedOutput:
          'The memory-hog container terminates almost immediately upon attempting to allocate 64Mi against its 32Mi limit. kubectl describe pod shows State: Terminated, Reason: OOMKilled, and Exit Code: 137.',
        hints: [
          'Exit code 137 follows standard Unix signal exit code convention: 128 + signal number. Signal 9 is SIGKILL (128 + 9 = 137). Because SIGKILL cannot be caught or ignored, the process terminates immediately.',
          'With restartPolicy: Never, the Pod stays in OOMKilled status so you can examine its state without entering a CrashLoopBackOff cycle.',
        ],
        validationChecklist: [
          'Applied oom-pod.yaml in namespace atlas-lab-09.',
          'Observed pod status transition to OOMKilled.',
          'Confirmed container termination reason is OOMKilled and exit code is 137 via kubectl describe and jsonpath.',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-09-ts-namespace-missing',
        symptom: 'Error from server (NotFound): pods "health-demo-..." not found',
        likelyCause:
          'The command was run without -n atlas-lab-09, querying the default namespace instead of the lab namespace.',
        diagnosticCommand: 'kubectl get pods -A',
        resolution:
          'Always append -n atlas-lab-09 to kubectl commands targeting resources created in this lab.',
      },
      {
        id: 'lab-09-ts-probe-file-permission',
        symptom: 'Readiness or liveness probe fails with Permission denied or command not found.',
        likelyCause:
          'The probe exec command does not have execute or read permission, or the container image lacks the required utility binary (e.g. cat or sh).',
        diagnosticCommand: 'kubectl describe pod -n atlas-lab-09 -l app=health-demo',
        resolution:
          'Verify that nginx:1.27-alpine contains /bin/sh and /bin/cat (standard in alpine) and that the probe specifies an absolute path or valid shell command.',
      },
      {
        id: 'lab-09-ts-qos-class-mismatch',
        symptom: 'Pod is assigned Burstable when Guaranteed was intended.',
        likelyCause:
          'One resource (such as CPU) was omitted from limits or requests, or limits does not exactly match requests, or an injected sidecar container lacks matching limits.',
        diagnosticCommand:
          'kubectl get pod <pod-name> -n atlas-lab-09 -o jsonpath="{.spec.containers[*].resources}"',
        resolution:
          'Ensure every container in the Pod explicitly declares both limits.cpu == requests.cpu and limits.memory == requests.memory.',
      },
      {
        id: 'lab-09-ts-oom-killed-vs-evicted',
        symptom: 'Confusion between container OOMKilled and node-level Evicted.',
        likelyCause:
          'OOMKilled occurs when a container exceeds its own cgroup memory limit (exit code 137, pod remains on node). Evicted occurs when the physical worker node runs low on available memory/disk and the kubelet evicts Pods to protect the node.',
        diagnosticCommand:
          'kubectl get pod memory-hog -n atlas-lab-09 -o jsonpath="{.status.containerStatuses[0].state.terminated.reason}"',
        resolution:
          'Check .status.containerStatuses[0].state.terminated.reason. If OOMKilled, increase container memory limits in spec.containers[].resources.limits.memory.',
      },
    ],
    cleanupInstructions:
      'Delete the dedicated atlas-lab-09 Namespace to remove all demonstration Pods, Deployments, and Services created during this lab.',
    cleanupWarning:
      'Deleting namespace atlas-lab-09 permanently deletes all pods and configurations contained within it.',
    cleanupSteps: [
      {
        description: 'Delete namespace atlas-lab-09 and all associated resources',
        command: 'kubectl delete namespace atlas-lab-09',
        platform: 'any',
        effect: 'Removes all lab workloads and the atlas-lab-09 namespace cleanly',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'readiness-and-endpoints': readinessAndEndpoints,
    'when-to-pick-readiness': whenToPickReadiness,
  },
  labs: {
    'k8s-lab-09-probes-and-resources': probesAndResourcesLab,
  },
  simulations: {},
};
