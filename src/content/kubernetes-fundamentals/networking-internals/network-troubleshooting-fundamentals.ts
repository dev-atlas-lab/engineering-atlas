import type { ConceptContentModule, HandsOnLab, LabBody, LessonBody } from '../../types';

const theLadder: LessonBody = {
  learningObjectives: [
    'Walk a deterministic diagnostic ladder from DNS to endpoint selection',
    'Choose the right kubectl command at each rung',
  ],
  sections: [
    {
      heading: 'A ladder with eight rungs',
      blocks: [
        {
          type: 'paragraph',
          text: 'When "Pod A cannot reach Service B," climb this ladder in order. Each rung tests one hypothesis and rules it out before the next.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'Does the caller even exist and is it Ready? `kubectl get pod <caller>` — if not Ready, fix that first.',
            'Can the caller resolve the Service DNS? Exec into the Pod and `nslookup <svc>`. No answer → CoreDNS is unhealthy or a NetworkPolicy blocks the Pod → CoreDNS.',
            'Is the Service object present and spelled correctly? `kubectl get svc <svc>` in the right namespace.',
            'Does the Service have Ready endpoints? `kubectl get endpointslice -l kubernetes.io/service-name=<svc>`. Empty → no backing Pods are Ready (readiness probe or label-selector mismatch).',
            'Can the caller reach the ClusterIP? `exec` and `curl` the ClusterIP directly. If this fails but the Service has endpoints, kube-proxy on the caller\'s node is unhealthy.',
            'Can the caller reach a Pod IP directly? `curl` one of the EndpointSlice IPs. Fails → CNI/dataplane problem (cross-node, MTU, firewall).',
            'Is NetworkPolicy allowing the traffic? If a NetworkPolicy selects the backend and no "from" matches the caller, you get a connection refused. Temporarily delete the policy to confirm.',
            'Is the backend serving on the expected port? `exec` the backend Pod and `netstat -lntp` (or ss). targetPort mismatch is a common oversight.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Save the output of each step before moving on. "The endpoints were empty, then I restarted the backend, now they\'re not — was that the fix or an unrelated change?" is a frequent self-inflicted confusion.',
        },
      ],
    },
    {
      heading: 'Useful one-liners',
      blocks: [
        {
          type: 'code',
          language: 'bash',
          code: `# Does the Pod have a route to anywhere?
kubectl exec pod -- ip route

# What does the Pod see as its own IP?
kubectl exec pod -- ip -o -4 addr show eth0 | awk '{print $4}'

# Who are the Service's endpoints right now?
kubectl get endpointslice -l kubernetes.io/service-name=web

# Which kube-proxy modes are deployed?
kubectl logs -n kube-system -l k8s-app=kube-proxy --tail=10 | grep -i mode

# Trace to a Pod IP through the node's routing table (needs an admin container on the node)
traceroute -n <pod-ip>`,
        },
      ],
    },
  ],
};

const brokenStackManifest = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: broken-web
  namespace: atlas-lab-13
  labels:
    app: broken-web
spec:
  replicas: 1
  selector:
    matchLabels:
      app: broken-web
  template:
    metadata:
      labels:
        app: broken-web
    spec:
      containers:
        - name: web
          image: nginx:1.27-alpien
          ports:
            - containerPort: 80
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: crash-worker
  namespace: atlas-lab-13
  labels:
    app: crash-worker
spec:
  replicas: 1
  selector:
    matchLabels:
      app: crash-worker
  template:
    metadata:
      labels:
        app: crash-worker
    spec:
      containers:
        - name: worker
          image: curlimages/curl:8.6.0
          command: ["/bin/sh", "-c"]
          args: ["echo 'Worker process failed initializing state'; exit 1"]
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: config-consumer
  namespace: atlas-lab-13
  labels:
    app: config-consumer
spec:
  replicas: 1
  selector:
    matchLabels:
      app: config-consumer
  template:
    metadata:
      labels:
        app: config-consumer
    spec:
      containers:
        - name: consumer
          image: nginx:1.27-alpine
          ports:
            - containerPort: 80
          env:
            - name: APP_MODE
              valueFrom:
                configMapKeyRef:
                  name: app-config
                  key: APP_MODE
---
apiVersion: v1
kind: Service
metadata:
  name: broken-svc
  namespace: atlas-lab-13
  labels:
    app: broken-web
spec:
  type: ClusterIP
  selector:
    app: web-broken
  ports:
    - name: http
      port: 80
      targetPort: 80
`;

const configmapFixManifest = `apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
  namespace: atlas-lab-13
data:
  APP_MODE: "production"
`;

const serviceFixManifest = `apiVersion: v1
kind: Service
metadata:
  name: broken-svc
  namespace: atlas-lab-13
  labels:
    app: broken-web
spec:
  type: ClusterIP
  selector:
    app: broken-web
  ports:
    - name: http
      port: 80
      targetPort: 80
`;

export const troubleshootingObservabilityLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '35 minutes',
  description:
    'Diagnose and remediate four common Kubernetes failure modes in an isolated namespace (atlas-lab-13): ImagePullBackOff (image typo), CrashLoopBackOff (exit-1 command), CreateContainerConfigError (missing ConfigMap), and disconnected Service endpoints (label selector mismatch). Verify final in-cluster resolution with a live curl pod.',
  learningObjectives: [
    'Systematically climb the diagnostic ladder to isolate container image, runtime crash, configuration, and networking failures.',
    'Use kubectl describe, events, and logs --previous to identify exact root causes.',
    'Remediate image, process, and configuration faults using kubectl set image, strategic patch, and ConfigMap creation.',
    'Diagnose empty Service endpoints using selector vs pod label comparison and verify end-to-end HTTP connectivity.',
  ],
  prerequisites: [
    {
      type: 'knowledge',
      label: 'Lab 2: kubectl Fundamentals',
      id: 'k8s-lab-02-kubectl-fundamentals',
      description: 'Familiarity with basic kubectl get, describe, logs, and apply commands.',
    },
    {
      type: 'knowledge',
      label: 'Lab 6: Services and Networking',
      id: 'k8s-lab-06-services-and-networking',
      description: 'Understanding ClusterIP Service routing and label selector matching.',
    },
    {
      type: 'concept',
      label: 'A Deterministic Diagnostic Ladder',
      id: 'network-troubleshooting-fundamentals',
      description: 'Walking the systematic diagnostic ladder from DNS to Pod endpoint reachability.',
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
        tool: 'kind (atlas-lab cluster)',
        version: '0.22+',
        installUrl: 'https://kind.sigs.k8s.io/docs/user/quick-start/',
        verifyCommand: 'kubectl cluster-info',
      },
    ],
    starterFiles: [
      {
        filename: 'broken-stack.yaml',
        language: 'yaml',
        description:
          'Deployment and Service manifests in namespace atlas-lab-13 containing four intentional faults: image typo, exit-1 crash, missing ConfigMap, and misconfigured service selector.',
        content: brokenStackManifest,
      },
      {
        filename: 'configmap-fix.yaml',
        language: 'yaml',
        description:
          'ConfigMap app-config in namespace atlas-lab-13 providing the missing APP_MODE configuration key.',
        content: configmapFixManifest,
      },
      {
        filename: 'service-fix.yaml',
        language: 'yaml',
        description:
          'Corrected Service broken-svc in namespace atlas-lab-13 with selector app: broken-web matching the backend Pod labels.',
        content: serviceFixManifest,
      },
    ],
    tasks: [
      {
        id: 'task-1-deploy-and-observe-failing-stack',
        title: 'Verify Context, Create Namespace atlas-lab-13, and Observe Broken Stack',
        instructions:
          'Confirm that your kubectl context targets kind-atlas-lab, create the dedicated namespace atlas-lab-13, apply broken-stack.yaml containing four intentional failure modes, and inspect the resulting pod statuses and cluster events.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl config current-context',
              powershell: 'kubectl config current-context',
            },
            description: 'Confirm the active kubectl context is kind-atlas-lab.',
            expectedOutput: 'kind-atlas-lab',
          },
          {
            command: 'kubectl create namespace atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl create namespace atlas-lab-13',
              powershell: 'kubectl create namespace atlas-lab-13',
            },
            description: 'Create isolated namespace atlas-lab-13 for troubleshooting exercises.',
            expectedOutput: 'namespace/atlas-lab-13 created',
          },
          {
            command: 'kubectl apply -f broken-stack.yaml',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl apply -f broken-stack.yaml',
              powershell: 'kubectl apply -f broken-stack.yaml',
            },
            description: 'Apply the multi-tier broken application stack to namespace atlas-lab-13.',
            expectedOutput:
              'deployment.apps/broken-web created\ndeployment.apps/crash-worker created\ndeployment.apps/config-consumer created\nservice/broken-svc created',
          },
          {
            command: 'kubectl get pods -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get pods -n atlas-lab-13',
              powershell: 'kubectl get pods -n atlas-lab-13',
            },
            description:
              'Observe the non-ready status of the deployed pods in namespace atlas-lab-13 (Note: Pod name suffixes and AGE values are dynamically assigned by Kubernetes).',
            expectedOutput:
              'NAME                          READY   STATUS                       RESTARTS   AGE\nbroken-web-<pod-id>           0/1     ImagePullBackOff             0          <age>\nconfig-consumer-<pod-id>      0/1     CreateContainerConfigError   0          <age>\ncrash-worker-<pod-id>         0/1     CrashLoopBackOff             ...        <age>',
          },
          {
            command: 'kubectl get events -n atlas-lab-13 --sort-by=.metadata.creationTimestamp',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get events -n atlas-lab-13 --sort-by=.metadata.creationTimestamp',
              powershell: 'kubectl get events -n atlas-lab-13 --sort-by=.metadata.creationTimestamp',
            },
            description:
              'List cluster events in chronological order to observe the underlying failure causes (Note: LAST SEEN ages and Pod name suffixes are dynamic).',
            expectedOutput:
              'LAST SEEN   TYPE      REASON      OBJECT                       MESSAGE\n<age>       Warning   Failed      pod/broken-web-<pod-id>      Failed to pull image "nginx:1.27-alpien"\n<age>       Warning   BackOff     pod/broken-web-<pod-id>      Back-off pulling image "nginx:1.27-alpien"\n<age>       Warning   BackOff     pod/crash-worker-<pod-id>    Back-off restarting failed container\n<age>       Warning   Failed      pod/config-consumer-<pod-id> Error: configmap "app-config" not found',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get pods -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get pods -n atlas-lab-13',
              powershell: 'kubectl get pods -n atlas-lab-13',
            },
            description:
              'Inspect workload statuses across the four deployments in namespace atlas-lab-13 (Note: Pod name suffixes and AGE values are dynamic).',
            expectedOutput:
              'NAME                          READY   STATUS                       RESTARTS   AGE\nbroken-web-<pod-id>           0/1     ImagePullBackOff             0          <age>\nconfig-consumer-<pod-id>      0/1     CreateContainerConfigError   0          <age>\ncrash-worker-<pod-id>         0/1     CrashLoopBackOff             ...        <age>',
          },
        ],
        hints: [
          'Always verify the active context before creating or modifying cluster objects to avoid impacting unintended clusters.',
          'Kubectl get events surfaces kubelet-level warnings that clarify why a pod entered a failure state before you dive into pod logs.',
        ],
        validationChecklist: [
          'Confirmed active context is kind-atlas-lab before applying resources.',
          'Created namespace atlas-lab-13 without errors.',
          'Applied broken-stack.yaml containing the 3 deployments and 1 service.',
          'Observed three distinct failure statuses across the workloads: ImagePullBackOff, CrashLoopBackOff, and CreateContainerConfigError.',
        ],
      },
      {
        id: 'task-2-diagnose-and-fix-container-faults',
        title: 'Diagnose and Resolve Container Image and CrashLoopBackOff Faults',
        instructions:
          'Investigate the ImagePullBackOff error on broken-web using kubectl describe pod, patch the image tag to nginx:1.27-alpine, examine crash-worker failure logs using kubectl logs --previous, and patch the container args to prevent the process from terminating.',
        commands: [
          {
            command: 'kubectl describe pod -l app=broken-web -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl describe pod -l app=broken-web -n atlas-lab-13',
              powershell: 'kubectl describe pod -l app=broken-web -n atlas-lab-13',
            },
            description:
              'Inspect the describe output and events for broken-web to find the malformed image tag (Note: Event Age values are dynamic).',
            expectedOutput:
              'Events:\n  Type     Reason   Age    From               Message\n  ----     ------   ----   ----               -------\n  Normal   Pulling  <age>  kubelet            Pulling image "nginx:1.27-alpien"\n  Warning  Failed   <age>  kubelet            Failed to pull image "nginx:1.27-alpien": rpc error: code = NotFound\n  Warning  Failed   <age>  kubelet            Error: ErrImagePull\n  Normal   BackOff  <age>  kubelet            Back-off pulling image "nginx:1.27-alpien"',
          },
          {
            command: 'kubectl set image deployment/broken-web web=nginx:1.27-alpine -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl set image deployment/broken-web web=nginx:1.27-alpine -n atlas-lab-13',
              powershell: 'kubectl set image deployment/broken-web web=nginx:1.27-alpine -n atlas-lab-13',
            },
            description: 'Update deployment broken-web to use the valid pinned image tag nginx:1.27-alpine.',
            expectedOutput: 'deployment.apps/broken-web image updated',
          },
          {
            command: 'kubectl rollout status deployment/broken-web -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl rollout status deployment/broken-web -n atlas-lab-13',
              powershell: 'kubectl rollout status deployment/broken-web -n atlas-lab-13',
            },
            description: 'Wait for the rolling update of broken-web to reach Ready status.',
            expectedOutput: 'deployment "broken-web" successfully rolled out',
          },
          {
            command: 'kubectl logs -l app=crash-worker -n atlas-lab-13 --previous',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl logs -l app=crash-worker -n atlas-lab-13 --previous',
              powershell: 'kubectl logs -l app=crash-worker -n atlas-lab-13 --previous',
            },
            description: 'Check logs from the previous failed container instance of crash-worker.',
            expectedOutput: 'Worker process failed initializing state',
          },
          {
            command:
              'kubectl patch deployment crash-worker -n atlas-lab-13 --type=strategic -p \'{"spec":{"template":{"spec":{"containers":[{"name":"worker","command":["/bin/sh","-c"],"args":["while true; do sleep 3600; done"]}]}}}}\'',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl patch deployment crash-worker -n atlas-lab-13 --type=strategic -p \'{"spec":{"template":{"spec":{"containers":[{"name":"worker","command":["/bin/sh","-c"],"args":["while true; do sleep 3600; done"]}]}}}}\'',
              powershell:
                'kubectl patch deployment crash-worker -n atlas-lab-13 --type=strategic -p \'{"spec":{"template":{"spec":{"containers":[{"name":"worker","command":["/bin/sh","-c"],"args":["while true; do sleep 3600; done"]}]}}}}\'',
            },
            description: 'Patch crash-worker deployment command and arguments to a continuous background loop.',
            expectedOutput: 'deployment.apps/crash-worker patched',
          },
          {
            command: 'kubectl rollout status deployment/crash-worker -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl rollout status deployment/crash-worker -n atlas-lab-13',
              powershell: 'kubectl rollout status deployment/crash-worker -n atlas-lab-13',
            },
            description: 'Wait for crash-worker to stabilize in Running state.',
            expectedOutput: 'deployment "crash-worker" successfully rolled out',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get pods -l app=broken-web -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get pods -l app=broken-web -n atlas-lab-13',
              powershell: 'kubectl get pods -l app=broken-web -n atlas-lab-13',
            },
            description:
              'Confirm broken-web pod is Running and Ready following image correction (Note: Pod name suffix and AGE are dynamic).',
            expectedOutput: 'NAME                    READY   STATUS    RESTARTS   AGE\nbroken-web-<pod-id>     1/1     Running   0          <age>',
          },
        ],
        hints: [
          'The --previous flag on kubectl logs retrieves the stdout/stderr from the container instance that crashed right before the current restart.',
          'Kubectl set image provides a quick imperative way to update container images without modifying local YAML files.',
        ],
        validationChecklist: [
          'Identified the misspelling "nginx:1.27-alpien" in broken-web pod events.',
          'Successfully patched broken-web deployment with image nginx:1.27-alpine.',
          'Retrieved previous crash log message "Worker process failed initializing state" using --previous.',
          'Patched crash-worker command/args to an enduring loop and confirmed pod is 1/1 Running.',
        ],
      },
      {
        id: 'task-3-diagnose-and-fix-config-fault',
        title: 'Diagnose and Resolve CreateContainerConfigError',
        instructions:
          'Investigate the CreateContainerConfigError on config-consumer using kubectl describe pod, inspect the missing ConfigMap reference, create the missing app-config ConfigMap from configmap-fix.yaml, and observe the pod automatically starting.',
        commands: [
          {
            command: 'kubectl describe pod -l app=config-consumer -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl describe pod -l app=config-consumer -n atlas-lab-13',
              powershell: 'kubectl describe pod -l app=config-consumer -n atlas-lab-13',
            },
            description:
              'Describe config-consumer pod to inspect why container creation is blocked (Note: Event Age is dynamic).',
            expectedOutput:
              'Events:\n  Type     Reason   Age    From     Message\n  ----     ------   ----   ----     -------\n  Warning  Failed   <age>  kubelet  Error: configmap "app-config" not found',
          },
          {
            command: 'kubectl apply -f configmap-fix.yaml',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl apply -f configmap-fix.yaml',
              powershell: 'kubectl apply -f configmap-fix.yaml',
            },
            description: 'Create the required ConfigMap app-config providing APP_MODE in namespace atlas-lab-13.',
            expectedOutput: 'configmap/app-config created',
          },
          {
            command: 'kubectl rollout status deployment/config-consumer -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl rollout status deployment/config-consumer -n atlas-lab-13',
              powershell: 'kubectl rollout status deployment/config-consumer -n atlas-lab-13',
            },
            description: 'Verify deployment config-consumer successfully transitions to running replicas.',
            expectedOutput: 'deployment "config-consumer" successfully rolled out',
          },
          {
            command: 'kubectl get pods -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get pods -n atlas-lab-13',
              powershell: 'kubectl get pods -n atlas-lab-13',
            },
            description:
              'Confirm all three workload deployments in namespace atlas-lab-13 are 1/1 Running (Note: Pod name suffixes and AGE values are dynamic).',
            expectedOutput:
              'NAME                          READY   STATUS    RESTARTS   AGE\nbroken-web-<pod-id>           1/1     Running   0          <age>\nconfig-consumer-<pod-id>      1/1     Running   0          <age>\ncrash-worker-<pod-id>         1/1     Running   0          <age>',
          },
        ],
        hints: [
          'CreateContainerConfigError indicates that the kubelet cannot build the container configuration due to missing external dependencies like ConfigMaps or Secrets.',
          'Once the missing ConfigMap is created in the matching namespace, kubelet automatically picks it up on the next sync loop without requiring a manual pod delete.',
        ],
        validationChecklist: [
          'Identified the missing ConfigMap "app-config" through describe pod event logs.',
          'Applied configmap-fix.yaml containing key APP_MODE="production" in namespace atlas-lab-13.',
          'Observed config-consumer container launch automatically without pod restarts.',
          'Confirmed all three deployments in namespace atlas-lab-13 are in Running 1/1 state.',
        ],
      },
      {
        id: 'task-4-diagnose-and-fix-service-and-dns-fault',
        title: 'Diagnose and Resolve Service Endpoints Mismatch and Verify Resolution',
        instructions:
          'Inspect Service broken-svc to diagnose why it has no active endpoints (<none>), compare its selector with Pod labels, apply service-fix.yaml to correct the label selector, verify endpoints are populated, and confirm HTTP reachability via a temporary curl pod.',
        commands: [
          {
            command: 'kubectl get endpoints broken-svc -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get endpoints broken-svc -n atlas-lab-13',
              powershell: 'kubectl get endpoints broken-svc -n atlas-lab-13',
            },
            description:
              'Check endpoints for Service broken-svc to reveal missing backend pod targets (Note: AGE value is dynamic; <none> indicates no backend pods match the selector).',
            expectedOutput: 'NAME         ENDPOINTS   AGE\nbroken-svc   <none>      <age>',
          },
          {
            command: 'kubectl get service broken-svc -n atlas-lab-13 -o jsonpath="{.spec.selector}"',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get service broken-svc -n atlas-lab-13 -o jsonpath="{.spec.selector}"',
              powershell: 'kubectl get service broken-svc -n atlas-lab-13 -o jsonpath="{.spec.selector}"',
            },
            description: 'Display the selector configured on Service broken-svc.',
            expectedOutput: '{"app":"web-broken"}',
          },
          {
            command: 'kubectl get pods -n atlas-lab-13 --show-labels',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get pods -n atlas-lab-13 --show-labels',
              powershell: 'kubectl get pods -n atlas-lab-13 --show-labels',
            },
            description:
              'Compare Pod labels with the Service selector to identify the discrepancy (Note: Pod name suffixes, AGE, and template hash labels are dynamic).',
            expectedOutput:
              'NAME                          READY   STATUS    RESTARTS   AGE   LABELS\nbroken-web-<pod-id>           1/1     Running   0          <age> app=broken-web,pod-template-hash=<hash>\nconfig-consumer-<pod-id>      1/1     Running   0          <age> app=config-consumer,pod-template-hash=<hash>\ncrash-worker-<pod-id>         1/1     Running   0          <age> app=crash-worker,pod-template-hash=<hash>',
          },
          {
            command: 'kubectl apply -f service-fix.yaml',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl apply -f service-fix.yaml',
              powershell: 'kubectl apply -f service-fix.yaml',
            },
            description: 'Apply service-fix.yaml to update selector to app: broken-web.',
            expectedOutput: 'service/broken-svc configured',
          },
          {
            command: 'kubectl get endpoints broken-svc -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get endpoints broken-svc -n atlas-lab-13',
              powershell: 'kubectl get endpoints broken-svc -n atlas-lab-13',
            },
            description:
              'Verify that the Service endpoint controller has mapped the backend Pod IP (Note: Pod IP and AGE are dynamically allocated).',
            expectedOutput: 'NAME         ENDPOINTS        AGE\nbroken-svc   <pod-ip>:80      <age>',
          },
          {
            command:
              'kubectl run curl-test --image=curlimages/curl:8.6.0 --restart=Never --rm -i --attach -n atlas-lab-13 -- curl -s -I http://broken-svc.atlas-lab-13.svc.cluster.local',
            platform: 'any',
            platformVariants: {
              bash:
                'kubectl run curl-test --image=curlimages/curl:8.6.0 --restart=Never --rm -i --attach -n atlas-lab-13 -- curl -s -I http://broken-svc.atlas-lab-13.svc.cluster.local',
              powershell:
                'kubectl run curl-test --image=curlimages/curl:8.6.0 --restart=Never --rm -i --attach -n atlas-lab-13 -- curl -s -I http://broken-svc.atlas-lab-13.svc.cluster.local',
            },
            description:
              'Run an ephemeral curl container to verify in-cluster DNS and HTTP connectivity to broken-svc (Note: Date header timestamp is dynamic).',
            expectedOutput:
              'HTTP/1.1 200 OK\nServer: nginx/...\nDate: <dynamic-timestamp>\nContent-Type: text/html\nContent-Length: <length>\nConnection: keep-alive\npod "curl-test" deleted',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get endpoints broken-svc -n atlas-lab-13',
            platform: 'any',
            platformVariants: {
              bash: 'kubectl get endpoints broken-svc -n atlas-lab-13',
              powershell: 'kubectl get endpoints broken-svc -n atlas-lab-13',
            },
            description:
              'Confirm that the Service endpoint controller has mapped the backend Pod IP (Note: Pod IP and AGE are dynamically allocated).',
            expectedOutput: 'NAME         ENDPOINTS        AGE\nbroken-svc   <pod-ip>:80      <age>',
          },
        ],
        hints: [
          'A Service without endpoints usually points to a label mismatch between Service spec.selector and Pod template metadata.labels, or pods failing readiness probes.',
          'Kubernetes ClusterIP Services are resolved via CoreDNS using the FQDN: <service>.<namespace>.svc.cluster.local.',
        ],
        validationChecklist: [
          'Observed empty endpoints (<none>) on Service broken-svc prior to remediation.',
          'Identified the selector inversion (app: web-broken vs app: broken-web) using jsonpath and pod label listing.',
          'Applied service-fix.yaml with corrected selector matching broken-web pods.',
          'Confirmed endpoints populated and observed in-cluster HTTP response 200 OK via curl-test pod.',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'image-pull-backoff-unresolvable-tag',
        symptom: 'Pod status is ImagePullBackOff or ErrImagePull after applying deployment',
        likelyCause: 'Typo in container image repository or tag name, or image does not exist in registry',
        diagnosticSteps: [
          'Inspect pod Events using kubectl describe pod to see the exact image string requested',
          'Check the container image specification in deployment YAML for spelling errors',
          'Confirm the container image tag exists on Docker Hub or target registry',
        ],
        diagnosticCommand: 'kubectl describe pod -l app=broken-web -n atlas-lab-13',
        resolution:
          'Patch the deployment with the correct pinned tag using kubectl set image deployment/<name> <container>=<image:tag> or update the YAML manifest.',
      },
      {
        id: 'crashloopbackoff-nonzero-exit',
        symptom: 'Pod transitions to CrashLoopBackOff with repeatedly incrementing restart count',
        likelyCause: 'Container entrypoint process exited with non-zero status code or failed initialization',
        diagnosticSteps: [
          'Retrieve previous container exit logs using kubectl logs <pod> --previous',
          'Inspect Last State and Exit Code in kubectl describe pod output',
          'Verify container command, args, and required runtime environment variables',
        ],
        diagnosticCommand: 'kubectl logs -l app=crash-worker -n atlas-lab-13 --previous',
        resolution:
          'Fix the underlying application error or patch container command/args to prevent early termination.',
      },
      {
        id: 'createcontainerconfigerror-missing-configmap',
        symptom: 'Pod is stuck in CreateContainerConfigError or CreateContainerError state',
        likelyCause: 'A ConfigMap or Secret referenced in container env or envFrom does not exist in the namespace',
        diagnosticSteps: [
          'Check Warning events in kubectl describe pod output for missing object names',
          'Verify whether the referenced ConfigMap exists via kubectl get configmaps -n <namespace>',
          'Verify that key names defined in configMapKeyRef match the ConfigMap data block exactly',
        ],
        diagnosticCommand: 'kubectl describe pod -l app=config-consumer -n atlas-lab-13',
        resolution:
          'Create the required ConfigMap with matching keys in the target namespace. The kubelet will automatically start the container on its next sync.',
      },
      {
        id: 'service-endpoints-empty-none',
        symptom: 'ClusterIP Service is unreachable or returns connection refused, and endpoints list is <none>',
        likelyCause: 'Service spec.selector does not match labels on any pods, or backend pods are not in Ready condition',
        diagnosticSteps: [
          'Check endpoints using kubectl get endpoints <service-name> -n <namespace>',
          'Inspect spec.selector using kubectl get svc <service-name> -o yaml',
          'Compare selector labels against running pod labels with kubectl get pods --show-labels',
        ],
        diagnosticCommand: 'kubectl get endpoints broken-svc -n atlas-lab-13',
        resolution:
          'Update the Service spec.selector to match the Pod template metadata.labels, or resolve pod readiness probe failures.',
      },
    ],
    cleanupInstructions:
      'Run the teardown command below to delete namespace atlas-lab-13 and all resources created during this troubleshooting lab.',
    cleanupWarning:
      'Deleting namespace atlas-lab-13 deletes all Deployments, Pods, ConfigMaps, and Services created in this lab.',
    cleanupSteps: [
      {
        description: 'Delete namespace atlas-lab-13 and all workloads and services within it',
        command: 'kubectl delete namespace atlas-lab-13',
        platform: 'any',
        effect: 'Removes the atlas-lab-13 namespace and completely purges all lab resources.',
        destructive: true,
      },
    ],
  } satisfies HandsOnLab,
};

export const content: ConceptContentModule = {
  lessons: {
    'the-ladder': theLadder,
  },
  labs: {
    'k8s-lab-13-troubleshooting-observability': troubleshootingObservabilityLab,
  },
  simulations: {},
};
