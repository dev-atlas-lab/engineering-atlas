import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import { rbacPermissionSimulation } from '../security-simulations';
import { renderRbacState } from '../security-simulation-views';
import { bindSimulation } from '../../../engines/lab/bind-simulation';

const fourKinds: LessonBody = {
  learningObjectives: [
    'Describe the four RBAC objects and how they interact',
    'Explain why there are two Role kinds and two Binding kinds',
  ],
  sections: [
    {
      heading: 'Permissions in one place, subjects in another',
      blocks: [
        {
          type: 'paragraph',
          text: 'RBAC separates "what permissions exist" from "who has them." Roles and ClusterRoles define rules — (apiGroups, resources, verbs). Bindings attach subjects to a role. Neither kind alone grants anything; the combination does.',
        },
        {
          type: 'comparisonTable',
          headers: ['Object', 'Scope', 'What it contains'],
          rows: [
            ['Role', 'Namespaced', 'Rules — valid only inside its namespace'],
            ['ClusterRole', 'Cluster', 'Rules — can be used cluster-wide or inside any namespace via RoleBinding'],
            ['RoleBinding', 'Namespaced', 'Subjects + reference to a Role or ClusterRole; grants only within its namespace'],
            ['ClusterRoleBinding', 'Cluster', 'Subjects + reference to a ClusterRole; grants cluster-wide'],
          ],
        },
      ],
    },
    {
      heading: 'Why two Role kinds, two Binding kinds',
      blocks: [
        {
          type: 'list',
          items: [
            'Role / RoleBinding — tenant-local grants. A team owns its namespace; permissions do not leak across namespaces.',
            'ClusterRole / ClusterRoleBinding — grants for cluster-scoped resources (Nodes, PersistentVolumes, cluster-wide policies).',
            'ClusterRole + RoleBinding — DRY pattern. Define a "view" ClusterRole once; use it in a RoleBinding in each namespace. Grants cluster-role\'s permissions but only inside the binding\'s namespace.',
            'Role + ClusterRoleBinding — NOT allowed. A ClusterRoleBinding cannot reference a namespaced Role.',
          ],
        },
      ],
    },
  ],
};

const walkingTheBinding: LessonBody = {
  learningObjectives: ['Trace how a request is authorized step by step'],
  sections: [
    {
      heading: 'Authz is "find one allowing rule"',
      blocks: [
        {
          type: 'list',
          ordered: true,
          items: [
            'The authenticated request arrives with (user, groups, extras) and (verb, resource, namespace, name).',
            'The RBAC authorizer scans every RoleBinding and ClusterRoleBinding.',
            'For each binding: filter by namespace scope (RoleBinding grants only in its namespace).',
            'Check that any of the binding\'s subjects matches the caller.',
            'Look up the referenced Role or ClusterRole.',
            'For each rule in that role, check (apiGroups, resources, resourceNames?, verbs) against the request.',
            'If any rule matches: Allow. If no binding\'s rule matches: Deny.',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          code: `# Test authorization without issuing the real request.
kubectl auth can-i delete deployments -n team-a --as bob
# yes

kubectl auth can-i delete deployments -n team-b --as bob
# no`,
        },
        {
          type: 'callout',
          tone: 'info',
          text: '`kubectl auth can-i` is the fastest way to answer "would this work?" It runs the same authorizer the API Server would, without side effects. Use it in CI to assert that your RBAC does not grant unexpected permissions.',
        },
      ],
    },
  ],
};

const rbacLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '20 minutes',
  description:
    'Submit API requests as different subjects against a cluster with four Roles/ClusterRoles and four bindings. See which binding grants (or denies) each request and why.',
  learningObjectives: [
    'See the chain subject → binding → role → rule execute',
    'Experience the "no binding at all" denial vs the "wrong verb" denial',
  ],
  prerequisites: [
    { type: 'knowledge', label: 'authn/authz/admission', description: 'Know the three gates and that RBAC is the authorization step.' },
  ],
  content: {
    simulationId: 'rbac-permission-simulator',
    instructions: [
      { id: 'step-1', label: 'Baseline: pod reader', description: 'alice gets pods in team-a. Allowed via RoleBinding to pod-reader.' },
      { id: 'step-2', label: 'Wrong verb', description: 'alice tries delete pods. Denied — pod-reader only grants get/list/watch.' },
      { id: 'step-3', label: 'Wrong namespace', description: 'alice tries get pods in team-b. Denied — her RoleBinding only applies in team-a.' },
      { id: 'step-4', label: 'Cluster-admin via Group', description: 'Subject = Group platform-ops, verb=delete, resource=nodes. Allowed — ClusterRoleBinding to cluster-admin.' },
      { id: 'step-5', label: 'ServiceAccount request', description: 'Subject = ServiceAccount tooling/ci, verb=list, resource=deployments, namespace=team-a. Allowed via the view ClusterRole.' },
      { id: 'step-6', label: 'No bindings at all', description: 'Subject = User carol. Every request denied — no binding references her.' },
    ],
    parameters: [],
    validationRules: [
      {
        id: 'binding-named-when-allowed',
        label: 'An allow verdict always names the binding that granted it',
        check: (state) => {
          const s = state as { decision: { allowed: boolean; matchedBinding: string | null } | null };
          return s.decision === null || !s.decision.allowed || s.decision.matchedBinding !== null;
        },
      },
    ],
  },
};

const podReaderSaManifest = `apiVersion: v1
kind: ServiceAccount
metadata:
  name: pod-reader
  namespace: atlas-lab-11
`;

const podReaderRoleManifest = `apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: pod-reader-role
  namespace: atlas-lab-11
rules:
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list", "watch"]
`;

const readPodsBindingManifest = `apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: read-pods-binding
  namespace: atlas-lab-11
subjects:
  - kind: ServiceAccount
    name: pod-reader
    namespace: atlas-lab-11
roleRef:
  kind: Role
  name: pod-reader-role
  apiGroup: rbac.authorization.k8s.io
`;

const testPodManifest = `apiVersion: v1
kind: Pod
metadata:
  name: rbac-test-pod
  namespace: atlas-lab-11
spec:
  serviceAccountName: pod-reader
  restartPolicy: Never
  containers:
    - name: curl
      image: curlimages/curl:8.6.0
      command: ["sleep", "3600"]
`;

const rbacAndServiceAccountsLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '30 minutes',
  description:
    'Configure granular Kubernetes access control using ServiceAccounts, Roles, and RoleBindings in namespace atlas-lab-11. Perform declarative authorization checks using kubectl auth can-i impersonation, inspect projected ServiceAccount tokens inside a running Pod, and test direct API Server queries to verify HTTP 200 OK vs HTTP 403 Forbidden enforcement.',
  learningObjectives: [
    'Create a dedicated ServiceAccount and scoped Role granting least-privilege read access to Pods in a specific namespace.',
    'Bind the ServiceAccount to the Role using a namespaced RoleBinding and understand subject-role mapping mechanics.',
    'Validate permissions declaratively using kubectl auth can-i impersonation for both allowed and disallowed API verbs and resource kinds.',
    'Inspect projected in-cluster ServiceAccount tokens inside a running Pod and query the Kubernetes API directly to witness HTTP 200 vs HTTP 403 responses.',
  ],
  prerequisites: [
    {
      type: 'knowledge',
      id: 'k8s-lab-04-yaml-manifests',
      label: 'Lab 4: YAML Manifests',
      description: 'Comfort authoring, structuring, and applying multi-resource YAML manifests with kubectl apply.',
    },
    {
      type: 'concept',
      id: 'rbac-architecture',
      label: 'RBAC Architecture',
      description: 'Understanding the four RBAC kinds, API groups, resource verbs, and default-deny evaluation.',
    },
    {
      type: 'concept',
      id: 'serviceaccounts',
      label: 'ServiceAccounts',
      description: 'Understanding in-cluster workload identity and projected token authentication.',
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
        filename: 'pod-reader-sa.yaml',
        language: 'yaml',
        description: 'ServiceAccount manifest defining the pod-reader workload identity in namespace atlas-lab-11.',
        content: podReaderSaManifest,
      },
      {
        filename: 'pod-reader-role.yaml',
        language: 'yaml',
        description: 'Role manifest granting get, list, and watch permissions on Pods in namespace atlas-lab-11 under the core ("") apiGroup.',
        content: podReaderRoleManifest,
      },
      {
        filename: 'read-pods-binding.yaml',
        language: 'yaml',
        description: 'RoleBinding manifest binding ServiceAccount pod-reader to Role pod-reader-role in namespace atlas-lab-11.',
        content: readPodsBindingManifest,
      },
      {
        filename: 'test-pod.yaml',
        language: 'yaml',
        description: 'Pod manifest running curlimages/curl:8.6.0 with serviceAccountName: pod-reader in namespace atlas-lab-11 for in-cluster token inspection.',
        content: testPodManifest,
      },
    ],
    tasks: [
      {
        id: 'task-1-context-and-namespace',
        title: 'Verify Cluster Context and Create Namespace atlas-lab-11',
        instructions:
          'Confirm that your kubectl context points to your local learning cluster (such as kind-atlas-lab or minikube), then create the isolated namespace atlas-lab-11 dedicated to this RBAC laboratory.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl config current-context',
            },
            description: 'Verify that your active kubectl context targets your local development cluster.',
            expectedOutput: 'kind-atlas-lab',
          },
          {
            command: 'kubectl create namespace atlas-lab-11',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl create namespace atlas-lab-11',
            },
            description: 'Create the dedicated namespace atlas-lab-11 for RBAC resource isolation.',
            expectedOutput: 'namespace/atlas-lab-11 created',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get namespace atlas-lab-11',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl get namespace atlas-lab-11',
            },
            description: 'Confirm that namespace atlas-lab-11 is in Active status.',
            expectedOutput: 'NAME            STATUS   AGE\natlas-lab-11   Active   5s',
          },
        ],
        hints: [
          'If your current context is not pointing to your local cluster, switch to it with kubectl config use-context <context-name>.',
          'Namespaces partition resources and RBAC scope, ensuring Role and RoleBinding rules remain strictly confined.',
        ],
        validationChecklist: [
          'The active kubectl context is confirmed as the local development cluster.',
          'Namespace atlas-lab-11 exists and reports Active status.',
        ],
      },
      {
        id: 'task-2-author-rbac-objects',
        title: 'Deploy ServiceAccount, Role, and RoleBinding',
        instructions:
          'Apply the three core RBAC objects into namespace atlas-lab-11: the pod-reader ServiceAccount, the pod-reader-role Role granting get, list, and watch on pods, and the read-pods-binding RoleBinding joining the identity to the permissions.',
        commands: [
          {
            command: 'kubectl apply -f pod-reader-sa.yaml',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl apply -f pod-reader-sa.yaml',
            },
            description: 'Create the pod-reader ServiceAccount workload identity.',
            expectedOutput: 'serviceaccount/pod-reader created',
          },
          {
            command: 'kubectl apply -f pod-reader-role.yaml',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl apply -f pod-reader-role.yaml',
            },
            description: 'Create the pod-reader-role granting read-only pod access in apiGroup "".',
            expectedOutput: 'role.rbac.authorization.k8s.io/pod-reader-role created',
          },
          {
            command: 'kubectl apply -f read-pods-binding.yaml',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl apply -f read-pods-binding.yaml',
            },
            description: 'Bind the pod-reader ServiceAccount to the pod-reader-role in atlas-lab-11.',
            expectedOutput: 'rolebinding.rbac.authorization.k8s.io/read-pods-binding created',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl get sa,role,rolebinding -n atlas-lab-11',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl get sa,role,rolebinding -n atlas-lab-11',
            },
            description: 'Verify that all three RBAC objects are created in namespace atlas-lab-11.',
            expectedOutput:
              'NAME                         SECRETS   AGE\nserviceaccount/pod-reader    0         15s\n\nNAME                                         CREATED AT\nrole.rbac.authorization.k8s.io/pod-reader-role   ...T...Z\n\nNAME                                                ROLE                   AGE\nrolebinding.rbac.authorization.k8s.io/read-pods-binding   Role/pod-reader-role   10s',
          },
          {
            command: 'kubectl describe role pod-reader-role -n atlas-lab-11',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl describe role pod-reader-role -n atlas-lab-11',
            },
            description: 'Inspect the policy rules inside pod-reader-role.',
            expectedOutput:
              'Name:         pod-reader-role\nLabels:       <none>\nAnnotations:  <none>\nPolicyRule:\n  Resources  Non-Resource URLs  Resource Names  Verbs\n  ---------  -----------------  --------------  -----\n  pods       []                 []              [get list watch]',
          },
        ],
        hints: [
          'Notice that RoleBinding subjects require kind: ServiceAccount and namespace: atlas-lab-11. Omitting the namespace in the subject can lead to authorization failures because the API Server defaults unspecified subject namespaces.',
          'You can apply all three files at once using kubectl apply -f pod-reader-sa.yaml -f pod-reader-role.yaml -f read-pods-binding.yaml.',
        ],
        validationChecklist: [
          'ServiceAccount pod-reader is present in namespace atlas-lab-11.',
          'Role pod-reader-role lists get, list, and watch permissions on pods under the core ("") apiGroup.',
          'RoleBinding read-pods-binding correctly links subject ServiceAccount pod-reader to Role pod-reader-role.',
        ],
      },
      {
        id: 'task-3-can-i-authorization-checks',
        title: 'Perform Declarative Authorization Checks with kubectl auth can-i',
        instructions:
          'Use kubectl auth can-i to simulate authorization decisions as the pod-reader ServiceAccount without executing actual state-changing operations. Check allowed verbs (get pods) and unauthorized verbs (delete pods, get secrets), and observe default-deny behavior across namespaces.',
        commands: [
          {
            command: 'kubectl auth can-i get pods --as=system:serviceaccount:atlas-lab-11:pod-reader -n atlas-lab-11',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl auth can-i get pods --as=system:serviceaccount:atlas-lab-11:pod-reader -n atlas-lab-11',
            },
            description: 'Test whether pod-reader can read pods in atlas-lab-11 (should return yes).',
            expectedOutput: 'yes',
          },
          {
            command: 'kubectl auth can-i delete pods --as=system:serviceaccount:atlas-lab-11:pod-reader -n atlas-lab-11',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl auth can-i delete pods --as=system:serviceaccount:atlas-lab-11:pod-reader -n atlas-lab-11',
            },
            description: 'Test whether pod-reader can delete pods in atlas-lab-11 (should return no).',
            expectedOutput: 'no',
          },
          {
            command: 'kubectl auth can-i get secrets --as=system:serviceaccount:atlas-lab-11:pod-reader -n atlas-lab-11',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl auth can-i get secrets --as=system:serviceaccount:atlas-lab-11:pod-reader -n atlas-lab-11',
            },
            description: 'Test whether pod-reader can access secrets in atlas-lab-11 (should return no).',
            expectedOutput: 'no',
          },
          {
            command: 'kubectl auth can-i get pods --as=system:serviceaccount:atlas-lab-11:pod-reader -n default',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl auth can-i get pods --as=system:serviceaccount:atlas-lab-11:pod-reader -n default',
            },
            description: 'Test whether pod-reader can read pods in another namespace (default) where no binding exists (should return no).',
            expectedOutput: 'no',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl auth can-i --list --as=system:serviceaccount:atlas-lab-11:pod-reader -n atlas-lab-11',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl auth can-i --list --as=system:serviceaccount:atlas-lab-11:pod-reader -n atlas-lab-11',
            },
            description: 'List the full set of allowed API actions for pod-reader in namespace atlas-lab-11.',
            expectedOutput: 'Resources   Non-Resource URLs   Resource Names   Verbs\npods        []                  []               [get list watch]',
          },
        ],
        hints: [
          'When impersonating a ServiceAccount with kubectl auth can-i, the fully qualified username format is always system:serviceaccount:<namespace>:<serviceaccount-name>.',
          'Kubernetes RBAC is strictly additive (allow-only) with default-deny: if no rule explicitly matches the subject, namespace, resource, and verb, the request is denied.',
        ],
        validationChecklist: [
          'The positive authorization check for get pods in atlas-lab-11 returns "yes".',
          'Negative authorization checks for delete pods and get secrets in atlas-lab-11 return "no".',
          'Cross-namespace query in the default namespace returns "no", confirming the RoleBinding scope is strictly namespace-bound.',
        ],
      },
      {
        id: 'task-4-in-cluster-token-inspection',
        title: 'Inspect Projected ServiceAccount Token and Query the Kubernetes API In-Cluster',
        instructions:
          'Deploy rbac-test-pod which uses pod-reader as its serviceAccountName. Then execute commands inside the pod to inspect the projected token at /var/run/secrets/kubernetes.io/serviceaccount, issue direct HTTPS requests with curl to the in-cluster API server (https://kubernetes.default.svc), and observe real HTTP 200 OK vs HTTP 403 Forbidden responses.',
        commands: [
          {
            command: 'kubectl apply -f test-pod.yaml',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl apply -f test-pod.yaml',
            },
            description: 'Deploy rbac-test-pod configured with serviceAccountName: pod-reader.',
            expectedOutput: 'pod/rbac-test-pod created',
          },
          {
            command: 'kubectl wait --for=condition=Ready pod/rbac-test-pod -n atlas-lab-11 --timeout=60s',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl wait --for=condition=Ready pod/rbac-test-pod -n atlas-lab-11 --timeout=60s',
            },
            description: 'Wait until rbac-test-pod enters the Ready state.',
            expectedOutput: 'pod/rbac-test-pod condition met',
          },
          {
            command: 'kubectl exec -n atlas-lab-11 rbac-test-pod -- ls -l /var/run/secrets/kubernetes.io/serviceaccount',
            platform: 'any',
            platformVariants: {
              powershell: 'kubectl exec -n atlas-lab-11 rbac-test-pod -- ls -l /var/run/secrets/kubernetes.io/serviceaccount',
            },
            description: 'Inspect the projected volume containing ca.crt, namespace, and token.',
            expectedOutput: 'ca.crt\nnamespace\ntoken',
          },
          {
            command:
              'kubectl exec -n atlas-lab-11 rbac-test-pod -- sh -c \'TOKEN=$(cat /var/run/secrets/kubernetes.io/serviceaccount/token) && curl -s -w "\\nHTTP_STATUS:%{http_code}\\n" --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt -H "Authorization: Bearer $TOKEN" https://kubernetes.default.svc/api/v1/namespaces/atlas-lab-11/pods\'',
            platform: 'bash',
            platformVariants: {
              powershell:
                'kubectl exec -n atlas-lab-11 rbac-test-pod -- sh -c \'TOKEN=$(cat /var/run/secrets/kubernetes.io/serviceaccount/token) && curl -s -w "\\nHTTP_STATUS:%{http_code}\\n" --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt -H "Authorization: Bearer $TOKEN" https://kubernetes.default.svc/api/v1/namespaces/atlas-lab-11/pods\'',
            },
            description: 'Query the Pods API endpoint using the projected token — returns HTTP 200 OK.',
            expectedOutput: 'HTTP_STATUS:200',
          },
          {
            command:
              'kubectl exec -n atlas-lab-11 rbac-test-pod -- sh -c \'TOKEN=$(cat /var/run/secrets/kubernetes.io/serviceaccount/token) && curl -s -w "\\nHTTP_STATUS:%{http_code}\\n" --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt -H "Authorization: Bearer $TOKEN" https://kubernetes.default.svc/api/v1/namespaces/atlas-lab-11/secrets\'',
            platform: 'bash',
            platformVariants: {
              powershell:
                'kubectl exec -n atlas-lab-11 rbac-test-pod -- sh -c \'TOKEN=$(cat /var/run/secrets/kubernetes.io/serviceaccount/token) && curl -s -w "\\nHTTP_STATUS:%{http_code}\\n" --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt -H "Authorization: Bearer $TOKEN" https://kubernetes.default.svc/api/v1/namespaces/atlas-lab-11/secrets\'',
            },
            description: 'Query the Secrets API endpoint using the projected token — returns HTTP 403 Forbidden.',
            expectedOutput: 'HTTP_STATUS:403',
          },
          {
            command:
              'kubectl exec -n atlas-lab-11 rbac-test-pod -- sh -c \'TOKEN=$(cat /var/run/secrets/kubernetes.io/serviceaccount/token) && curl -s -X DELETE -w "\\nHTTP_STATUS:%{http_code}\\n" --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt -H "Authorization: Bearer $TOKEN" https://kubernetes.default.svc/api/v1/namespaces/atlas-lab-11/pods/rbac-test-pod\'',
            platform: 'bash',
            platformVariants: {
              powershell:
                'kubectl exec -n atlas-lab-11 rbac-test-pod -- sh -c \'TOKEN=$(cat /var/run/secrets/kubernetes.io/serviceaccount/token) && curl -s -X DELETE -w "\\nHTTP_STATUS:%{http_code}\\n" --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt -H "Authorization: Bearer $TOKEN" https://kubernetes.default.svc/api/v1/namespaces/atlas-lab-11/pods/rbac-test-pod\'',
            },
            description: 'Attempt to delete rbac-test-pod using the projected token — returns HTTP 403 Forbidden.',
            expectedOutput: 'HTTP_STATUS:403',
          },
        ],
        verificationCommands: [
          {
            command:
              'kubectl exec -n atlas-lab-11 rbac-test-pod -- sh -c \'TOKEN=$(cat /var/run/secrets/kubernetes.io/serviceaccount/token) && curl -s --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt -H "Authorization: Bearer $TOKEN" https://kubernetes.default.svc/api/v1/namespaces/atlas-lab-11/secrets\'',
            platform: 'bash',
            platformVariants: {
              powershell:
                'kubectl exec -n atlas-lab-11 rbac-test-pod -- sh -c \'TOKEN=$(cat /var/run/secrets/kubernetes.io/serviceaccount/token) && curl -s --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt -H "Authorization: Bearer $TOKEN" https://kubernetes.default.svc/api/v1/namespaces/atlas-lab-11/secrets\'',
            },
            description: 'Inspect the full API server JSON error payload for the unauthorized request.',
            expectedOutput:
              '{\n  "kind": "Status",\n  "apiVersion": "v1",\n  "metadata": {},\n  "status": "Failure",\n  "message": "secrets is forbidden: User \\"system:serviceaccount:atlas-lab-11:pod-reader\\" cannot list resource \\"secrets\\" in API group \\"\\" in the namespace \\"atlas-lab-11\\"",\n  "reason": "Forbidden",\n  "details": {\n    "kind": "secrets"\n  },\n  "code": 403\n}',
          },
        ],
        hints: [
          'Inside any Pod, the control plane exposes the in-cluster API server at https://kubernetes.default.svc, and the kubelet projects the CA bundle at /var/run/secrets/kubernetes.io/serviceaccount/ca.crt.',
          'The API server returns HTTP 403 with a structured Status object explicitly naming the user identity (system:serviceaccount:atlas-lab-11:pod-reader), the attempted verb, and the target resource.',
        ],
        validationChecklist: [
          'rbac-test-pod successfully mounts projected files ca.crt, namespace, and token at /var/run/secrets/kubernetes.io/serviceaccount.',
          'Direct curl to /api/v1/namespaces/atlas-lab-11/pods yields HTTP 200 OK.',
          'Direct curl to /api/v1/namespaces/atlas-lab-11/secrets returns HTTP 403 Forbidden with kind: Status and reason: Forbidden.',
          'Direct DELETE request against /api/v1/namespaces/atlas-lab-11/pods/rbac-test-pod returns HTTP 403 Forbidden, verifying that read-only verbs cannot alter resources.',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-11-ts-can-i-denied',
        symptom: 'kubectl auth can-i get pods --as=system:serviceaccount:atlas-lab-11:pod-reader -n atlas-lab-11 returns "no"',
        likelyCause:
          'The RoleBinding subject is missing the namespace field or specifies the wrong namespace, or the roleRef name does not match the Role metadata name.',
        diagnosticCommand: 'kubectl get rolebinding read-pods-binding -n atlas-lab-11 -o yaml',
        diagnosticSteps: [
          'Run kubectl get rolebinding read-pods-binding -n atlas-lab-11 -o yaml and verify subjects[0].namespace is atlas-lab-11.',
          'Verify that roleRef.name exactly matches pod-reader-role and roleRef.kind is Role.',
        ],
        resolution:
          'Ensure read-pods-binding.yaml specifies namespace: atlas-lab-11 under subjects for the ServiceAccount. In Kubernetes RBAC, ServiceAccount subjects require explicit namespace scoping. Re-apply read-pods-binding.yaml.',
      },
      {
        id: 'lab-11-ts-curl-cert-failure',
        symptom: 'curl inside rbac-test-pod fails with "curl: (60) SSL certificate problem: self-signed certificate in certificate chain" or connection error',
        likelyCause:
          'The curl command is missing the --cacert flag pointing to /var/run/secrets/kubernetes.io/serviceaccount/ca.crt, or is targeting an invalid hostname instead of https://kubernetes.default.svc.',
        diagnosticCommand: 'kubectl exec -n atlas-lab-11 rbac-test-pod -- ls -la /var/run/secrets/kubernetes.io/serviceaccount',
        diagnosticSteps: [
          'Confirm that ca.crt exists and is non-empty inside /var/run/secrets/kubernetes.io/serviceaccount.',
          'Ensure your curl command includes --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt to validate the Kubernetes API server TLS certificate.',
        ],
        resolution:
          'Always include --cacert /var/run/secrets/kubernetes.io/serviceaccount/ca.crt when querying the in-cluster API server endpoint https://kubernetes.default.svc.',
      },
      {
        id: 'lab-11-ts-token-mount-missing',
        symptom: 'Directory /var/run/secrets/kubernetes.io/serviceaccount does not exist or automountServiceAccountToken was disabled',
        likelyCause:
          'automountServiceAccountToken was set to false either on the ServiceAccount or in the Pod spec, preventing kubelet from projecting the token volume.',
        diagnosticCommand: 'kubectl get pod rbac-test-pod -n atlas-lab-11 -o jsonpath="{.spec.automountServiceAccountToken}"',
        diagnosticSteps: [
          'Check if spec.automountServiceAccountToken: false is present in test-pod.yaml.',
          'Check if automountServiceAccountToken: false is present on the pod-reader ServiceAccount.',
        ],
        resolution:
          'Remove automountServiceAccountToken: false from test-pod.yaml and pod-reader-sa.yaml so the kubelet automatically mounts the projected token volume.',
      },
    ],
    cleanupInstructions:
      'Delete the atlas-lab-11 Namespace to cleanly remove the ServiceAccount, Role, RoleBinding, test Pod, and all associated RBAC artifacts.',
    cleanupWarning:
      'Deleting namespace atlas-lab-11 permanently removes all RBAC definitions and test workloads created within it.',
    cleanupSteps: [
      {
        description: 'Delete namespace atlas-lab-11 and all contained resources',
        command: 'kubectl delete namespace atlas-lab-11',
        platform: 'any',
        effect: 'Removes namespace atlas-lab-11, ServiceAccount pod-reader, Role pod-reader-role, RoleBinding read-pods-binding, and rbac-test-pod',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'four-kinds': fourKinds,
    'walking-the-binding': walkingTheBinding,
  },
  labs: {
    'rbac-permission-simulator': rbacLab,
    'k8s-lab-11-rbac-and-serviceaccounts': rbacAndServiceAccountsLab,
  },
  simulations: {
    'rbac-permission-simulator': bindSimulation(rbacPermissionSimulation, renderRbacState),
  },
};
