import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const k8sPodAndServiceVipScene: SceneDefinition = {
  id: 'net-scene-k8s-cni-and-service-vip',
  type: 'topology',
  title: 'Kubernetes Flat CNI Pod Network & Kernel Service ClusterIP DNAT',
  description:
    'Shows Pods across two worker nodes with unique routable Pod IPs (10.244.1.0/24 and 10.244.2.0/24) communicating without NAT via CNI, stabilized behind a virtual ClusterIP Service (10.96.42.10:80) that kernel-DNATs only to Ready EndpointSlice Pods.',
  visualContext: { system: 'kubernetes' },
  nodes: [
    {
      id: 'frontend-pod',
      type: 'server',
      asset: 'kubernetes:pod',
      label: 'frontend-pod (10.244.1.14)',
      position: { x: 60, y: 180 },
      data: { Node: 'worker-1', Netns: 'Shared Pod Sandbox' },
    },
    {
      id: 'orders-svc',
      type: 'loadbalancer',
      asset: 'kubernetes:service',
      label: 'orders-svc (ClusterIP 10.96.42.10:80)',
      position: { x: 330, y: 180 },
      data: { Selector: 'app=orders', Mechanism: 'Kernel eBPF / IPVS / iptables DNAT' },
    },
    {
      id: 'orders-pod-1',
      type: 'server',
      asset: 'kubernetes:pod',
      label: 'orders-7d9a (10.244.1.22:8080)',
      position: { x: 630, y: 60 },
      data: { Node: 'worker-1', Readiness: 'Ready (In EndpointSlice)' },
    },
    {
      id: 'orders-pod-2',
      type: 'server',
      asset: 'kubernetes:pod',
      label: 'orders-4c1b (10.244.2.35:8080)',
      position: { x: 630, y: 180 },
      data: { Node: 'worker-2', Readiness: 'Ready (In EndpointSlice)' },
    },
    {
      id: 'orders-pod-3',
      type: 'server',
      asset: 'kubernetes:pod',
      label: 'orders-9f0e (10.244.2.39:8080)',
      position: { x: 630, y: 300 },
      data: { Node: 'worker-2', Readiness: 'Ready (In EndpointSlice)' },
    },
  ],
  boundaries: [
    {
      id: 'node1-cidr',
      label: 'Worker Node 1 (Pod CIDR 10.244.1.0/24)',
      kind: 'network',
      nodeIds: ['frontend-pod', 'orders-pod-1'],
    },
    {
      id: 'svc-virtual-plane',
      label: 'Virtual Service VIP (Kernel DNAT)',
      kind: 'scope',
      nodeIds: ['orders-svc'],
    },
    {
      id: 'node2-cidr',
      label: 'Worker Node 2 (Pod CIDR 10.244.2.0/24)',
      kind: 'network',
      nodeIds: ['orders-pod-2', 'orders-pod-3'],
    },
  ],
  edges: [
    {
      id: 'pod-to-vip',
      source: 'frontend-pod',
      target: 'orders-svc',
      edgeType: 'request',
      label: 'TCP dst 10.96.42.10:80',
      flow: 'allow',
    },
    {
      id: 'vip-to-pod1',
      source: 'orders-svc',
      target: 'orders-pod-1',
      edgeType: 'request',
      label: 'DNAT → 10.244.1.22:8080 (Local Bridge)',
      flow: 'allow',
    },
    {
      id: 'vip-to-pod2',
      source: 'orders-svc',
      target: 'orders-pod-2',
      edgeType: 'request',
      label: 'DNAT → 10.244.2.35:8080 (Cross-Node CNI)',
      flow: 'allow',
    },
    {
      id: 'vip-to-pod3',
      source: 'orders-svc',
      target: 'orders-pod-3',
      edgeType: 'request',
      label: 'DNAT → 10.244.2.39:8080 (Cross-Node CNI)',
      flow: 'allow',
    },
  ],
  states: [
    {
      id: 'k8s-flat-overview',
      label: '1. Flat CNI Network — Every Pod owns a unique, cluster-routable IP',
      description:
        'Unlike single-host Docker where every host reuses 172.17.0.0/16 behind port NAT, CNI gives Worker 1 (10.244.1.0/24) and Worker 2 (10.244.2.0/24) non-overlapping CIDRs so any Pod reaches any Pod directly without source NAT.',
      nodeOverrides: {
        'frontend-pod': { status: 'active' },
        'orders-svc': { status: 'active' },
        'orders-pod-1': { status: 'active' },
        'orders-pod-2': { status: 'active' },
        'orders-pod-3': { status: 'active' },
      },
    },
    {
      id: 'k8s-vip-dnat',
      label: '2. Service ClusterIP — Kernel DNAT from :80 (port) to :8080 (targetPort)',
      description:
        '10.96.42.10 does not exist on any physical NIC! Right inside Worker 1’s kernel, eBPF / IPVS / iptables intercepts dst 10.96.42.10:80, rewrites dst to Ready Pod 10.244.2.35:8080, and CNI routes the packet to Worker 2 preserving src 10.244.1.14.',
      nodeOverrides: {
        'frontend-pod': { status: 'active' },
        'orders-svc': {
          status: 'active',
          data: { Selector: 'app=orders', Mechanism: 'Selected 10.244.2.35:8080' },
        },
        'orders-pod-2': { status: 'active' },
      },
      edgeOverrides: {
        'pod-to-vip': { animated: true, flow: 'allow' },
        'vip-to-pod2': { animated: true, flow: 'allow' },
      },
    },
    {
      id: 'k8s-readiness-removal',
      label: '3. Ephemeral Pod Churn — Unready Pod pruned from EndpointSlice',
      description:
        'When orders-9f0e fails its Readiness Probe (or terminates during a rollout), Kubernetes removes 10.244.2.39 from EndpointSlices so nodes asynchronously update kernel DNAT rules while ClusterIP 10.96.42.10 never changes (production Pods pair this with preStop sleep hooks to drain propagation lag cleanly).',
      nodeOverrides: {
        'frontend-pod': { status: 'active' },
        'orders-svc': {
          status: 'active',
          data: { Selector: '2/3 Ready Endpoints', Mechanism: 'Graceful Traffic Drain' },
        },
        'orders-pod-1': { status: 'active' },
        'orders-pod-2': { status: 'active' },
        'orders-pod-3': {
          status: 'error',
          data: { Node: 'worker-2', Readiness: 'NotReady (Removed from VIP)' },
        },
      },
      edgeOverrides: {
        'pod-to-vip': { animated: true, flow: 'allow' },
        'vip-to-pod1': { animated: true, flow: 'allow' },
        'vip-to-pod2': { animated: true, flow: 'allow' },
        'vip-to-pod3': { animated: false, flow: 'blocked', label: 'Excluded from EndpointSlice' },
      },
    },
  ],
};

const k8sIngressCoreDnsNetPolScene: SceneDefinition = {
  id: 'net-scene-k8s-ingress-coredns-netpol',
  type: 'sequence',
  title: 'End-to-End Kubernetes Traffic: L7 Ingress → Pod → CoreDNS → NetworkPolicy Enforcement',
  description:
    'Traces an external HTTPS request entering an L7 Ingress controller, routing to a web Pod, resolving an internal database Service via CoreDNS (UDP/TCP 53), passing NetworkPolicy enforcement, and blocking an unauthorized analytics Pod.',
  visualContext: { system: 'kubernetes' },
  nodes: [
    {
      id: 'ext-https',
      type: 'client',
      label: 'Internet User',
      position: { x: 0, y: 0 },
      data: { Target: 'https://shop.example.com/checkout' },
    },
    {
      id: 'k8s-ingress',
      type: 'gateway',
      asset: 'kubernetes:ingress',
      label: 'Ingress / Gateway Proxy',
      position: { x: 0, y: 0 },
      data: { Layer: 'L7 TLS Termination & Path Routing' },
    },
    {
      id: 'web-pod',
      type: 'server',
      asset: 'kubernetes:pod',
      label: 'checkout-pod (ns: prod)',
      position: { x: 0, y: 0 },
      data: { Labels: 'app=checkout', IP: '10.244.1.18' },
    },
    {
      id: 'coredns-svc',
      type: 'network',
      asset: 'kubernetes:service',
      label: 'CoreDNS (kube-dns :53)',
      position: { x: 0, y: 0 },
      data: { VIP: '10.96.0.10', Zone: 'svc.cluster.local' },
    },
    {
      id: 'db-pod',
      type: 'database',
      asset: 'kubernetes:pod',
      label: 'orders-db-pod (ns: prod)',
      position: { x: 0, y: 0 },
      data: { Policy: 'Allow ONLY app=checkout on :5432' },
    },
    {
      id: 'analytics-pod',
      type: 'server',
      asset: 'kubernetes:pod',
      label: 'analytics-pod (ns: data)',
      position: { x: 0, y: 0 },
      data: { Labels: 'app=analytics', Policy: 'Denied by orders-db NetworkPolicy' },
    },
  ],
  edges: [
    {
      id: 'k8s-1',
      source: 'ext-https',
      target: 'k8s-ingress',
      edgeType: 'request',
      label: '1. HTTPS :443 (SNI: shop.example.com) → L7 Ingress Proxy',
      flow: 'allow',
    },
    {
      id: 'k8s-2',
      source: 'k8s-ingress',
      target: 'web-pod',
      edgeType: 'request',
      label: '2. Route /checkout → checkout-svc → checkout-pod:8080',
      flow: 'allow',
    },
    {
      id: 'k8s-3',
      source: 'web-pod',
      target: 'coredns-svc',
      edgeType: 'request',
      label: '3. DNS Query orders-db.prod.svc.cluster.local (UDP/TCP 53)',
      flow: 'allow',
    },
    {
      id: 'k8s-4',
      source: 'coredns-svc',
      target: 'web-pod',
      edgeType: 'response',
      label: '4. CoreDNS Answer → Service ClusterIP 10.96.88.5',
      flow: 'allow',
    },
    {
      id: 'k8s-5',
      source: 'web-pod',
      target: 'db-pod',
      edgeType: 'data',
      label: '5. DNAT → orders-db:5432 (Permitted by CNI NetworkPolicy!)',
      flow: 'allow',
    },
    {
      id: 'k8s-6',
      source: 'analytics-pod',
      target: 'db-pod',
      edgeType: 'data',
      label: '6. analytics-pod → orders-db:5432 DROPPED by NetworkPolicy',
      flow: 'deny',
    },
  ],
  // Sequence invariant: states.length (7) === edges.length (6) + 1
  states: [
    {
      id: 'k8s-init',
      label: 'Architecture — Combining L7 Ingress, CoreDNS, Service VIPs & L3/L4 NetworkPolicy',
      description:
        'Every Kubernetes networking primitive maps cleanly onto a core networking concept you already mastered: Ingress = L7 Reverse Proxy, CoreDNS = Authoritative Cluster DNS, Service = Kernel DNAT VIP, and NetworkPolicy = Stateful L3/L4 Firewall.',
    },
    {
      id: 'k8s-s1',
      label: '1. External HTTPS hits one shared Cloud LB + L7 Ingress Controller',
      description:
        'Instead of paying for 30 separate cloud L4 Load Balancers for 30 microservices, one external LoadBalancer feeds an Ingress / Gateway proxy Pod that terminates TLS 1.3 (SNI: shop.example.com).',
      nodeOverrides: { 'ext-https': { status: 'active' }, 'k8s-ingress': { status: 'active' } },
      edgeOverrides: { 'k8s-1': { animated: true, flow: 'allow' } },
    },
    {
      id: 'k8s-s2',
      label: '2. Ingress routes /checkout to checkout-pod:8080',
      description:
        'Inspecting HTTP Host and path (/checkout), the L7 Ingress controller forwards the request (with X-Forwarded-For) to a Ready checkout-pod endpoint in namespace prod.',
      nodeOverrides: { 'k8s-ingress': { status: 'active' }, 'web-pod': { status: 'active' } },
      edgeOverrides: { 'k8s-2': { animated: true, flow: 'allow' } },
    },
    {
      id: 'k8s-s3',
      label: '3. checkout-pod queries CoreDNS (10.96.0.10:53) for orders-db',
      description:
        'Using /etc/resolv.conf search domain prod.svc.cluster.local (and egress NetworkPolicy allowing UDP/53 + TCP/53 to CoreDNS!), checkout-pod queries orders-db.',
      nodeOverrides: { 'web-pod': { status: 'active' }, 'coredns-svc': { status: 'active' } },
      edgeOverrides: { 'k8s-3': { animated: true, flow: 'allow' } },
    },
    {
      id: 'k8s-s4',
      label: '4. CoreDNS returns stable Service ClusterIP 10.96.88.5',
      description:
        'CoreDNS answers with the stable ClusterIP of orders-db Service (10.96.88.5) — shielding checkout-pod from individual database Pod IP replacements.',
      nodeOverrides: { 'coredns-svc': { status: 'active' }, 'web-pod': { status: 'active' } },
      edgeOverrides: { 'k8s-4': { animated: true, flow: 'allow' } },
    },
    {
      id: 'k8s-s5',
      label: '5. Kernel DNAT + CNI NetworkPolicy verifies app=checkout → TCP/5432',
      description:
        'Kernel DNAT translates 10.96.88.5:5432 to orders-db-pod’s IP. Before delivering SYN, the CNI plugin evaluates orders-db’s NetworkPolicy: because source Pod carries label app=checkout in namespace prod, TCP/5432 is ALLOWED while any unapproved Pod is dropped!',
      nodeOverrides: { 'web-pod': { status: 'active' }, 'db-pod': { status: 'active' } },
      edgeOverrides: { 'k8s-5': { animated: true, flow: 'allow' } },
    },
    {
      id: 'k8s-s6',
      label: '6. Unauthorized analytics-pod → orders-db:5432 DROPPED by NetworkPolicy',
      description:
        'When an unapproved pod (app=analytics in another namespace) opens TCP/5432 to orders-db-pod, CNI evaluates the same NetworkPolicy and silently drops its SYN packet — protecting east-west database access without IP allowlists.',
      nodeOverrides: { 'analytics-pod': { status: 'error' }, 'db-pod': { status: 'active' } },
      edgeOverrides: { 'k8s-6': { animated: true, flow: 'deny' } },
    },
  ],
};

const k8sPodAndServiceLesson: LessonBody = {
  learningObjectives: [
    'Explain why single-host Docker `-p` port NAT breaks at cluster scale and state the **three rules of the Kubernetes flat Pod network**',
    'Contrast **Overlay CNI** (`VXLAN` / `Geneve` UDP encapsulation) vs. **VPC-Native Routed CNI** (AWS VPC CNI / Azure CNI Overlay vs. Direct)',
    'Trace how **`Service`** types (**`ClusterIP`**, **`NodePort`**, **`LoadBalancer`**) map `port` → `targetPort` across Ready `EndpointSlice` IPs via Linux kernel `iptables` / `IPVS` / `eBPF` DNAT',
  ],
  analogy:
    'If Docker networking turns each host into a separate apartment building hiding behind its own NAT street number and port-forwarding buzzer codes (`:32768`, `:32769`), **Kubernetes CNI** wires the entire campus onto **one flat corporate IP network** where every Pod gets its own unique direct-dial extension (`10.244.x.y`) — and a **Kubernetes `Service`** is a permanent department hotline (`10.96.42.10`) programmed into every hallway switchboard so callers never care when individual workers clock out and get replaced.',
  visualization: k8sPodAndServiceVipScene,
  sections: [
    {
      heading: 'Why Docker Port NAT Breaks Across Nodes — and the Kubernetes Flat Network Model',
      blocks: [
        {
          type: 'paragraph',
          text: 'On a single Linux VM, Docker’s default `172.17.0.0/16` bridge + `-p hostPort:containerPort` works great. Now imagine scaling to **50 worker nodes** running 2,000 microservices: every node independently assigns overlapping `172.17.0.2` IPs to its own local containers, two replicas cannot both claim `-p 8080:8080` on the same node, and every service would have to track messy `NodeIP:31842` port mappings!',
        },
        {
          type: 'paragraph',
          text: 'Kubernetes eliminates per-host port coordination by enforcing **three non-negotiable networking invariants** across the cluster:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Shared Sandbox `netns` Inside Each Pod:** Containers *inside the same Pod* join one shared `pause` container network namespace (`--network container:pause`). They share **one single Pod IP** and talk to sidecars over `localhost` (`127.0.0.1`).',
            '**Unique Cluster-Wide Pod IP:** Every Pod receives its own unique IP address (e.g., Worker 1 allocates from `10.244.1.0/24`, Worker 2 from `10.244.2.0/24` — zero IP overlap!).',
            '**Direct Pod-to-Pod Without NAT (While Services Use Kernel DNAT):** Any Pod on any node can send IP packets directly to any other Pod’s IP on any node **without source or destination NAT** (`10.244.1.14` sees `10.244.2.35`, and vice versa). By contrast, `Service` ClusterIP virtual IPs rely on node-local kernel DNAT (`iptables`/`IPVS`/`eBPF`) to pick a backend Pod IP.',
          ],
        },
        {
          type: 'comparisonTable',
          headers: ['CNI Data-Plane Pattern', 'How Cross-Node Packets Travel on the Wire', 'Cloud & Operational Trade-Offs'],
          rows: [
            [
              '**Overlay Encapsulation** (Calico VXLAN, Cilium VXLAN/Geneve, Flannel)',
              'Pod packet (`10.244.1.14 → 10.244.2.35`) enters host `veth`, gets wrapped inside an **outer UDP packet** (`Worker1_IP → Worker2_IP`, `UDP/4789` Calico/IANA VXLAN, `UDP/8472` Flannel/Cilium VXLAN, or `UDP/6081` Geneve), crosses the cloud subnet, and gets decapsulated on Worker 2.',
              '**Conserves scarce Cloud VPC subnet IPs** (Pod CIDRs live in an independent overlay space!). Costs `~50 bytes` of outer IP+UDP+VXLAN header overhead (CNI automatically sets Pod `eth0` `MTU = 1450` on `1500`-MTU networks to avoid fragmentation!).',
            ],
            [
              '**VPC-Native / Direct Routing** (AWS VPC CNI, Azure CNI, GKE Alias IPs, BGP)',
              'Pods receive real VPC subnet IPs (or secondary ENI / alias ranges) directly; the cloud SDN fabric routes `Pod A → Pod B` natively at Layer 3 with **zero UDP encapsulation**.',
              'Line-rate MTU (`1500` / `9001`), native VPC Flow Logs per Pod IP, and direct reachability from peered VPCs — **but burns VPC subnet IPv4 addresses rapidly** if subnets were sized too small (`/24` only holds ~250 IPs total!).',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Running out of IPv4 addresses in EKS/AKS/GKE worker subnets because a `/24` subnet couldn’t hold 40 nodes × 30 VPC-native Pod IPs (`1,200 IPs`) is one of the top real-world cloud re-architecture headaches! Size VPC Pod subnets generously (`/18` or `/19`), use secondary `100.64.0.0/10` CGNAT Pod CIDRs, or enable CNI Overlay mode.',
        },
      ],
    },
    {
      heading: 'Why `Service` Virtual IPs Exist: `ClusterIP`, `NodePort`, and `LoadBalancer`',
      blocks: [
        {
          type: 'paragraph',
          text: 'If every Pod already has a routable IP, why is hardcoding a Pod IP (`10.244.2.35`) an anti-pattern? Because **Pods are ephemeral**: every `Deployment` rollout, node drain, or Horizontal Pod Autoscaler event destroys old Pods and creates brand-new Pods with **brand-new IPs**!',
        },
        {
          type: 'paragraph',
          text: 'A Kubernetes **`Service`** provides one stable Virtual IP (**`ClusterIP`**, e.g. `10.96.42.10`) and DNS name backed dynamically by label selectors (`selector: { app: orders }`). **Crucial networking insight:** If you SSH onto a Kubernetes node and run `ip addr`, you will **not** find `10.96.42.10` bound as a running server process! Instead, `kube-proxy` (via Linux **`iptables`** or **`IPVS`**) or **Cilium (`eBPF`)** programs **kernel-level DNAT rules** on every node watching `EndpointSlice` objects:',
        },
        {
          type: 'comparisonTable',
          headers: ['Service Type', 'Network Scope', 'How Traffic Flows Under the Hood'],
          rows: [
            [
              '**`ClusterIP`** (Default)',
              '**Internal East-West Only** (reachable only from inside the cluster)',
              'Caller dials `10.96.42.10:80` (`Service.spec.ports.port`). Right inside the **caller node’s own Linux kernel**, `eBPF`/`IPVS`/`iptables` picks a **Ready** Pod from `EndpointSlice` and DNATs destination to `10.244.2.35:8080` (`targetPort`), sending the packet straight across CNI to that Pod!',
            ],
            [
              '**`NodePort`**',
              'ClusterIP **+** Static Port (`30000–32767`) on **Every Worker Node IP**',
              'Builds on `ClusterIP`: hitting `AnyWorkerNodeIP:30080` from outside the cluster triggers kernel DNAT (plus SNAT unless `externalTrafficPolicy: Local` is set) to reach Ready Pods on `:targetPort`.',
            ],
            [
              '**`LoadBalancer`**',
              'NodePort/ClusterIP **+** Provisioned **Cloud L4 Load Balancer** (AWS NLB, Azure SLB)',
              'Cloud Controller Manager calls AWS/Azure/GCP APIs to create an external **Layer 4 Load Balancer** with a public (or internal VPC) VIP that health-checks nodes (or routes directly to Pod IPs in IP-target mode).',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Developer Perspective: Always verify the three port fields on a Kubernetes Service when debugging `Connection refused`:\n- **`port`** (`80`): port callers dial on the Service `ClusterIP`.\n- **`targetPort`** (`8080`): actual port your container process listens on (`0.0.0.0:8080`) inside the Pod! If your Node.js app listens on `3000` and `targetPort` says `8080`, `ClusterIP` DNAT lands on `PodIP:8080` → immediate `TCP RST`!\n- **`nodePort`** (`30000–32767`): external port opened on node NICs (`NodePort` / `LoadBalancer` types only).\n*(For deep Kubernetes controller & `EndpointSlice` lifecycle internals, explore the dedicated `service`, `clusterip`, `nodeport`, and `loadbalancer-service` concepts in the **Kubernetes Fundamentals** domain.)*',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-kubernetes-networking-bridge-1',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective: 'State the three Kubernetes Pod networking rules and distinguish intra-Pod localhost from cross-Pod CNI routing',
      prompt:
        'Pod `checkout-6f8b` runs two containers inside the same Pod (`app` listening on `:8080` and `metrics-sidecar` listening on `:9090`), while Pod `inventory-2a1c` runs on another worker node. How do `app` and `metrics-sidecar` communicate versus how `checkout-6f8b` communicates with `inventory-2a1c`?',
      options: [
        {
          id: 'opt-every-pod-uses-p-flag',
          label: 'Both containers inside `checkout-6f8b` receive separate `docker0` IPs and need `docker run -p` port-forwarding rules to connect internally',
          correct: false,
          explanation:
            'Containers in the same Pod share a single `pause` sandbox `netns` and a single Pod IP.',
        },
        {
          id: 'opt-shared-pod-netns-vs-flat-cni',
          label: '`app` and `metrics-sidecar` share one Pod `netns` over `localhost`, while `checkout-6f8b` reaches `inventory-2a1c` via flat CNI Pod IPs',
          correct: true,
          explanation:
            'Every Pod is a shared network namespace (`localhost` within the Pod, no duplicate ports allowed between containers in the *same* Pod), while inter-Pod communication uses flat CNI routing across unique cluster-wide Pod IPs (typically behind `inventory`’s `Service` VIP) without NAT.',
        },
        {
          id: 'opt-all-pods-share-localhost-across-cluster',
          label: 'All Pods across worker nodes share a cluster-wide `127.0.0.1` loopback, so `checkout-6f8b` reaches Node 2 over `localhost`',
          correct: false,
          explanation:
            '`127.0.0.1` is strictly scoped to a single Pod’s own network namespace.',
        },
        {
          id: 'opt-cross-node-requires-public-internet',
          label: 'Cross-node Pod traffic must hairpin through an external NAT Gateway because worker nodes assign overlapping `172.17.0.2` Pod IPs',
          correct: false,
          explanation:
            'Unlike per-host `docker0` bridges, Kubernetes CNI allocates non-overlapping cluster-wide Pod CIDRs and routes Pod-to-Pod traffic directly without NAT (via overlay or native VPC routing).',
        },
      ],
    },
    {
      id: 'net-kc-kubernetes-networking-bridge-2',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Trace Kubernetes Service ClusterIP kernel DNAT, Readiness gating, and port vs. targetPort mismatches',
      prompt:
        'You deploy a Go API container listening on `0.0.0.0:8080` with label `app: payments` (3 Ready Pods). You create a `ClusterIP` Service `payments-svc` with `selector: { app: payments }`, `port: 80`, and `targetPort: 80` (forgetting to set `targetPort: 8080`). What happens when another Pod runs `curl http://payments-svc`?',
      options: [
        {
          id: 'opt-coredns-returns-nxdomain-targetport',
          label: 'CoreDNS probes container port `:80` continuously and returns `NXDOMAIN` whenever `targetPort` mismatches the binary',
          correct: false,
          explanation:
            'CoreDNS publishes the `Service` `ClusterIP` as soon as the `Service` object exists, regardless of whether `targetPort` matches the listening socket.',
        },
        {
          id: 'opt-service-pod-crashes-oom',
          label: 'The `payments-svc` proxy Pod fails readiness probes and restarts in `CrashLoopBackOff` with exit status `OOMKilled`',
          correct: false,
          explanation:
            'A Kubernetes `Service` is not a Pod or container — it is a control-plane API object realized via kernel `eBPF` / `IPVS` / `iptables` DNAT rules.',
        },
        {
          id: 'opt-arp-fails-on-node',
          label: 'CNI VXLAN encapsulation drops traffic when `Service.spec.ports.port` (`80`) uses a mismatched number from `targetPort`',
          correct: false,
          explanation:
            'CNI VXLAN forwards packets natively across nodes; `port` to `targetPort` mapping is standard kernel DNAT and fails only when nothing listens on `targetPort`.',
        },
        {
          id: 'opt-dnat-wrong-targetport-rst',
          label: 'CoreDNS resolves `ClusterIP`, kernel DNATs to `PodIP:80` (closed inside Pod), and the Pod replies `TCP RST`',
          correct: true,
          explanation:
            '`Service.spec.ports.port` (`80`) is the virtual ClusterIP port, while `targetPort` (`8080`) must match the listening container socket inside the Pod or the kernel immediately emits `TCP RST` (`Connection refused`).',
        },
      ],
    },
  ],
};

const k8sCoreDnsIngressAndNetPolLesson: LessonBody = {
  learningObjectives: [
    'Resolve Kubernetes Services via **CoreDNS** (`<service>.<namespace>.svc.cluster.local`), `/etc/resolv.conf` search domains, and `ndots:5` lookup mechanics',
    'Explain how **`Ingress`** (and **Gateway API**) consolidates dozens of HTTPS microservices behind a single **Layer 7 Reverse Proxy** terminating TLS 1.3 and routing to internal `ClusterIP` Services',
    'Replace Kubernetes’s default-allow east-west posture with zero-trust **`NetworkPolicy`** pod/namespace selectors — without accidentally breaking CoreDNS (`UDP/53` + `TCP/53`)!',
  ],
  analogy:
    'Think of a Kubernetes cluster as an enterprise tech campus: **CoreDNS** is the internal phone directory (`orders.prod.svc.cluster.local`), **Ingress** is the single glass main lobby where external HTTPS visitors check in and get routed by URL path instead of cutting 40 separate street doors (`type: LoadBalancer`), and **`NetworkPolicy`** adds badge-reader doors between internal hallways that otherwise start wide open by default!',
  visualization: k8sIngressCoreDnsNetPolScene,
  sections: [
    {
      heading: 'Service Discovery with CoreDNS & Search Domains (`svc.cluster.local`)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Even though a `Service` `ClusterIP` (`10.96.42.10`) survives Pod restarts, recreating the `Service` itself or deploying to staging vs. production assigns a different `ClusterIP`. Applications therefore **never hardcode `ClusterIP`s** — they dial DNS names served by **CoreDNS** (running as replicated Pods behind the well-known `kube-dns` `ClusterIP`, typically `10.96.0.10:53`):',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'Typical /etc/resolv.conf injected by kubelet into a Pod in namespace "prod"',
          code: `nameserver 10.96.0.10
search prod.svc.cluster.local svc.cluster.local cluster.local
options ndots:5`,
        },
        {
          type: 'list',
          items: [
            '**Same-Namespace Short Name (`http://orders`):** Because `prod.svc.cluster.local` is the first `search` suffix, a Pod in `prod` calling `orders` automatically queries **`orders.prod.svc.cluster.local`** → `10.96.42.10`!',
            '**Cross-Namespace Name (`http://orders.payments` or `http://orders.payments.svc.cluster.local`):** Pods in `frontend` namespace reach a Service in `payments` namespace by appending `.<namespace>` (since Kubernetes `Services` are namespace-scoped, while Pod IPs beneath them remain cluster-routable).',
            '**The `ndots:5` External DNS Amplification Nuance:** `options ndots:5` tells libc: *"Any hostname containing fewer than 5 dots might be an internal cluster name — try appending all 3 `search` domains FIRST before querying it as an absolute external domain!"* Thus calling `api.stripe.com` (2 dots `< 5`) triggers queries for `api.stripe.com.prod.svc.cluster.local` (`NXDOMAIN`), `.svc.cluster.local` (`NXDOMAIN`), `.cluster.local` (`NXDOMAIN`), and finally `api.stripe.com.`! High-QPS egress services can eliminate those 6 wasted DNS packets (`A` + `AAAA` × 3) via **NodeLocal DNSCache**, lowering `ndots`, or adding a trailing dot (`api.stripe.com.`) where supported.',
          ],
        },
      ],
    },
    {
      heading: 'North-South Layer 7 Routing: `Ingress` & Gateway API vs. `type: LoadBalancer`',
      blocks: [
        {
          type: 'paragraph',
          text: 'Remember our Layer 4 vs. Layer 7 Load Balancer comparison from **Application Networking (Proxies, Load Balancers & CDNs)**? It maps **1-to-1** onto Kubernetes external exposure:',
        },
        {
          type: 'list',
          items: [
            '**Why 30 `Service`s of `type: LoadBalancer` Is Expensive:** Every `type: LoadBalancer` Service typically provisions a dedicated cloud Load Balancer (`$15–$25+/month` each + separate public IPv4s + separate DNS records) operating at Layer 4.',
            '**How `Ingress` (and modern `Gateway API`) Solves It:** You deploy **one** in-cluster Layer 7 Reverse Proxy fleet (`Ingress-NGINX`, `Envoy Gateway`, `Traefik`, or cloud-native AWS ALB Controller) exposed via **one single external `LoadBalancer`** (or cloud L7 ALB). Every backend microservice stays a purely private **`type: ClusterIP` Service**! `Ingress` / `HTTPRoute` YAML rules configure TLS 1.3 `SNI` certificates (`cert-manager` + Let’s Encrypt) and route `shop.example.com/api/orders` → `orders-svc:80` and `shop.example.com/api/catalog` → `catalog-svc:80`.',
            '**Important Pod-IP Bypass Detail:** Most L7 Ingress controllers watch Kubernetes `EndpointSlice`s directly and load-balance HTTP/2 & gRPC requests **straight to Ready Pod IPs (`10.244.x.y:8080`)**, bypassing `ClusterIP` `iptables` L4 connection stickiness and enabling true per-request L7 load balancing!',
          ],
        },
      ],
    },
    {
      heading: 'East-West Zero-Trust Firewalling with `NetworkPolicy`',
      blocks: [
        {
          type: 'paragraph',
          text: 'Here is the single biggest security surprise for teams migrating from segmented VPCs or user-defined Docker bridges into Kubernetes: **by default, Kubernetes allows ALL Pods in ALL namespaces to talk to ALL other Pods in the cluster!** Without a policy, a compromised marketing blog Pod in namespace `public-web` can open TCP connections straight to `orders-db:5432` in namespace `prod`.',
        },
        {
          type: 'paragraph',
          text: 'Kubernetes **`NetworkPolicy`** resources instruct a policy-capable **CNI plugin** (`Cilium`, `Calico`, `Azure NPM`, `AWS VPC CNI Network Policy` — note that basic `Flannel` alone **ignores** `NetworkPolicy`!) to program stateful Layer 3/4 allowlists dynamically by **Pod and Namespace labels** rather than fragile IP CIDRs:',
        },
        {
          type: 'code',
          language: 'yaml',
          caption: 'Locking down orders-db ingress AND permitting checkout egress to orders-db:5432 + CoreDNS UDP/53 & TCP/53',
          code: `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: orders-db-zero-trust
  namespace: prod
spec:
  podSelector:
    matchLabels:
      app: orders-db
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: checkout      # ONLY checkout Pods in namespace "prod"...
      ports:
        - protocol: TCP
          port: 5432             # ...may connect to TCP/5432!
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: checkout-egress-zero-trust
  namespace: prod
spec:
  podSelector:
    matchLabels:
      app: checkout
  policyTypes:
    - Egress
  egress:
    - to:
        - podSelector:
            matchLabels:
              app: orders-db
      ports:
        - protocol: TCP
          port: 5432
    - to:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: kube-system
          podSelector:
            matchLabels:
              k8s-app: kube-dns
      ports:
        - protocol: UDP
          port: 53               # Mandatory: BOTH UDP/53 AND TCP/53 for CoreDNS!
        - protocol: TCP
          port: 53`,
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: **Two `NetworkPolicy` traps cause instant production incidents:**\n1. **Silent Non-Enforcement:** The Kubernetes API server happily accepts `kubectl apply -f networkpolicy.yaml` even if your CNI plugin does not implement `NetworkPolicy`! Always test an unauthorized `curl`/`nc` from a separate test Pod to prove drops actually occur.\n2. **Forgetting CoreDNS on Default-Deny `Egress`:** The moment a `NetworkPolicy` lists `policyTypes: ["Egress"]` on a Pod, *all* unlisted egress from that Pod flips to **default-deny** — including DNS! Always explicitly permit **`UDP/53` AND `TCP/53`** to `kube-dns` / `CoreDNS` whenever restricting `Egress`.\n*(To dive deeper into manifest authoring, controller reconciliation, and troubleshooting, visit `ingress-architecture`, `coredns`, and `kubernetes-networkpolicy` in **Kubernetes Fundamentals**.)*',
        },
      ],
    },
    {
      heading: 'Putting It All Together: Complete Service-to-Service Packet Walk',
      blocks: [
        {
          type: 'list',
          ordered: true,
          items: [
            '**1. External North-South Ingress:** Browser resolves `shop.example.com` → Cloud LB VIP → TLS 1.3 terminates on L7 `Ingress` proxy Pod (`SNI: shop.example.com`), which matches `/checkout` and forwards HTTP with `X-Forwarded-For` to `checkout-pod` (`10.244.1.18:8080`).',
            '**2. East-West DNS Discovery:** `checkout-pod` dials `orders-db:5432`. Its C library checks `/etc/resolv.conf`, appends `prod.svc.cluster.local`, and sends a `UDP/53` query to `10.96.0.10:53` (kernel-DNATted to a Ready `CoreDNS` Pod), receiving `Service` `ClusterIP` **`10.96.88.5`**.',
            '**3. Kernel Service VIP DNAT + CNI Delivery:** `checkout-pod` sends `TCP SYN` (`10.244.1.18:48210 → 10.96.88.5:5432`). Worker 1’s kernel (`eBPF` / `IPVS` / `iptables`) translates destination to Ready `orders-db-pod` (`10.244.2.50:5432`), and CNI delivers the packet to Worker 2.',
            '**4. Stateful `NetworkPolicy` Verification:** Worker 2’s CNI `eBPF`/netfilter hook checks `orders-db-zero-trust`: source IP `10.244.1.18` maps to label `app=checkout` in `prod`, destination is `TCP/5432` → **ALLOW** (and `conntrack`/eBPF state automatically permits `SYN-ACK` return packets)!',
          ],
        },
      ],
    },
  ],
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-yaml-k8s-service-selector',
      title: 'Fix a Broken Kubernetes Service Selector and TargetPort',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-kubernetes-networking-bridge-3',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Diagnose default-deny Egress NetworkPolicy outages caused by blocking UDP/53 and TCP/53 to CoreDNS',
      prompt:
        'To harden security in namespace `prod`, you apply a `NetworkPolicy` to `checkout` Pods specifying `policyTypes: ["Egress"]` with a single egress rule allowing `TCP/5432` to `app: orders-db` Pods. Immediately afterward, `checkout` fails every database query with `dial tcp: lookup orders-db: i/o timeout`, even though `curl` directly to `orders-db`’s raw Pod IP `:5432` still succeeds! What did the policy break?',
      options: [
        {
          id: 'opt-egress-blocked-coredns-53',
          label: 'Setting `policyTypes: ["Egress"]` flipped unlisted `checkout` egress to default-deny, dropping `UDP/53` and `TCP/53` queries to `CoreDNS`',
          correct: true,
          explanation:
            'In Kubernetes `NetworkPolicy`, once `Egress` is selected on a Pod, every egress packet not matched by an explicit `to`/`ports` rule is dropped — including DNS lookups to `10.96.0.10:53`. Adding an egress allow rule for `UDP/53` and `TCP/53` to `kube-dns` restores DNS while keeping internet egress locked down.',
        },
        {
          id: 'opt-postgres-requires-udp-5432',
          label: 'PostgreSQL wire protocol switches dynamically to `UDP/5432` when `NetworkPolicy` inspects TLS handshakes inside `prod`',
          correct: false,
          explanation:
            'PostgreSQL uses `TCP/5432` (confirmed by the direct Pod IP `:5432` test succeeding); the `lookup orders-db: i/o timeout` error specifically pinpoints DNS timeout.',
        },
        {
          id: 'opt-networkpolicy-deletes-service',
          label: 'Applying an egress `NetworkPolicy` automatically removes `ClusterIP` DNS records from `EndpointSlice` across that namespace',
          correct: false,
          explanation:
            '`NetworkPolicy` only filters L3/L4 packet flows in CNI; it never deletes `Service` or `EndpointSlice` API objects.',
        },
        {
          id: 'opt-coredns-port-443-doh',
          label: 'CoreDNS inside Kubernetes listens exclusively on `TCP/443` DoH rather than plaintext cluster DNS ports inside `kube-system`',
          correct: false,
          explanation:
            'Cluster Pod `/etc/resolv.conf` queries CoreDNS over standard `UDP/53` and `TCP/53`.',
        },
      ],
    },
    {
      id: 'net-kc-kubernetes-networking-bridge-4',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective: 'Compare Kubernetes Ingress (L7 Reverse Proxy) with Service type LoadBalancer and CoreDNS cross-namespace naming',
      prompt:
        'A platform team runs 25 HTTP/gRPC microservices across namespaces `checkout` and `catalog` and wants a single public HTTPS endpoint (`api.example.com`) with TLS 1.3 termination and URL path routing (`/v1/checkout/*`, `/v1/catalog/*`), plus internal calls from `checkout` Pods to the `inventory` Service inside namespace `catalog`. Which architecture achieves both cleanly?',
      options: [
        {
          id: 'opt-25-l4-nlbs-localhost',
          label: 'Expose 25 `type: LoadBalancer` Layer 4 Services sharing one VIP and configure `checkout` to dial `http://localhost` cross-ns',
          correct: false,
          explanation:
            '25 separate L4 `LoadBalancer` Services provision 25 distinct cloud load balancers unable to do URL path routing, and `localhost` never crosses Pods or namespaces.',
        },
        {
          id: 'opt-hardcode-ephemeral-pod-ips',
          label: 'Disable CoreDNS lookups inside `prod` and inject current `10.244.x.y` Pod IPs directly into Pod ConfigMaps on every deploy',
          correct: false,
          explanation:
            'Pod IPs change constantly during autoscaling, rolling updates, and node maintenance — CoreDNS + `Service` VIPs exist specifically to decouple callers from ephemeral Pod IPs.',
        },
        {
          id: 'opt-single-ingress-clusterip-fqdn',
          label: 'Use private `ClusterIP` Services behind one TLS/L7 `Ingress` controller, dialing `inventory.catalog.svc.cluster.local`',
          correct: true,
          explanation:
            'One L7 Ingress/Gateway controller consolidates external TLS 1.3 termination and URL path routing (`/v1/checkout/*`, `/v1/catalog/*`) onto private `ClusterIP` backends, while `<service>.<namespace>.svc.cluster.local` resolves Services cleanly across namespaces.',
        },
        {
          id: 'opt-nodeport-only-no-tls',
          label: 'Expose all 25 microservices directly via high `NodePort`s (`31492–31516`) with static worker-node A-records instead of Ingress',
          correct: false,
          explanation:
            'Raw high `NodePort`s (`30000–32767`) lack TLS termination, standard `:443` firewall compatibility, L7 path routing, and node IP high availability.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-kubernetes-networking-bridge': k8sPodAndServiceLesson,
    'net-k8s-coredns-ingress-and-networkpolicy': k8sCoreDnsIngressAndNetPolLesson,
  },
  labs: {},
  simulations: {},
};
