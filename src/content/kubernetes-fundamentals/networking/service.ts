import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import { serviceNetworkingScene } from '../scenes';

const serviceAbstraction: LessonBody = {
  learningObjectives: [
    'Explain the problem Services solve — Pods are ephemeral, their IPs change',
    'Describe what a Service provides on top of Pod networking',
  ],
  sections: [
    {
      heading: 'Pods are cattle. Services are their address.',
      blocks: [
        {
          type: 'paragraph',
          text: 'Pods come and go. Their IPs are not stable — a restart gives a Pod a new IP; a Deployment rolling update replaces every Pod with a new one. If service A hardcoded the IPs of service B\'s Pods, every restart of B would break A. The Service abstraction fixes this: you give a Service a stable name and a stable virtual IP, and the control plane keeps the set of backing Pods up to date automatically.',
        },
        {
          type: 'list',
          items: [
            'Stable ClusterIP: a virtual IP that does not change for the Service\'s lifetime, even as its backing Pods churn.',
            'Stable DNS name: web.default.svc.cluster.local resolves to that ClusterIP from inside the cluster.',
            'Load balancing: traffic to the ClusterIP is spread across the current set of healthy backing Pods.',
            'A level of indirection that turns Pod churn from a caller\'s problem into the control plane\'s problem.',
          ],
        },
      ],
    },
  ],
  visualization: serviceNetworkingScene,
};

const endpointsAndSelectors: LessonBody = {
  learningObjectives: ['Describe how a Service finds its backing Pods via label selector'],
  sections: [
    {
      heading: 'Selector ↔ Pod labels',
      blocks: [
        {
          type: 'paragraph',
          text: 'A Service has a selector (e.g. app=web). The Endpoints controller watches both the Service and all Pods. For every Pod whose labels match the selector *and* that is ready, its IP is added to the Service\'s Endpoints (or EndpointSlice) object. kube-proxy reads EndpointSlices on every node and programs load-balancing rules.',
        },
        {
          type: 'code',
          language: 'yaml',
          caption: 'A Service with a selector',
          code: `apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 8080`,
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'EndpointSlice replaced the single Endpoints object at scale: a Service with 2000 Pods used to produce one giant Endpoints object that every kube-proxy had to re-fetch on every change. EndpointSlice splits it into shards (up to 100 endpoints each by default) so changes are localized. The "Endpoints" object still exists for compatibility; EndpointSlice is what actually drives routing on modern clusters.',
        },
      ],
    },
    {
      heading: 'Readiness matters',
      blocks: [
        {
          type: 'paragraph',
          text: 'Only Pods with Ready=true appear in a Service\'s EndpointSlice. This is how readiness probes drain traffic: a Pod that starts failing its readiness probe is removed from Endpoints within seconds, without any pod deletion. The Service stops sending traffic to it until it reports ready again. This is the mechanism that lets rolling updates be safe.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'service-kc-1',
      type: 'single-choice',
      prompt: 'A Service has selector app=web. A Pod with label app=web starts failing its readiness probe. What happens to Service traffic for that Pod?',
      difficulty: 'intermediate',
      learningObjective: 'Describe how a Service finds its backing Pods via label selector',
      options: [
        { id: 'a', label: 'The Pod is removed from the Service\'s EndpointSlice; kube-proxy on every node stops sending it traffic', correct: true, explanation: 'Correct. Readiness is the knob for draining traffic from a Pod without deleting it.' },
        { id: 'b', label: 'The Pod is deleted and recreated', correct: false, explanation: 'Readiness failure does not delete a Pod; only liveness failure does that.' },
        { id: 'c', label: 'Nothing — Services ignore readiness', correct: false, explanation: 'This is the opposite of what happens.' },
      ],
    },
  ],
};

const servicesAndNetworkingLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '40 minutes',
  description:
    'Expose a multi-replica backend Deployment through ClusterIP and NodePort Services in namespace atlas-lab-06, inspect Endpoints and EndpointSlices, test CoreDNS service discovery from an in-cluster client Pod, and diagnose a broken Service with selector and targetPort mismatches.',
  learningObjectives: [
    'Expose Pods stably via `ClusterIP` and `NodePort` Services and inspect `Endpoints` / `EndpointSlices`.',
    'Verify internal DNS resolution (`<service>.<namespace>.svc.cluster.local`) via CoreDNS from an in-cluster client Pod.',
    'Diagnose a broken Service caused by a label-selector or `targetPort` mismatch.',
  ],
  prerequisites: [
    {
      type: 'knowledge',
      label: 'Lab 5: Deployments and ReplicaSets',
      id: 'k8s-lab-05-deployments-and-replicasets',
      description: 'Comfort deploying multi-replica workloads and inspecting Pod labels and readiness.',
    },
    {
      type: 'concept',
      label: 'Pod Networking',
      id: 'pod-networking',
      description: 'How every Pod receives a unique cluster-routable IP address from the CNI plugin.',
    },
    {
      type: 'concept',
      label: 'Services',
      id: 'service',
      description: 'How a Service provides a stable virtual IP and tracks backing Pods via label selectors and EndpointSlices.',
    },
    {
      type: 'concept',
      label: 'ClusterIP Services',
      id: 'clusterip',
      description: 'In-cluster virtual IP routing programmed by kube-proxy across healthy endpoints.',
    },
    {
      type: 'concept',
      label: 'NodePort Services',
      id: 'nodeport',
      description: 'How NodePort reserves a static port (30000-32767) on every cluster node and forwards to the ClusterIP.',
    },
    {
      type: 'concept',
      label: 'CoreDNS',
      id: 'coredns',
      description: 'How CoreDNS resolves <service>.<namespace>.svc.cluster.local queries inside the cluster.',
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
        filename: 'backend-deployment.yaml',
        language: 'yaml',
        description:
          'Namespace atlas-lab-06 and a 2-replica echo-backend Deployment running nginx:1.27-alpine on containerPort 80 with labels app=echo-backend and tier=api.',
        content: `apiVersion: v1
kind: Namespace
metadata:
  name: atlas-lab-06
  labels:
    lab: services-and-networking
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: echo-backend
  namespace: atlas-lab-06
  labels:
    app: echo-backend
    tier: api
spec:
  replicas: 2
  selector:
    matchLabels:
      app: echo-backend
      tier: api
  template:
    metadata:
      labels:
        app: echo-backend
        tier: api
    spec:
      containers:
        - name: nginx
          image: nginx:1.27-alpine
          ports:
            - name: http
              containerPort: 80
`,
      },
      {
        filename: 'services.yaml',
        language: 'yaml',
        description:
          'A ClusterIP Service (echo-svc) on port 80 -> targetPort 80 and a NodePort Service (echo-nodeport) on port 80 -> targetPort 80 -> nodePort 30080 in namespace atlas-lab-06.',
        content: `apiVersion: v1
kind: Service
metadata:
  name: echo-svc
  namespace: atlas-lab-06
  labels:
    app: echo-backend
spec:
  type: ClusterIP
  selector:
    app: echo-backend
    tier: api
  ports:
    - name: http
      protocol: TCP
      port: 80
      targetPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: echo-nodeport
  namespace: atlas-lab-06
  labels:
    app: echo-backend
spec:
  type: NodePort
  selector:
    app: echo-backend
    tier: api
  ports:
    - name: http
      protocol: TCP
      port: 80
      targetPort: 80
      nodePort: 30080
`,
      },
      {
        filename: 'broken-service.yaml',
        language: 'yaml',
        description:
          'An intentionally misconfigured Service (echo-broken-svc) in namespace atlas-lab-06 with a mismatched label selector (app: wrong-backend) and wrong targetPort (9090).',
        content: `apiVersion: v1
kind: Service
metadata:
  name: echo-broken-svc
  namespace: atlas-lab-06
spec:
  type: ClusterIP
  selector:
    # Intentional bug 1: no Pods in atlas-lab-06 have label app=wrong-backend
    app: wrong-backend
  ports:
    - name: http
      protocol: TCP
      port: 80
      # Intentional bug 2: nginx containers listen on port 80, not 9090
      targetPort: 9090
`,
      },
    ],
    tasks: [
      {
        id: 'lab-06-task-1-deploy-and-inspect-endpoints',
        title: 'Task 1: Deploy Backend Pods and Inspect ClusterIP, NodePort, and EndpointSlices',
        instructions:
          'Confirm your active kubeconfig context, save the three starter YAML files (`backend-deployment.yaml`, `services.yaml`, and `broken-service.yaml`), and apply `backend-deployment.yaml` and `services.yaml`. Once both `echo-backend` Pods are `Running` and `Ready`, inspect the Services, Endpoints, and EndpointSlices in `atlas-lab-06` to see how the control plane populates the two Pod IPs under both Services.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            description: 'Confirm your kubectl context targets your local practice cluster.',
            expectedOutput: 'kind-atlas-lab (or your local cluster context name)',
          },
          {
            command: 'kubectl apply -f backend-deployment.yaml -f services.yaml',
            platform: 'any',
            description: 'Create namespace atlas-lab-06, the 2-replica echo-backend Deployment, and the ClusterIP and NodePort Services.',
            expectedOutput:
              'namespace/atlas-lab-06 created\ndeployment.apps/echo-backend created\nservice/echo-svc created\nservice/echo-nodeport created',
          },
          {
            command: 'kubectl get pods -n atlas-lab-06 -o wide',
            platform: 'any',
            description: 'List the two echo-backend Pods and note their individual Pod IP addresses.',
            expectedOutput:
              'NAME                            READY   STATUS    RESTARTS   AGE   IP           NODE\necho-backend-7c8d9f5b6-4m2qz    1/1     Running   0          20s   10.244.1.5   atlas-lab-worker\necho-backend-7c8d9f5b6-9x7lp    1/1     Running   0          20s   10.244.2.6   atlas-lab-worker2',
          },
          {
            command: 'kubectl get svc,endpoints,endpointslices -n atlas-lab-06',
            platform: 'any',
            description: 'Inspect the ClusterIP and NodePort Services alongside their dynamically populated Endpoints and EndpointSlices.',
            expectedOutput:
              'NAME                    TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)        AGE\nservice/echo-nodeport   NodePort    10.96.184.212   <none>        80:30080/TCP   25s\nservice/echo-svc        ClusterIP   10.96.142.19    <none>        80/TCP         25s\n\nNAME                      ENDPOINTS                       AGE\nendpoints/echo-nodeport   10.244.1.5:80,10.244.2.6:80     25s\nendpoints/echo-svc        10.244.1.5:80,10.244.2.6:80     25s\n\nNAME                                                 ADDRESSTYPE   PORTS   ENDPOINTS               AGE\nendpointslice.discovery.k8s.io/echo-nodeport-8k2m9   IPv4          80      10.244.1.5,10.244.2.6   25s\nendpointslice.discovery.k8s.io/echo-svc-4p9x2        IPv4          80      10.244.1.5,10.244.2.6   25s',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl describe svc echo-svc -n atlas-lab-06',
            platform: 'any',
            description: 'Confirm echo-svc lists Selector: app=echo-backend,tier=api and two active Endpoints on port 80.',
            expectedOutput: 'Selector: app=echo-backend,tier=api\nType: ClusterIP\nPort: http 80/TCP\nTargetPort: 80/TCP\nEndpoints: 10.244.1.5:80,10.244.2.6:80',
          },
        ],
        expectedOutput:
          'Both echo-svc and echo-nodeport receive stable ClusterIPs, and their Endpoints and EndpointSlices automatically list the two Pod IPs (on port 80) from the echo-backend Deployment.',
        hints: [
          'Compare the IP addresses in `kubectl get pods -n atlas-lab-06 -o wide` with the `ENDPOINTS` column in `kubectl get endpoints,endpointslices -n atlas-lab-06` — they match exactly.',
          'Remember that a Service never routes traffic itself; kube-proxy watches these EndpointSlice objects and programs iptables/IPVS/nftables rules on every node.',
        ],
        validationChecklist: [
          'Applied backend-deployment.yaml and services.yaml in namespace atlas-lab-06',
          'Confirmed both echo-backend Pods are Running (1/1 Ready) with distinct Pod IPs',
          'Observed both Pod IPs registered inside the Endpoints and EndpointSlices for echo-svc and echo-nodeport',
        ],
      },
      {
        id: 'lab-06-task-2-coredns-and-clusterip-routing',
        title: 'Task 2: Test CoreDNS Resolution and In-Cluster ClusterIP Load Distribution',
        instructions:
          'Launch a temporary in-cluster client Pod (`busybox:1.36`) inside `atlas-lab-06` to query CoreDNS for both the short Service name (`echo-svc`) and the fully qualified domain name (`echo-svc.atlas-lab-06.svc.cluster.local`). Then issue HTTP requests against `http://echo-svc` and inspect the backend Pod logs. Note that Kubernetes Service load distribution across EndpointSlice Pod IPs is probabilistic per TCP connection (random selection in iptables mode by default), so across several requests both backend Pod IPs serve traffic rather than alternating in a strict deterministic round-robin order.',
        commands: [
          {
            command:
              'kubectl run dns-client -n atlas-lab-06 --rm -i --restart=Never --image=busybox:1.36 -- nslookup echo-svc.atlas-lab-06.svc.cluster.local',
            platform: 'any',
            description: 'Resolve the fully qualified Service DNS name via CoreDNS from an in-cluster busybox:1.36 Pod.',
            expectedOutput:
              'Server:    10.96.0.10\nAddress:   10.96.0.10:53\n\nName:      echo-svc.atlas-lab-06.svc.cluster.local\nAddress:   10.96.142.19',
          },
          {
            command:
              'kubectl run http-client -n atlas-lab-06 --rm -i --restart=Never --image=busybox:1.36 -- sh -c "for i in 1 2 3 4 5 6; do wget -qO- http://echo-svc > /dev/null && echo Request-OK-$i; done"',
            platform: 'any',
            description:
              'Send 6 consecutive HTTP connections to http://echo-svc so kube-proxy distributes connections across the backing EndpointSlice Pod IPs.',
            expectedOutput:
              'Request-OK-1\nRequest-OK-2\nRequest-OK-3\nRequest-OK-4\nRequest-OK-5\nRequest-OK-6',
          },
          {
            command: 'kubectl logs -n atlas-lab-06 -l app=echo-backend --prefix=true --tail=20',
            platform: 'any',
            description:
              'View recent HTTP access log entries prefixed with each Pod name to observe that traffic reached the backend Pods.',
            expectedOutput:
              '[pod/echo-backend-7c8d9f5b6-4m2qz/nginx] 10.244.2.9 - - [...] "GET / HTTP/1.1" 200 615 "-" "Wget"\n[pod/echo-backend-7c8d9f5b6-9x7lp/nginx] 10.244.2.9 - - [...] "GET / HTTP/1.1" 200 615 "-" "Wget"',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get svc kube-dns -n kube-system',
            platform: 'any',
            description: 'Inspect the cluster CoreDNS Service (named kube-dns for historical compatibility) in kube-system.',
            expectedOutput: 'NAME       TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)                  AGE\nkube-dns   ClusterIP   10.96.0.10   <none>        53/UDP,53/TCP,9153/TCP   1d',
          },
        ],
        expectedOutput:
          'nslookup resolves echo-svc.atlas-lab-06.svc.cluster.local to the ClusterIP of echo-svc using the CoreDNS server (10.96.0.10), and access logs from the echo-backend Pods show incoming HTTP GET requests distributed probabilistically across the two Pod IPs.',
        hints: [
          'Inside the same namespace (`atlas-lab-06`), `/etc/resolv.conf` includes `search atlas-lab-06.svc.cluster.local svc.cluster.local cluster.local`, so `http://echo-svc` automatically expands to `echo-svc.atlas-lab-06.svc.cluster.local`.',
          'Because iptables kube-proxy picks an endpoint with equal random probability (50% per Pod for 2 replicas) on each new TCP connection, 6 connections will usually hit both Pods, though not necessarily in an exact A-B-A-B sequence.',
        ],
        validationChecklist: [
          'Resolved echo-svc.atlas-lab-06.svc.cluster.local to the Service ClusterIP via CoreDNS',
          'Completed 6 in-cluster HTTP requests against http://echo-svc from busybox:1.36',
          'Inspected Pod logs with --prefix=true to observe requests served by the backing Pods',
        ],
      },
      {
        id: 'lab-06-task-3-test-nodeport-access',
        title: 'Task 3: Test External Reachability Through the NodePort Service (30080)',
        instructions:
          'The `echo-nodeport` Service exposes port `30080` on every cluster node (`80:30080/TCP`). If you created your kind cluster using Lab 1\'s `kind-cluster.yaml` (which pre-mapped containerPort `30080` to hostPort `30080`), you can reach `http://localhost:30080` directly from your host machine. If you are using Minikube (run `minikube service echo-nodeport -n atlas-lab-06 --url` to obtain the reachable tunnel/node URL) or a kind cluster without extraPortMappings, you can also test the Service deterministically via `kubectl get nodes -o wide` or `kubectl port-forward svc/echo-nodeport -n atlas-lab-06 8081:80`.',
        commands: [
          {
            command: 'kubectl get svc echo-nodeport -n atlas-lab-06',
            platform: 'any',
            description: 'Confirm echo-nodeport is of type NodePort and maps Service port 80 to nodePort 30080.',
            expectedOutput:
              'NAME            TYPE       CLUSTER-IP      EXTERNAL-IP   PORT(S)        AGE\necho-nodeport   NodePort   10.96.184.212   <none>        80:30080/TCP   3m',
          },
          {
            command: 'curl -i http://localhost:30080',
            platform: 'any',
            description:
              'Send an HTTP request from your host to localhost:30080 (works directly on kind clusters created with Lab 1 extraPortMappings for 30080, or Docker Desktop Kubernetes).',
            expectedOutput:
              'HTTP/1.1 200 OK\nServer: nginx/1.27.x\n...\n<title>Welcome to nginx!</title>',
          },
          {
            command: 'kubectl port-forward svc/echo-nodeport -n atlas-lab-06 8081:80',
            platform: 'any',
            description:
              'Fallback for clusters without host port 30080 mapped (or Minikube on macOS/Windows Docker driver): forward localhost:8081 to svc/echo-nodeport:80 (press Ctrl+C after testing with curl http://localhost:8081 in another terminal).',
            expectedOutput: 'Forwarding from 127.0.0.1:8081 -> 80\nForwarding from [::1]:8081 -> 80',
          },
        ],
        verificationCommands: [
          {
            command:
              'kubectl run nodeport-probe -n atlas-lab-06 --rm -i --restart=Never --image=busybox:1.36 -- wget -qO- http://echo-nodeport:80',
            platform: 'any',
            description: 'Confirm echo-nodeport also functions as a standard ClusterIP Service on port 80 inside the cluster.',
            expectedOutput: '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>...',
          },
        ],
        expectedOutput:
          'HTTP requests to port 30080 on the node (or via port-forward / minikube service --url) return the HTTP 200 Welcome to nginx! response from one of the echo-backend Pods.',
        hints: [
          'Every `NodePort` Service automatically allocates a `ClusterIP` first; `nodePort: 30080` simply adds a node-wide listener that forwards into that same `ClusterIP` and `EndpointSlice`.',
          'On Minikube, running `minikube service echo-nodeport -n atlas-lab-06 --url` prints the exact `http://<node-ip>:30080` or local tunnel URL for your driver.',
        ],
        validationChecklist: [
          'Inspected echo-nodeport PORT(S) mapping 80:30080/TCP',
          'Fetched the Nginx welcome page through localhost:30080 (or via minikube service --url / kubectl port-forward fallback)',
          'Confirmed echo-nodeport routes traffic to the echo-backend Pods',
        ],
      },
      {
        id: 'lab-06-task-4-diagnose-and-fix-broken-service',
        title: 'Task 4: Diagnose and Repair a Broken Service (Selector & targetPort Mismatch)',
        instructions:
          'Apply `broken-service.yaml` to create `echo-broken-svc` in `atlas-lab-06`. First inspect its `Endpoints` and `EndpointSlices`: because its selector (`app: wrong-backend`) matches zero Pods, `ENDPOINTS` is `<none>`. Next, patch ONLY the selector to `app: echo-backend` and notice that while 2 Pod IPs now appear in the `Endpoints` list, points are registered on port `9090` (`10.244.x.x:9090`) where nothing is listening — causing an immediate `Connection refused`! Finally, fix `targetPort` to `80` and confirm HTTP requests succeed.',
        commands: [
          {
            command: 'kubectl apply -f broken-service.yaml',
            platform: 'any',
            description: 'Apply the misconfigured Service manifest in atlas-lab-06.',
            expectedOutput: 'service/echo-broken-svc created',
          },
          {
            command: 'kubectl get endpoints echo-broken-svc -n atlas-lab-06',
            platform: 'any',
            description: 'Inspect the Endpoints object for echo-broken-svc and observe <none> because selector app=wrong-backend matches no Pods.',
            expectedOutput:
              'NAME              ENDPOINTS   AGE\necho-broken-svc   <none>      10s',
          },
          {
            command:
              'kubectl patch svc echo-broken-svc -n atlas-lab-06 --type=merge -p \'{"spec":{"selector":{"app":"echo-backend"}}}\'',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl patch svc echo-broken-svc -n atlas-lab-06 --type=merge -p \'{"spec":{"selector":{"app":"echo-backend"}}}\'',
              powershell:
                'kubectl patch svc echo-broken-svc -n atlas-lab-06 --type=merge -p "{\\"spec\\":{\\"selector\\":{\\"app\\":\\"echo-backend\\"}}}"',
            },
            description: 'Fix Bug 1 by patching the Service selector to app=echo-backend, while leaving targetPort at 9090.',
            expectedOutput: 'service/echo-broken-svc patched',
          },
          {
            command:
              'kubectl run broken-test -n atlas-lab-06 --rm -i --restart=Never --image=busybox:1.36 -- wget -qO- --timeout=3 http://echo-broken-svc',
            platform: 'any',
            description:
              'Attempt an HTTP connection while targetPort is still 9090 — observe Connection refused because nginx listens on port 80.',
            expectedOutput:
              'wget: can\'t connect to remote host (10.96.xxx.xxx:80): Connection refused\npod "broken-test" deleted\ncommand terminated with exit code 1',
          },
          {
            command:
              'kubectl patch svc echo-broken-svc -n atlas-lab-06 --type=json -p \'[{"op":"replace","path":"/spec/ports/0/targetPort","value":80}]\'',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl patch svc echo-broken-svc -n atlas-lab-06 --type=json -p \'[{"op":"replace","path":"/spec/ports/0/targetPort","value":80}]\'',
              powershell:
                'kubectl patch svc echo-broken-svc -n atlas-lab-06 --type=json -p "[{\\"op\\":\\"replace\\",\\"path\\":\\"/spec/ports/0/targetPort\\",\\"value\\":80}]"',
            },
            description: 'Fix Bug 2 by patching spec.ports[0].targetPort from 9090 to 80.',
            expectedOutput: 'service/echo-broken-svc patched',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get endpoints echo-broken-svc -n atlas-lab-06',
            platform: 'any',
            description: 'Confirm echo-broken-svc now lists two healthy endpoints on port 80.',
            expectedOutput:
              'NAME              ENDPOINTS                     AGE\necho-broken-svc   10.244.1.5:80,10.244.2.6:80   2m',
          },
          {
            command:
              'kubectl run fixed-test -n atlas-lab-06 --rm -i --restart=Never --image=busybox:1.36 -- wget -qO- http://echo-broken-svc',
            platform: 'any',
            description: 'Confirm HTTP requests to http://echo-broken-svc now return the Nginx welcome page.',
            expectedOutput: '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>...',
          },
        ],
        expectedOutput:
          'Fixing the selector populates the 2 Pod IPs in Endpoints, and fixing targetPort to 80 updates the endpoints from :9090 to :80 so in-cluster HTTP requests succeed.',
        hints: [
          'Whenever a Service fails, always check `kubectl get endpoints <service-name>` first: `<none>` means a label selector or Pod Readiness problem; populated IPs with `Connection refused` means a `targetPort` or container listening-address problem.',
          'You can also edit `broken-service.yaml` locally to set `app: echo-backend` and `targetPort: 80` and run `kubectl apply -f broken-service.yaml`.',
        ],
        validationChecklist: [
          'Observed ENDPOINTS <none> on echo-broken-svc before fixing the selector',
          'Observed Connection refused when selector matched but targetPort was 9090 instead of 80',
          'Repaired both selector and targetPort and confirmed 2 healthy :80 endpoints respond over HTTP',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-06-ts-endpoints-none',
        symptom: '`kubectl get endpoints <svc> -n atlas-lab-06` shows `<none>` in the ENDPOINTS column',
        likelyCause:
          'Either the Service `spec.selector` key-value pairs do not match the labels on any Pod in `atlas-lab-06`, or the matching Pods are not currently passing their Readiness checks (`READY 0/1`).',
        diagnosticCommand: 'kubectl describe svc echo-broken-svc -n atlas-lab-06',
        diagnosticSteps: [
          'Run `kubectl describe svc <svc> -n atlas-lab-06` and copy the exact `Selector:` key-value string.',
          'Run `kubectl get pods -n atlas-lab-06 -l <selector> --show-labels` to test whether any Ready Pods in the same namespace match that selector.',
        ],
        resolution:
          'Update the Service `spec.selector` so every key and value matches the Pod template labels (`app: echo-backend`), and ensure the backing Pods are `Running` and `Ready`.',
      },
      {
        id: 'lab-06-ts-targetport-connection-refused',
        symptom:
          'Endpoints are populated (`10.244.x.x:9090`), but requests to the Service fail with `Connection refused`',
        likelyCause:
          'The Service `spec.ports[*].targetPort` points to a port (`9090`) where the container process is not listening (Nginx listens on port `80`).',
        diagnosticCommand: 'kubectl get pods -n atlas-lab-06 -o jsonpath="{.items[*].spec.containers[*].ports}"',
        diagnosticSteps: [
          'Compare `TargetPort` in `kubectl describe svc <svc> -n atlas-lab-06` against the `containerPort` where the application inside the Pod actually binds.',
          'Check `kubectl get endpoints <svc> -n atlas-lab-06` to see which port number is appended to each Pod IP.',
        ],
        resolution:
          'Patch or re-apply the Service so `targetPort` matches the container\'s listening port (`80`).',
      },
      {
        id: 'lab-06-ts-cross-namespace-nxdomain',
        symptom:
          '`nslookup echo-svc` fails with `server can\'t find echo-svc: NXDOMAIN` when run from a Pod in the `default` namespace',
        likelyCause:
          'Short Service names (`echo-svc`) only resolve within the same namespace as the client Pod because `/etc/resolv.conf` scopes the first DNS search domain to `<client-namespace>.svc.cluster.local`.',
        diagnosticCommand:
          'kubectl run dns-check -n atlas-lab-06 --rm -i --restart=Never --image=busybox:1.36 -- cat /etc/resolv.conf',
        diagnosticSteps: [
          'Check which namespace your client Pod is running in (`-n atlas-lab-06` vs `default`).',
          'Inspect `/etc/resolv.conf` inside the client Pod to see the `search` domain list injected by the kubelet.',
        ],
        resolution:
          'Either run your client Pod inside `-n atlas-lab-06` or query the cross-namespace FQDN `echo-svc.atlas-lab-06.svc.cluster.local`.',
      },
    ],
    cleanupInstructions:
      'Delete the `atlas-lab-06` namespace to remove the `echo-backend` Deployment, its Pods, and all three Services (`echo-svc`, `echo-nodeport`, and `echo-broken-svc`) along with their EndpointSlices.',
    cleanupWarning:
      'Deleting `namespace/atlas-lab-06` permanently removes all Services and workloads created in Lab 6.',
    cleanupSteps: [
      {
        description: 'Delete the atlas-lab-06 namespace and all Services and backend Pods',
        command: 'kubectl delete namespace atlas-lab-06',
        platform: 'any',
        effect: 'Deletes namespace atlas-lab-06 and all Services, EndpointSlices, Deployments, and Pods inside it',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'service-abstraction': serviceAbstraction,
    'endpoints-and-selectors': endpointsAndSelectors,
  },
  labs: {
    'k8s-lab-06-services-and-networking': servicesAndNetworkingLab,
  },
  simulations: {},
};
