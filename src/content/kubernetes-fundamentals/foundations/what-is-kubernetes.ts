import type { ConceptContentModule, LabBody, LessonBody } from '../../types';

const overview: LessonBody = {
  learningObjectives: [
    'Explain what Kubernetes is at an architectural level',
    'Identify the problems Kubernetes solves versus the problems it leaves to other systems',
  ],
  analogy:
    'Think of Kubernetes as a cluster-wide operating system: individual containers are its processes, individual VMs are its hardware, and your YAML is its system call.',
  sections: [
    {
      heading: 'A one-sentence definition',
      blocks: [
        {
          type: 'paragraph',
          text: 'Kubernetes is an open-source container orchestrator that runs applications as containers across a pool of machines, reconciling what you asked for with what is actually running. The name is often abbreviated to K8s — eight letters elided between the K and the s.',
        },
        {
          type: 'paragraph',
          text: 'The two words that carry the weight are "orchestrator" and "reconciling." Kubernetes does not just start containers; it continuously watches the state of those containers and the machines hosting them, and takes action whenever reality drifts from the declared intent. That continuous loop is what makes a Kubernetes cluster feel like one coherent system rather than a collection of individual hosts.',
        },
      ],
    },
    {
      heading: 'What Kubernetes gives you',
      blocks: [
        {
          type: 'list',
          items: [
            'A declarative API for describing workloads, services, and configuration as objects',
            'A scheduler that places those workloads onto a pool of machines based on their requirements',
            'A control plane that persists cluster state and drives it toward what you declared, continuously',
            'A service abstraction that lets workloads find each other without caring about where they are running',
            'Built-in self-healing: failed containers are restarted, failed nodes get their workloads re-scheduled elsewhere',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'The declarative model is the defining choice. You never tell Kubernetes "start a container on node 3" — you say "I want 3 replicas of this image" and the control plane decides where and how. That decoupling is what lets self-healing and automated placement work at all.',
        },
      ],
    },
    {
      heading: 'Where Kubernetes came from',
      blocks: [
        {
          type: 'paragraph',
          text: 'Kubernetes was open-sourced by Google in 2014, based on the internal cluster manager (Borg) that Google had been running for roughly a decade at the time. It was donated to the Cloud Native Computing Foundation (CNCF) in 2016 and has been community-governed since. The 10+ years of internal operational experience at planetary scale is why the architecture is opinionated — most design choices are reactions to problems the Borg team had already hit.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'what-is-kubernetes-kc-1',
      type: 'single-choice',
      prompt: 'Which statement best captures what makes Kubernetes an "orchestrator" rather than just a container runtime?',
      difficulty: 'beginner',
      learningObjective: 'Explain what Kubernetes is at an architectural level',
      options: [
        { id: 'a', label: 'Kubernetes continuously reconciles actual cluster state with a declared desired state across many machines', correct: true, explanation: 'Correct. Container runtimes start and stop containers on one host; Kubernetes runs a cluster-wide control loop that keeps the whole fleet converged on what was declared.' },
        { id: 'b', label: 'Kubernetes writes its own container images', correct: false, explanation: 'It does not — building images is a separate concern, handled by tools like docker build or buildah.' },
        { id: 'c', label: 'Kubernetes provides faster container startup than a container runtime alone', correct: false, explanation: 'Container startup time is a property of the container runtime (containerd, CRI-O, …). Kubernetes adds orchestration on top, not raw speed.' },
      ],
    },
  ],
};

const whatItIsNot: LessonBody = {
  learningObjectives: ['Name the parts of a production stack Kubernetes does not provide'],
  sections: [
    {
      heading: 'What Kubernetes does not provide',
      blocks: [
        {
          type: 'paragraph',
          text: 'Kubernetes is deliberately scoped. A lot of adjacent concerns are left out by design, so that the ecosystem can fill them with pluggable components rather than one opinionated bundle.',
        },
        {
          type: 'list',
          items: [
            'It does not build container images — you bring images that are already built and pushed to a registry.',
            'It does not provide a logging backend — it exposes container logs, but storing and searching them is on you (Loki, Elasticsearch, a cloud service).',
            'It does not include a monitoring system — it exposes metrics, but something like Prometheus or a cloud monitoring service does the collection.',
            'It does not define an application-level service mesh — Services provide L4 load balancing; mTLS, retries, and traffic shaping are left to Istio/Linkerd or similar.',
            'It does not manage database backups, secrets encryption keys, or TLS certificates by default — these need operators or external systems.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'A common beginner mistake is reaching for Kubernetes to "solve deployment" and discovering half the operational burden is still outside the cluster — CI/CD, image registries, observability, secrets management. Kubernetes is the orchestration layer, not the whole platform.',
        },
      ],
    },
    {
      heading: 'And what it is not a substitute for',
      blocks: [
        {
          type: 'paragraph',
          text: 'Kubernetes is not a PaaS (like Heroku). You still write the manifests, pick the images, and define the services. Platforms built on top of Kubernetes (Red Hat OpenShift, Google Cloud Run, Azure Container Apps, …) layer a PaaS-like experience over a Kubernetes substrate — the raw API is intentionally lower-level than that.',
        },
      ],
    },
  ],
};

const kindClusterYaml = `apiVersion: kind.x-k8s.io/v1alpha4
kind: Cluster
name: atlas-lab
nodes:
  - role: control-plane
    kubeadmConfigPatches:
      - |
        kind: InitConfiguration
        nodeRegistration:
          kubeletExtraArgs:
            node-labels: "ingress-ready=true"
    extraPortMappings:
      - containerPort: 80
        hostPort: 80
        protocol: TCP
      - containerPort: 443
        hostPort: 443
        protocol: TCP
      - containerPort: 30080
        hostPort: 30080
        protocol: TCP
  - role: worker
  - role: worker`;

const localEnvSetupLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '30 minutes',
  description:
    'Set up and inspect a local multi-node Kubernetes cluster on your machine using kind (or Minikube), confirm tool versions and version-skew policy, and inspect your kubeconfig context so commands always target your local cluster.',
  learningObjectives: [
    'Verify a working container runtime (Docker Desktop or Docker Engine) and kubectl client.',
    'Create and inspect a local multi-node kind cluster (or alternative Minikube cluster).',
    'Understand kubeconfig contexts so commands never accidentally target a non-local cluster.',
  ],
  prerequisites: [
    {
      type: 'concept',
      label: 'Containers',
      id: 'containers',
      description: 'Understand OCI container images, rootfs layers, and Linux namespace isolation before running a local Kubernetes cluster in Docker.',
    },
    {
      type: 'knowledge',
      label: 'Basic command-line terminal familiarity (Bash or PowerShell)',
      description: 'Comfort running CLI commands, inspecting output, and editing or saving local text files in a terminal.',
    },
  ],
  content: {
    environment: [
      {
        tool: 'Docker Engine / Docker Desktop',
        version: '24+',
        installUrl: 'https://docs.docker.com/get-docker/',
        verifyCommand: 'docker version',
      },
      {
        tool: 'kubectl',
        version: '1.29+',
        installUrl: 'https://kubernetes.io/docs/tasks/tools/',
        verifyCommand: 'kubectl version --client',
      },
      {
        tool: 'kind',
        version: '0.24+',
        installUrl: 'https://kind.sigs.k8s.io/docs/user/quick-start/#installation',
        verifyCommand: 'kind version',
      },
      {
        tool: 'Minikube (optional alternative)',
        version: '1.32+',
        installUrl: 'https://minikube.sigs.k8s.io/docs/start/',
        verifyCommand: 'minikube version',
      },
    ],
    starterFiles: [
      {
        filename: 'kind-cluster.yaml',
        language: 'yaml',
        description:
          'Multi-node kind cluster definition (1 control-plane + 2 worker nodes) with ingress-ready label and host port mappings (80, 443, and 30080 for NodePort testing).',
        content: kindClusterYaml,
      },
    ],
    tasks: [
      {
        id: 'lab-01-task-1-check-tools',
        title: 'Task 1: Check container runtime, kubectl, and version skew policy',
        instructions:
          'Before creating a cluster, confirm that the Docker daemon is running and that your `kubectl` and `kind` CLI versions are installed. Kubernetes enforces a ±1 minor version skew policy between `kubectl` and the cluster API server (for example, `kubectl` v1.31 is supported against v1.30, v1.31, and v1.32 control planes). Using `kind` 0.24+ ensures a modern default node image compatible with current `kubectl` releases.',
        commands: [
          {
            command: 'docker version',
            platform: 'any',
            description: 'Confirm both the Docker CLI client and the Docker Engine daemon respond.',
            expectedOutput:
              'Client: Docker Engine ... and Server: Docker Engine ... (both sections must appear without connection errors).',
          },
          {
            command: 'kubectl version --client',
            platform: 'any',
            description: 'Print the installed kubectl client version.',
            expectedOutput: 'Client Version: v1.30.x (or v1.29+ within ±1 minor version of your kind node image).',
          },
          {
            command: 'kind version',
            platform: 'any',
            description: 'Confirm kind 0.24+ is installed on your PATH.',
            expectedOutput: 'kind v0.24.0 go1.22.x ... (or newer).',
          },
        ],
        verificationCommands: [
          {
            command: 'docker info --format "{{.ServerVersion}}"',
            platform: 'any',
            description: 'Query the running Docker daemon server version string.',
            expectedOutput: '24.0.x (or 25.x / 26.x / 27.x — a non-empty version confirms the daemon is reachable).',
          },
        ],
        hints: [
          'If `docker version` prints the Client section but fails on the Server section, start Docker Desktop (macOS/Windows) or run `sudo systemctl start docker` (Linux).',
          'Remember the Kubernetes version skew rule: `kubectl` may be at most one minor version newer or older than `kube-apiserver`.',
        ],
        validationChecklist: [
          'Docker client and server versions both print without a daemon connection error',
          'kubectl client version is 1.29 or newer and kind version is 0.24 or newer',
        ],
      },
      {
        id: 'lab-01-task-2-create-cluster',
        title: 'Task 2: Create the multi-node atlas-lab cluster',
        instructions:
          'Save the `kind-cluster.yaml` starter file into your working directory and create a 3-node cluster named `atlas-lab` (1 control-plane node and 2 worker nodes). The control-plane node includes port mappings for ports 80, 443, and 30080 so later networking and NodePort labs work without recreating the cluster. If you prefer Minikube instead of kind, you can run `minikube start --profile atlas-lab --nodes 3` as an optional alternative.',
        commands: [
          {
            command: 'kind create cluster --name atlas-lab --config kind-cluster.yaml',
            platform: 'any',
            description: 'Provision the 3-node local Kubernetes cluster in Docker containers using kind-cluster.yaml.',
            expectedOutput:
              'Creating cluster "atlas-lab" ...\n ✓ Ensuring node image ...\n ✓ Preparing nodes 📦 📦 📦\n ✓ Writing configuration 📜\n ✓ Starting control-plane 🕹️\n ✓ Installing CNI 🔌\n ✓ Installing StorageClass 💾\n ✓ Joining worker nodes 🚜\nSet kubectl context to "kind-atlas-lab"',
          },
          {
            command: 'kind get clusters',
            platform: 'any',
            description: 'List existing kind clusters to confirm atlas-lab is registered.',
            expectedOutput: 'atlas-lab',
          },
        ],
        verificationCommands: [
          {
            command: 'docker ps --filter "name=atlas-lab"',
            platform: 'any',
            description: 'List the Docker containers acting as your Kubernetes nodes.',
            expectedOutput:
              'Three running containers: atlas-lab-control-plane, atlas-lab-worker, and atlas-lab-worker2.',
          },
        ],
        hints: [
          'Run the command in the same directory where you saved `kind-cluster.yaml`.',
          'If you use the optional Minikube alternative (`minikube start --profile atlas-lab --nodes 3`), your kubectl context will be named `atlas-lab` instead of `kind-atlas-lab`.',
        ],
        validationChecklist: [
          'The kind create cluster command finishes and sets the context to kind-atlas-lab',
          'Three node containers (control-plane, worker, worker2) appear in docker ps',
        ],
      },
      {
        id: 'lab-01-task-3-inspect-context-and-nodes',
        title: 'Task 3: Inspect kubeconfig context safety, nodes, and kube-system Pods',
        instructions:
          'Before running workload commands in any session, always check your active `kubeconfig` context so you never accidentally mutate a shared staging or production cluster. Confirm your active context is `kind-atlas-lab`, then inspect the 3 cluster nodes and the control-plane Pods running inside the `kube-system` namespace.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            description: 'Print the currently active kubeconfig context.',
            expectedOutput: 'kind-atlas-lab',
          },
          {
            command: 'kubectl config get-contexts',
            platform: 'any',
            description: 'List all configured contexts in your kubeconfig and see which one is marked with an asterisk (*).',
            expectedOutput: 'CURRENT   NAME             CLUSTER          AUTHINFO         NAMESPACE\n*         kind-atlas-lab   kind-atlas-lab   kind-atlas-lab',
          },
          {
            command: 'kubectl get nodes -o wide',
            platform: 'any',
            description: 'List all cluster nodes with their status, roles, internal IPs, and container runtime.',
            expectedOutput:
              'NAME                      STATUS   ROLES           AGE   VERSION   INTERNAL-IP   ...   CONTAINER-RUNTIME\natlas-lab-control-plane   Ready    control-plane   1m    v1.3x.x   172.18.0.x    ...   containerd://...\natlas-lab-worker          Ready    <none>          1m    v1.3x.x   172.18.0.x    ...   containerd://...\natlas-lab-worker2         Ready    <none>          1m    v1.3x.x   172.18.0.x    ...   containerd://...',
          },
          {
            command: 'kubectl get pods -n kube-system',
            platform: 'any',
            description: 'Inspect the control-plane and cluster system Pods running in kube-system.',
            expectedOutput:
              'Running Pods for coredns, etcd-atlas-lab-control-plane, kindnet, kube-apiserver-atlas-lab-control-plane, kube-controller-manager, kube-proxy, and kube-scheduler.',
          },
        ],
        verificationCommands: [
          {
            command: 'kubectl cluster-info',
            platform: 'any',
            description: 'Check that the Kubernetes control plane and CoreDNS endpoints are reachable.',
            expectedOutput:
              'Kubernetes control plane is running at https://127.0.0.1:xxxxx\nCoreDNS is running at https://127.0.0.1:xxxxx/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy',
          },
        ],
        hints: [
          'If your active context is not `kind-atlas-lab`, switch to it explicitly with `kubectl config use-context kind-atlas-lab`.',
          'Notice in `kubectl get nodes -o wide` that even though `kind` runs nodes inside Docker containers on your host, the container runtime inside each Kubernetes node is `containerd`.',
        ],
        validationChecklist: [
          'kubectl config current-context outputs kind-atlas-lab',
          'All three nodes (1 control-plane and 2 workers) show STATUS Ready in kubectl get nodes -o wide',
          'Core control-plane Pods (kube-apiserver, etcd, kube-scheduler, kube-controller-manager, coredns) are Running in kube-system',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-01-trouble-docker-daemon',
        symptom: 'Cannot connect to the Docker daemon at unix:///var/run/docker.sock (or //./pipe/docker_engine)',
        likelyCause: 'Docker Desktop or the background Docker Engine service is stopped, or your user lacks permission to access the Docker socket.',
        diagnosticCommand: 'docker info',
        resolution:
          'Start Docker Desktop on macOS/Windows, or run `sudo systemctl start docker` on Linux. On Linux, ensure your user belongs to the `docker` group (`sudo usermod -aG docker $USER` and re-login).',
      },
      {
        id: 'lab-01-trouble-port-allocated',
        symptom: 'Error response from daemon: Ports are not available: listen tcp 0.0.0.0:80 (or :443 or :30080): bind: address already in use',
        likelyCause: 'Another local web server, proxy, or previous container is already listening on host port 80, 443, or 30080.',
        diagnosticCommand: 'docker ps',
        resolution:
          'Stop the conflicting local container or service occupying port 80, 443, or 30080, or adjust `hostPort` in `kind-cluster.yaml` (for example, `hostPort: 8080` and `hostPort: 8443`) before running `kind delete cluster --name atlas-lab` and recreating.',
      },
      {
        id: 'lab-01-trouble-version-skew',
        symptom: 'Warning or schema mismatch error caused by version skew between kubectl and the Kubernetes API server (>1 minor version difference)',
        likelyCause: 'Your installed `kubectl` binary or `kind` binary is outdated relative to each other, violating the Kubernetes ±1 minor version skew policy.',
        diagnosticCommand: 'kubectl version',
        resolution:
          'Upgrade `kubectl` (1.29+) and `kind` (0.24+) so the client minor version is within ±1 minor release of the cluster control-plane version, or pass an explicit compatible node image with `--image kindest/node:v1.31.0`.',
      },
    ],
    cleanupInstructions:
      'Keep the `atlas-lab` cluster running if you are continuing to Labs 2–14 in the Kubernetes Local Lab Track. Only run the cluster deletion step below when you want to tear down the entire local cluster.',
    cleanupWarning:
      'Deleting the `atlas-lab` cluster removes all nodes and workloads inside it. Keep it running if you plan to proceed to Lab 2 next.',
    cleanupSteps: [
      {
        description: 'Delete the local kind cluster when you are completely finished with the lab track',
        command: 'kind delete cluster --name atlas-lab',
        platform: 'any',
        effect: 'Destroys the entire atlas-lab local cluster and all control-plane/worker containers',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'what-is-kubernetes-overview': overview,
    'what-kubernetes-is-not': whatItIsNot,
  },
  labs: {
    'k8s-lab-01-local-env-setup': localEnvSetupLab,
  },
  simulations: {},
};
