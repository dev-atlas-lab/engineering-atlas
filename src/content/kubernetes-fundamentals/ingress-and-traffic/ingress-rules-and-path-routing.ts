import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import { ingressRoutingSimulation } from '../security-simulations';
import { renderIngressState } from '../security-simulation-views';
import { bindSimulation } from '../../../engines/lab/bind-simulation';

const hostAndPath: LessonBody = {
  learningObjectives: [
    'Match requests to rules by Host header and path',
    'Distinguish Prefix from Exact path matching',
  ],
  sections: [
    {
      heading: 'An Ingress is a short list of rules',
      blocks: [
        {
          type: 'code',
          language: 'yaml',
          code: `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop
spec:
  ingressClassName: nginx
  tls:
  - hosts: [shop.example.com]
    secretName: shop-tls
  rules:
  - host: shop.example.com
    http:
      paths:
      - path: /api
        pathType: Prefix
        backend: { service: { name: api, port: { number: 8080 } } }
      - path: /
        pathType: Prefix
        backend: { service: { name: web, port: { number: 80 } } }`,
        },
        {
          type: 'list',
          items: [
            'host — matched against the HTTP Host header (SNI for TLS). Omitted host matches any.',
            'path — the HTTP request path. Matched per pathType.',
            'pathType — Prefix (match this prefix followed by / or end of string), Exact (full-path match), ImplementationSpecific (legacy, controller-dependent).',
            'backend — the Service and port to forward to. The Service must exist and have Ready endpoints or the request returns 503.',
          ],
        },
      ],
    },
    {
      heading: 'Prefix has an exact-segment rule',
      blocks: [
        {
          type: 'paragraph',
          text: 'pathType: Prefix matches whole path segments. `/api` matches `/api`, `/api/orders`, `/api/`. It does NOT match `/apiculture` — the match must end on a segment boundary. This is a frequent misunderstanding.',
        },
      ],
    },
  ],
};

const rulePrecedence: LessonBody = {
  learningObjectives: ['Resolve ambiguous rule matches'],
  sections: [
    {
      heading: 'Longest prefix wins; Exact beats Prefix',
      blocks: [
        {
          type: 'paragraph',
          text: 'When multiple rules on the same host could match, the specification says:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'An Exact match wins over any Prefix match for the same path.',
            'Among Prefix matches, the longest match wins.',
            'If ties remain, controller-specific rules decide — most use the alphabetic ordering of the paths, but don\'t rely on this.',
          ],
        },
        {
          type: 'paragraph',
          text: 'Example: rules `/api` (Prefix), `/` (Prefix), and `/api/orders` (Exact). For `/api/orders` the Exact wins; for `/api/customers` the longest Prefix (`/api`) wins; for `/products` only `/` matches.',
        },
      ],
    },
    {
      heading: 'No match → 404',
      blocks: [
        {
          type: 'paragraph',
          text: 'If no rule matches, the controller typically returns 404 Not Found. Some controllers (nginx) allow a `default-backend` to catch unmatched requests — useful for a friendly error page but can hide misconfiguration. Missing-rule 404s look identical to missing-path 404s; always check `kubectl get ingress` first when debugging.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'ingress-kc-1',
      type: 'single-choice',
      prompt: 'An Ingress has two rules for host shop.example.com: `/api` (Prefix) → api Service, and `/` (Prefix) → web Service. A request arrives at `/api/orders`. Which backend handles it?',
      difficulty: 'intermediate',
      learningObjective: 'Resolve ambiguous rule matches',
      options: [
        { id: 'a', label: 'api Service — `/api` is the longer matching prefix', correct: true, explanation: 'Correct. Both rules match, but the longer prefix wins.' },
        { id: 'b', label: 'web Service — the first rule listed', correct: false, explanation: 'Ordering by appearance in the YAML is not the tiebreaker.' },
        { id: 'c', label: '404 — ambiguous', correct: false, explanation: 'The spec defines a deterministic tiebreaker (longest prefix, Exact first).' },
      ],
    },
  ],
};

const ingressLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '20 minutes',
  description:
    'Send simulated HTTPS and HTTP requests to a shared Ingress controller. Observe host/path matching, TLS termination, and the distinctive error codes for missing rules vs unhealthy backends.',
  learningObjectives: [
    'See longest-prefix matching decide between competing rules',
    'See 404 vs 502 vs 503 come from different failure modes',
    'See TLS misconfiguration surface as an application-visible error',
  ],
  prerequisites: [
    { type: 'knowledge', label: 'Ingress architecture', description: 'Read the controller lesson first.' },
  ],
  content: {
    simulationId: 'ingress-routing-simulator',
    instructions: [
      { id: 'step-1', label: 'Baseline route', description: 'host=shop.example.com, path=/api/orders, HTTPS, TLS enabled. api Service is healthy — expect 200 via rule /api.' },
      { id: 'step-2', label: 'Longest-prefix tiebreaker', description: 'Switch path to /products — no /api rule, falls through to / (web). Still 200.' },
      { id: 'step-3', label: 'No rule matches', description: 'Switch host to other.example.com. 404 at the controller; backend untouched.' },
      { id: 'step-4', label: 'Unhealthy backend', description: 'Set api backend has Ready endpoints = false. 502 Bad Gateway — rule matches but no endpoint to forward to.' },
      { id: 'step-5', label: 'Missing TLS cert', description: 'Disable TLS and send HTTPS. 421 Misdirected Request — no cert for this host.' },
    ],
    parameters: [],
    validationRules: [
      {
        id: 'deterministic',
        label: 'Every request yields a deterministic response code',
        check: (state) => {
          const s = state as { decision: { responseCode: number } | null };
          return s.decision === null || (s.decision.responseCode >= 100 && s.decision.responseCode < 600);
        },
      },
    ],
  },
};

const webBackendManifest = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-backend
  namespace: atlas-lab-12
  labels:
    app: web-backend
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web-backend
  template:
    metadata:
      labels:
        app: web-backend
    spec:
      containers:
        - name: http-echo
          image: hashicorp/http-echo:0.2.3
          args:
            - "-listen=:80"
            - "-text=Response from web-svc (path: /web)"
          ports:
            - name: http
              containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: web-svc
  namespace: atlas-lab-12
  labels:
    app: web-backend
spec:
  type: ClusterIP
  selector:
    app: web-backend
  ports:
    - name: http
      port: 80
      targetPort: 80
`;

const apiBackendManifest = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: api-backend
  namespace: atlas-lab-12
  labels:
    app: api-backend
spec:
  replicas: 2
  selector:
    matchLabels:
      app: api-backend
  template:
    metadata:
      labels:
        app: api-backend
    spec:
      containers:
        - name: http-echo
          image: hashicorp/http-echo:0.2.3
          args:
            - "-listen=:8080"
            - "-text=Response from api-svc (path: /api)"
          ports:
            - name: http
              containerPort: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: api-svc
  namespace: atlas-lab-12
  labels:
    app: api-backend
spec:
  type: ClusterIP
  selector:
    app: api-backend
  ports:
    - name: http
      port: 80
      targetPort: 8080
`;

const appIngressManifest = `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: app-ingress
  namespace: atlas-lab-12
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
spec:
  ingressClassName: nginx
  rules:
    - host: atlas.local
      http:
        paths:
          - path: /web
            pathType: Prefix
            backend:
              service:
                name: web-svc
                port:
                  number: 80
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: api-svc
                port:
                  number: 80
`;

const failingBackendManifest = `apiVersion: v1
kind: Service
metadata:
  name: unhealthy-svc
  namespace: atlas-lab-12
  labels:
    app: unhealthy
spec:
  type: ClusterIP
  selector:
    app: non-existent-workload
  ports:
    - name: http
      port: 80
      targetPort: 80
`;

const ingressAndRoutingLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '35 minutes',
  description:
    'Deploy an NGINX Ingress controller in a local cluster, configure host- and path-based routing rules for web and API microservices in namespace atlas-lab-12, verify path matching with curl, and diagnose routing failures including unmatched routes (404) and missing backend endpoints (503).',
  learningObjectives: [
    'Deploy and verify an NGINX Ingress controller on a local kind Kubernetes cluster.',
    'Expose multiple backend microservices through a single host using declarative path-based Ingress rules.',
    'Differentiate between Prefix and Exact path matching rules and understand route precedence.',
    'Diagnose HTTP routing errors by distinguishing controller-generated 404 Not Found from upstream 503 Service Unavailable errors.',
  ],
  prerequisites: [
    {
      type: 'knowledge',
      label: 'Lab 6: Services and Cluster Networking',
      id: 'k8s-lab-06-services-and-networking',
      description: 'Understanding ClusterIP Services, Endpoints, and in-cluster request routing.',
    },
    {
      type: 'concept',
      label: 'Ingress Architecture',
      id: 'ingress-architecture',
      description: 'Understanding the separation between the declarative Ingress spec and the Ingress controller runtime.',
    },
    {
      type: 'concept',
      label: 'Ingress Controller',
      id: 'ingress-controller',
      description: 'How an Ingress controller watches Ingress objects and dynamically configures reverse proxy upstreams.',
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
      {
        tool: 'kind (atlas-lab cluster)',
        version: '0.22+',
        installUrl: 'https://kind.sigs.k8s.io/docs/user/quick-start/',
        verifyCommand: 'kubectl cluster-info',
      },
    ],
    starterFiles: [
      {
        filename: 'web-backend.yaml',
        language: 'yaml',
        description:
          'Deployment and ClusterIP Service for web-backend in namespace atlas-lab-12 running hashicorp/http-echo on port 80.',
        content: webBackendManifest,
      },
      {
        filename: 'api-backend.yaml',
        language: 'yaml',
        description:
          'Deployment and ClusterIP Service for api-backend in namespace atlas-lab-12 running hashicorp/http-echo on port 8080.',
        content: apiBackendManifest,
      },
      {
        filename: 'app-ingress.yaml',
        language: 'yaml',
        description:
          'Ingress resource app-ingress routing atlas.local/web to web-svc and atlas.local/api to api-svc with ingressClassName nginx.',
        content: appIngressManifest,
      },
      {
        filename: 'failing-backend.yaml',
        language: 'yaml',
        description:
          'ClusterIP Service unhealthy-svc in namespace atlas-lab-12 with an intentionally unmatched selector to simulate missing endpoints.',
        content: failingBackendManifest,
      },
    ],
    tasks: [
      {
        id: 'task-1-kind-ingress-setup',
        title: 'Task 1: Verify Cluster Context and Deploy Kind NGINX Ingress Controller',
        instructions:
          'Confirm that your current kubectl context targets your local kind-atlas-lab cluster. In local kind environments, the NGINX Ingress controller requires specific node port-forwarding annotations so that host ports 80 and 443 route directly into the controller pod. Apply the kind-specific NGINX Ingress controller manifest and wait for the controller Pod to report condition Ready.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl config current-context',
            },
            description: 'Verify your active context is targeting the local kind cluster.',
            expectedOutput: 'kind-atlas-lab',
          },
          {
            command:
              'kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml',
            platform: 'any',
            platformVariants: {
              powershell:
                'kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml',
            },
            description: 'Apply the official kind NGINX Ingress controller manifest to namespace ingress-nginx.',
            expectedOutput: 'namespace/ingress-nginx created\nserviceaccount/ingress-nginx created\n...',
          },
          {
            command:
              'kubectl wait --namespace ingress-nginx --for=condition=ready pod --selector=app.kubernetes.io/component=controller --timeout=90s',
            platform: 'any',
            platformVariants: {
              powershell:
                'kubectl wait --namespace ingress-nginx --for=condition=ready pod --selector=app.kubernetes.io/component=controller --timeout=90s',
            },
            description: 'Wait for the ingress-nginx controller pod to report condition ready.',
            expectedOutput: 'pod/ingress-nginx-controller-... condition met',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get pods -n ingress-nginx -l app.kubernetes.io/component=controller',
            platform: 'any',
            description: 'Check that the controller pod is in Running status with 1/1 containers Ready.',
            expectedOutput: 'NAME                                        READY   STATUS    RESTARTS   AGE\ningress-nginx-controller-...               1/1     Running   0          45s',
          },
        ],
        hints: [
          'The kind NGINX Ingress manifest binds the controller container to hostPort 80 and 443, aligning with kind extraPortMappings configured during cluster setup.',
          'If the wait command times out on slower internet connections during the image pull, rerun the wait command or inspect progress via kubectl get pods -n ingress-nginx.',
        ],
        validationChecklist: [
          'The active kubectl context is confirmed as kind-atlas-lab.',
          'The NGINX Ingress controller manifest deploy.yaml has been applied to the cluster.',
          'The ingress-nginx-controller Pod is in Running state and ready to receive incoming traffic.',
        ],
      },
      {
        id: 'task-2-deploy-backends',
        title: 'Task 2: Create Namespace and Deploy Backend Workloads',
        instructions:
          'Create the dedicated namespace atlas-lab-12. Save web-backend.yaml and api-backend.yaml to your workspace and apply them. Both workloads deploy 2 replicas of hashicorp/http-echo behind ClusterIP Services (web-svc on port 80, api-svc on port 80 -> containerPort 8080). Verify that both deployments roll out successfully and that their corresponding Endpoints are populated with backing Pod IPs.',
        commands: [
          {
            command: 'kubectl create namespace atlas-lab-12',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl create namespace atlas-lab-12',
            },
            description: 'Create an isolated namespace for Lab 12 workloads.',
            expectedOutput: 'namespace/atlas-lab-12 created',
          },
          {
            command: 'kubectl apply -f web-backend.yaml',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl apply -f web-backend.yaml',
            },
            description: 'Deploy the web-backend Deployment and web-svc ClusterIP Service.',
            expectedOutput: 'deployment.apps/web-backend created\nservice/web-svc created',
          },
          {
            command: 'kubectl apply -f api-backend.yaml',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl apply -f api-backend.yaml',
            },
            description: 'Deploy the api-backend Deployment and api-svc ClusterIP Service.',
            expectedOutput: 'deployment.apps/api-backend created\nservice/api-svc created',
          },
          {
            command:
              'kubectl rollout status deployment/web-backend -n atlas-lab-12 && kubectl rollout status deployment/api-backend -n atlas-lab-12',
            platform: 'any',
            platformVariants: {
              powershell:
                'kubectl rollout status deployment/web-backend -n atlas-lab-12; kubectl rollout status deployment/api-backend -n atlas-lab-12',
            },
            description: 'Wait for both deployments to complete their replica rollouts.',
            expectedOutput:
              'deployment "web-backend" successfully rolled out\ndeployment "api-backend" successfully rolled out',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get endpoints web-svc api-svc -n atlas-lab-12',
            platform: 'any',
            description: 'Inspect endpoints to confirm both Services track 2 healthy Pod IPs.',
            expectedOutput:
              'NAME      ENDPOINTS                         AGE\nweb-svc   10.244.1.5:80,10.244.2.6:80       30s\napi-svc   10.244.1.7:8080,10.244.2.8:8080   30s',
          },
        ],
        hints: [
          'An Ingress cannot route traffic if the target Service has no endpoints. Always verify that kubectl get endpoints lists backing Pod IPs before configuring Ingress rules.',
          'Notice that api-backend listens on containerPort 8080 while api-svc exposes port 80 and maps targetPort to 8080.',
        ],
        validationChecklist: [
          'The namespace atlas-lab-12 is created.',
          'The web-backend Deployment has 2/2 replicas running and web-svc lists 2 active endpoints.',
          'The api-backend Deployment has 2/2 replicas running and api-svc lists 2 active endpoints.',
        ],
      },
      {
        id: 'task-3-configure-ingress',
        title: 'Task 3: Configure Ingress Routing Rules',
        instructions:
          'Save app-ingress.yaml to your workspace and apply it. This Ingress declares ingressClassName: nginx, targets virtual host atlas.local, and defines two Prefix routing rules: requests to /web route to web-svc:80, and requests to /api route to api-svc:80. Inspect the created Ingress resource and verify that the Ingress controller processes and populates its address.',
        commands: [
          {
            command: 'kubectl apply -f app-ingress.yaml',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl apply -f app-ingress.yaml',
            },
            description: 'Apply the declarative Ingress routing specification.',
            expectedOutput: 'ingress.networking.k8s.io/app-ingress created',
          },
          {
            command: 'kubectl get ingress app-ingress -n atlas-lab-12',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl get ingress app-ingress -n atlas-lab-12',
            },
            description: 'Check the status, host, and port assignments of app-ingress.',
            expectedOutput: 'NAME          CLASS   HOSTS         ADDRESS     PORTS   AGE\napp-ingress   nginx   atlas.local   localhost   80      10s',
          },
          {
            command: 'kubectl describe ingress app-ingress -n atlas-lab-12',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl describe ingress app-ingress -n atlas-lab-12',
            },
            description: 'Examine detailed routing rules and backend endpoint mappings.',
            expectedOutput:
              'Name:             app-ingress\nNamespace:        atlas-lab-12\nAddress:          localhost\nIngress Class:    nginx\nRules:\n  Host         Path  Backends\n  ----         ----  --------\n  atlas.local  \n               /web   web-svc:80 (10.244.1.5:80,10.244.2.6:80)\n               /api   api-svc:80 (10.244.1.7:8080,10.244.2.8:8080)',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get ingress app-ingress -n atlas-lab-12 -o jsonpath="{.spec.rules[0].host}"',
            platform: 'any',
            description: 'Verify that the Ingress host rule is exactly atlas.local.',
            expectedOutput: 'atlas.local',
          },
        ],
        hints: [
          'In networking.k8s.io/v1, pathType: Prefix matches complete URL path segments. A rule for /web matches /web and /web/subpath, but will not match /website.',
          'The annotation nginx.ingress.kubernetes.io/rewrite-target: / ensures that the path prefix is stripped before the request reaches backend echo containers expecting root paths.',
        ],
        validationChecklist: [
          'The Ingress resource app-ingress is created in namespace atlas-lab-12.',
          'The Ingress rules specify host atlas.local with prefix paths /web and /api.',
          'The Ingress status displays an assigned address or localhost.',
        ],
      },
      {
        id: 'task-4-test-and-diagnose-routing',
        title: 'Task 4: Test Path Routing, Error Codes, and Diagnostics',
        instructions:
          'Test traffic routing through the NGINX Ingress controller using curl with the Host: atlas.local header. Verify HTTP 200 responses from /web and /api. Next, diagnose error behaviors: requesting an unmapped path (/missing) returns 404 from the controller. Then deploy failing-backend.yaml, patch the Ingress to route /unhealthy to unhealthy-svc (which has no endpoints), observe the 503 Service Temporarily Unavailable response, and inspect controller logs to verify diagnostic output.',
        commands: [
          {
            command: 'curl -i -H "Host: atlas.local" http://localhost/web',
            platform: 'any',
            platformVariants: {
              powershell: 'curl.exe -i -H "Host: atlas.local" http://localhost/web',
            },
            description: 'Send an HTTP request for /web with Host header set to atlas.local.',
            expectedOutput: 'HTTP/1.1 200 OK\n...\nResponse from web-svc (path: /web)',
          },
          {
            command: 'curl -i -H "Host: atlas.local" http://localhost/api',
            platform: 'any',
            platformVariants: {
              powershell: 'curl.exe -i -H "Host: atlas.local" http://localhost/api',
            },
            description: 'Send an HTTP request for /api with Host header set to atlas.local.',
            expectedOutput: 'HTTP/1.1 200 OK\n...\nResponse from api-svc (path: /api)',
          },
          {
            command: 'curl -i -H "Host: atlas.local" http://localhost/missing',
            platform: 'any',
            platformVariants: {
              powershell: 'curl.exe -i -H "Host: atlas.local" http://localhost/missing',
            },
            description: 'Request an unmatched route to observe 404 Not Found from the Ingress controller.',
            expectedOutput: 'HTTP/1.1 404 Not Found',
          },
          {
            command: 'kubectl apply -f failing-backend.yaml',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl apply -f failing-backend.yaml',
            },
            description: 'Create the unhealthy-svc ClusterIP Service with an unmatched selector.',
            expectedOutput: 'service/unhealthy-svc created',
          },
          {
            command:
              'kubectl patch ingress app-ingress -n atlas-lab-12 --type=json -p=\'[{"op":"add","path":"/spec/rules/0/http/paths/-","value":{"path":"/unhealthy","pathType":"Prefix","backend":{"service":{"name":"unhealthy-svc","port":{"number":80}}}}}]\'',
            platform: 'bash',
            platformVariants: {
              powershell:
                'kubectl patch ingress app-ingress -n atlas-lab-12 --type=json -p=\'[{"op":"add","path":"/spec/rules/0/http/paths/-","value":{"path":"/unhealthy","pathType":"Prefix","backend":{"service":{"name":"unhealthy-svc","port":{"number":80}}}}}]\'',
            },
            description: 'Patch app-ingress to add route /unhealthy pointing to unhealthy-svc.',
            expectedOutput: 'ingress.networking.k8s.io/app-ingress patched',
          },
          {
            command: 'curl -i -H "Host: atlas.local" http://localhost/unhealthy',
            platform: 'any',
            platformVariants: {
              powershell: 'curl.exe -i -H "Host: atlas.local" http://localhost/unhealthy',
            },
            description: 'Request /unhealthy to observe 503 Service Temporarily Unavailable from missing endpoints.',
            expectedOutput: 'HTTP/1.1 503 Service Temporarily Unavailable',
          },
          {
            command: 'kubectl logs -n ingress-nginx -l app.kubernetes.io/component=controller --tail=25',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl logs -n ingress-nginx -l app.kubernetes.io/component=controller --tail=25',
            },
            description: 'Inspect NGINX Ingress controller logs to verify request routing and error statuses.',
            expectedOutput:
              '..."GET /web HTTP/1.1" 200 ...\n..."GET /api HTTP/1.1" 200 ...\n..."GET /missing HTTP/1.1" 404 ...\n..."GET /unhealthy HTTP/1.1" 503 ...',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get endpoints unhealthy-svc -n atlas-lab-12',
            platform: 'any',
            description: 'Verify that unhealthy-svc has <none> for endpoints, triggering the 503 response.',
            expectedOutput: 'NAME            ENDPOINTS   AGE\nunhealthy-svc   <none>      45s',
          },
        ],
        hints: [
          'Distinguish 404 Not Found from 503 Service Unavailable: 404 means no rule matched the Host or path; 503 means a rule matched, but the upstream Service has zero ready endpoints.',
          'In PowerShell, use curl.exe rather than curl (which may be an alias for Invoke-WebRequest) to inspect exact HTTP status lines and headers.',
        ],
        validationChecklist: [
          'Sending a GET request to http://localhost/web with Host: atlas.local returns HTTP 200 with web-svc output.',
          'Sending a GET request to http://localhost/api with Host: atlas.local returns HTTP 200 with api-svc output.',
          'Sending a GET request to an unmapped path like /missing returns HTTP 404 from the NGINX controller.',
          'Applying failing-backend.yaml and requesting /unhealthy returns HTTP 503 Service Unavailable.',
          'The ingress-nginx-controller logs show corresponding access log entries for all test requests.',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-12-ts-ingress-controller-connection-refused',
        symptom: 'curl: (7) Failed to connect to localhost port 80: Connection refused',
        likelyCause:
          'The kind cluster was started without host port 80 and 443 mappings, or the ingress-nginx controller pod has not yet reached Ready status.',
        diagnosticCommand: 'kubectl get pods -n ingress-nginx -l app.kubernetes.io/component=controller',
        diagnosticSteps: [
          'Check if the controller pod is running: kubectl get pods -n ingress-nginx.',
          'Verify that your kind cluster configuration includes extraPortMappings for hostPort 80 to containerPort 80.',
        ],
        resolution:
          'Wait for the ingress-nginx controller pod to report Ready via kubectl wait, or recreate the kind cluster with extraPortMappings for ports 80 and 443.',
      },
      {
        id: 'lab-12-ts-404-not-found',
        symptom: 'curl returns HTTP/1.1 404 Not Found when requesting http://localhost/web',
        likelyCause:
          'The HTTP request did not include the Host: atlas.local header, or the Ingress resource specified a different hostname or path.',
        diagnosticCommand: 'kubectl describe ingress app-ingress -n atlas-lab-12',
        diagnosticSteps: [
          'Inspect the Ingress spec rules with kubectl describe ingress app-ingress -n atlas-lab-12 to verify the configured Host and Paths.',
          'Check your curl command to ensure -H "Host: atlas.local" is included.',
        ],
        resolution:
          'Provide the exact host header specified in the Ingress rule: curl -i -H "Host: atlas.local" http://localhost/web.',
      },
      {
        id: 'lab-12-ts-503-service-unavailable',
        symptom: 'curl returns HTTP/1.1 503 Service Temporarily Unavailable on /web or /api',
        likelyCause:
          'The target Service has no active Endpoints because the backing Pods are not Ready, the Service label selector does not match the Pod labels, or targetPort is misconfigured.',
        diagnosticCommand: 'kubectl get endpoints web-svc api-svc -n atlas-lab-12',
        diagnosticSteps: [
          'Run kubectl get endpoints -n atlas-lab-12 to check whether backend Pod IPs are listed.',
          'Run kubectl get pods -n atlas-lab-12 to verify that backing Pods are 1/1 Ready and not in CrashLoopBackOff.',
        ],
        resolution:
          'Ensure backend Pods are running and that the selector in the Service manifest matches the labels in the Deployment template.',
      },
    ],
    cleanupInstructions:
      'Delete the atlas-lab-12 namespace to remove the web-backend and api-backend Deployments, all Services (web-svc, api-svc, unhealthy-svc), and the app-ingress Ingress resource.',
    cleanupWarning:
      'Deleting namespace atlas-lab-12 permanently removes all resources created in Lab 12.',
    cleanupSteps: [
      {
        description:
          'Delete the atlas-lab-12 namespace and all contained Ingress, Service, Deployment, and Pod resources',
        command: 'kubectl delete namespace atlas-lab-12',
        platform: 'any',
        effect:
          'Deletes namespace atlas-lab-12 and all workloads, services, and ingress rules provisioned for Lab 12',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'host-and-path': hostAndPath,
    'rule-precedence': rulePrecedence,
  },
  labs: {
    'ingress-routing-simulator': ingressLab,
    'k8s-lab-12-ingress-and-routing': ingressAndRoutingLab,
  },
  simulations: {
    'ingress-routing-simulator': bindSimulation(ingressRoutingSimulation, renderIngressState),
  },
};
