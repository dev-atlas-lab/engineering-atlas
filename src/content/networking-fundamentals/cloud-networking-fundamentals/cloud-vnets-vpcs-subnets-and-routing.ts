import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const azSubnetComparisonScene: SceneDefinition = {
  id: 'net-scene-vnet-vs-vpc-az-scope',
  type: 'topology',
  title: 'Structural Contrast: AWS Single-AZ Subnets vs. Azure Regional Multi-AZ Subnets',
  description:
    'Side-by-side topology contrasting an AWS VPC where each subnet is bound to a single Availability Zone (requiring subnet-app-1a and subnet-app-1b for Multi-AZ HA) against an Azure VNet where one snet-app subnet spans Zones 1 and 2 across the region.',
  nodes: [
    {
      id: 'awsAlb',
      type: 'loadbalancer',
      label: 'AWS Multi-AZ ALB',
      position: { x: 40, y: 110 },
      data: {
        Provider: 'AWS VPC 10.10.0.0/16',
        Requirement: 'Needs public subnets in ≥ 2 AZs',
      },
      status: 'active',
    },
    {
      id: 'awsSub1a',
      type: 'server',
      label: 'subnet-app-1a (10.10.2.0/24)',
      position: { x: 290, y: 45 },
      data: {
        'Availability Zone': 'us-east-1a ONLY',
        'Usable IPs': '251 (5 reserved by AWS)',
      },
      status: 'active',
    },
    {
      id: 'awsSub1b',
      type: 'server',
      label: 'subnet-app-1b (10.10.3.0/24)',
      position: { x: 290, y: 175 },
      data: {
        'Availability Zone': 'us-east-1b ONLY',
        'Usable IPs': '251 (5 reserved by AWS)',
      },
      status: 'active',
    },
    {
      id: 'azureLb',
      type: 'loadbalancer',
      label: 'Azure Zone-Redundant LB',
      position: { x: 560, y: 110 },
      data: {
        Provider: 'Azure VNet 10.20.0.0/16',
        Scope: 'Zone-redundant frontend IP',
      },
      status: 'active',
    },
    {
      id: 'azureVmZ1',
      type: 'server',
      label: 'App VM — Zone 1 (10.20.2.4)',
      position: { x: 810, y: 45 },
      data: {
        Subnet: 'snet-app (10.20.2.0/24)',
        'First Usable IP': '.4 (.0–.3 & .255 reserved)',
      },
      status: 'active',
    },
    {
      id: 'azureVmZ2',
      type: 'server',
      label: 'App VM — Zone 2 (10.20.2.5)',
      position: { x: 810, y: 175 },
      data: {
        Subnet: 'snet-app (10.20.2.0/24)',
        'AZ Placement': 'Same /24 subnet across Zone 2!',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'e-aws-1a',
      source: 'awsAlb',
      target: 'awsSub1a',
      label: 'AZ-1a target',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-aws-1b',
      source: 'awsAlb',
      target: 'awsSub1b',
      label: 'AZ-1b target (2nd CIDR)',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-az-z1',
      source: 'azureLb',
      target: 'azureVmZ1',
      label: 'Zone 1 (10.20.2.0/24)',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-az-z2',
      source: 'azureLb',
      target: 'azureVmZ2',
      label: 'Zone 2 (same 10.20.2.0/24)',
      edgeType: 'request',
      flow: 'allow',
    },
  ],
  boundaries: [
    {
      id: 'b-aws-vpc',
      label: 'AWS VPC (Subnets Pinned to Single AZ)',
      kind: 'network',
      nodeIds: ['awsAlb', 'awsSub1a', 'awsSub1b'],
    },
    {
      id: 'b-azure-snet',
      label: 'Azure VNet — Single Regional Subnet snet-app Spanning Zones 1 & 2',
      kind: 'network',
      nodeIds: ['azureLb', 'azureVmZ1', 'azureVmZ2'],
    },
  ],
  states: [
    {
      id: 'both-healthy',
      label: 'Normal Multi-AZ Operation',
      description:
        'AWS achieves Multi-AZ resilience by splitting tiers into distinct per-AZ subnets (10.10.2.0/24 in 1a, 10.10.3.0/24 in 1b). Azure places Zone 1 and Zone 2 VMs inside the exact same regional subnet (10.20.2.0/24).',
      edgeOverrides: {
        'e-aws-1a': { animated: true },
        'e-aws-1b': { animated: true },
        'e-az-z1': { animated: true },
        'e-az-z2': { animated: true },
      },
    },
    {
      id: 'az1-outage',
      label: 'Availability Zone 1 Outage',
      description:
        'When AZ-1a / Zone 1 fails, AWS fails over to the separate subnet-app-1b CIDR, whereas Azure fails over to Zone 2 VMs inside the same snet-app 10.20.2.0/24 CIDR.',
      nodeOverrides: {
        awsSub1a: { status: 'error' },
        azureVmZ1: { status: 'error' },
      },
      edgeOverrides: {
        'e-aws-1a': { flow: 'blocked', label: 'AZ-1a unreachable' },
        'e-aws-1b': { animated: true, flow: 'allow' },
        'e-az-z1': { flow: 'blocked', label: 'Zone 1 unreachable' },
        'e-az-z2': { animated: true, flow: 'allow' },
      },
    },
  ],
};

const cloudEgressAndNatScene: SceneDefinition = {
  id: 'net-scene-public-private-igw-nat',
  type: 'topology',
  title: 'Public vs. Private Subnets: Internet Gateway Ingress and Outbound-Only NAT Gateway',
  description:
    'Internet traffic reaches a public load balancer via an Internet Gateway while direct inbound connections to a private VM are blocked; the private VM reaches external HTTPS APIs outbound via a NAT Gateway.',
  nodes: [
    {
      id: 'internetHost',
      type: 'client',
      label: 'Internet User / External API',
      position: { x: 40, y: 140 },
      data: {
        'Public IP': '198.51.100.50',
        Role: 'External client & HTTPS package repo',
      },
      status: 'active',
    },
    {
      id: 'igw',
      type: 'gateway',
      label: 'Internet Edge / AWS IGW',
      position: { x: 260, y: 140 },
      data: {
        AWS: 'Explicit Internet Gateway (igw-01)',
        Azure: 'System backbone internet edge',
      },
      status: 'active',
    },
    {
      id: 'publicLb',
      type: 'loadbalancer',
      label: 'Public Load Balancer (10.0.1.10)',
      position: { x: 500, y: 50 },
      data: {
        Subnet: 'Public Subnet 10.0.1.0/24',
        'Public IP': '203.0.113.10',
        '0.0.0.0/0 Route': 'Internet Gateway',
      },
      status: 'active',
    },
    {
      id: 'natGw',
      type: 'gateway',
      label: 'NAT Gateway (SNAT 203.0.113.45)',
      position: { x: 500, y: 230 },
      data: {
        Role: 'Stateful outbound-only SNAT',
        'Inbound Unsolicited': 'Dropped (no port mapping)',
      },
      status: 'active',
    },
    {
      id: 'privateApp',
      type: 'server',
      label: 'Private App VM (10.0.2.15)',
      position: { x: 770, y: 140 },
      data: {
        Subnet: 'Private Subnet 10.0.2.0/24',
        'Public IP': 'None',
        '0.0.0.0/0 Route': 'NAT Gateway',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'e-in-https',
      source: 'internetHost',
      target: 'igw',
      label: 'HTTPS :443',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-igw-lb',
      source: 'igw',
      target: 'publicLb',
      label: 'DNAT / Public VIP',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-lb-app',
      source: 'publicLb',
      target: 'privateApp',
      label: 'Local /16 route (:8080)',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-app-nat',
      source: 'privateApp',
      target: 'natGw',
      label: '0.0.0.0/0 → NAT GW',
      edgeType: 'data',
      flow: 'allow',
    },
    {
      id: 'e-nat-igw',
      source: 'natGw',
      target: 'igw',
      label: 'SNAT 203.0.113.45',
      edgeType: 'data',
      flow: 'allow',
    },
    {
      id: 'e-direct-attack',
      source: 'igw',
      target: 'privateApp',
      label: 'Direct inbound to 10.0.2.15 (Blocked)',
      edgeType: 'network',
      flow: 'blocked',
    },
  ],
  boundaries: [
    {
      id: 'b-pub',
      label: 'Public Tier (10.0.1.0/24)',
      kind: 'zone',
      nodeIds: ['publicLb', 'natGw'],
    },
    {
      id: 'b-priv',
      label: 'Private Tier (10.0.2.0/24)',
      kind: 'trust',
      nodeIds: ['privateApp'],
    },
  ],
  states: [
    {
      id: 'inbound-via-lb',
      label: '1. Inbound User HTTPS via Public LB',
      description:
        'External clients terminate on the Public Load Balancer (203.0.113.10), which forwards over the local 10.0.0.0/16 route to Private App 10.0.2.15. Direct internet packets to 10.0.2.15 are unroutable and blocked.',
      edgeOverrides: {
        'e-in-https': { animated: true },
        'e-igw-lb': { animated: true },
        'e-lb-app': { animated: true },
        'e-app-nat': { animated: false },
        'e-nat-igw': { animated: false },
        'e-direct-attack': { flow: 'blocked' },
      },
    },
    {
      id: 'outbound-via-nat',
      label: '2. Private Outbound Egress via NAT Gateway',
      description:
        'Private App 10.0.2.15 initiates outbound HTTPS updates via 0.0.0.0/0 → NAT Gateway, which rewrites the source IP to 203.0.113.45 and allows stateful reply packets without opening inbound access.',
      edgeOverrides: {
        'e-in-https': { animated: false },
        'e-igw-lb': { animated: false },
        'e-lb-app': { animated: false },
        'e-app-nat': { animated: true },
        'e-nat-igw': { animated: true },
        'e-direct-attack': { flow: 'blocked' },
      },
    },
  ],
};

const vnetsVpcsAndAzScopeLesson: LessonBody = {
  learningObjectives: [
    'Explain how software-defined cloud virtual networks emulate isolated IP fabrics without Layer 2 broadcast storms',
    'Plan non-overlapping RFC 1918 CIDR blocks and account for the 5 reserved IPv4 addresses per subnet in AWS and Azure',
    'Contrast single-AZ subnets in AWS VPCs with regional multi-AZ subnets in Azure VNets and design HA tiers accordingly',
  ],
  analogy:
    'A physical data center network is welded together out of copper cables, VLAN tags, and broadcast switches; an Azure VNet or AWS VPC is a programmable shipping map where hypervisors encapsulate every packet at the host NIC and teleport it straight to the destination host — no ARP broadcast storms required.',
  sections: [
    {
      heading: 'What a Cloud Virtual Network Really Is Under the Hood',
      blocks: [
        {
          type: 'paragraph',
          text: 'An Azure Virtual Network (VNet) or AWS Virtual Private Cloud (VPC) is a logically isolated, software-defined Layer 3 network scoped to a single cloud region. It exists so thousands of customers can reuse familiar RFC 1918 private address ranges (such as 10.0.0.0/16) on shared physical hypervisors with cryptographic isolation and zero packet leakage.',
        },
        {
          type: 'paragraph',
          text: 'Internally, neither AWS Nitro nor Azure’s Software Defined Networking (SDN) VFP switch runs traditional Spanning Tree or floods Layer 2 Ethernet broadcasts across data center racks. Instead, a distributed mapping plane tracks which physical hypervisor owns each virtual NIC’s private IP. When VM A sends an IP packet to VM B, VM A’s host hypervisor intercepts the frame, answers virtual ARP locally from control-plane metadata, encapsulates the packet onto the physical underlay network, and delivers it directly to VM B’s host.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Because Layer 2 broadcast and multicast are emulated or dropped on cloud fabrics, legacy on-premises failover tools that rely on gratuitous ARP or multicast heartbeats (such as raw VRRP/keepalived VIPs) will not work natively — use cloud load balancers or route-table APIs instead.',
        },
      ],
    },
    {
      heading: 'CIDR Planning and the Five Reserved IPs per Subnet',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every VNet or VPC starts with one or more regional CIDR blocks (commonly /16, such as 10.20.0.0/16 = 65,536 addresses) subdivided into smaller subnet CIDRs (/24 for general workloads, /26 or /27 for gateway/endpoint subnets). If two VNets or VPCs ever need peering or VPN connectivity to on-premises networks, their CIDRs must never overlap — making upfront CIDR allocation one of the hardest mistakes to undo later.',
        },
        {
          type: 'paragraph',
          text: 'Unlike classical on-premises Ethernet where only 2 addresses (.0 network and .255 broadcast) are unusable, both AWS VPC and Azure VNet reserve 5 IPv4 addresses in every subnet (`2^(32 - prefix) - 5` usable IPs):',
        },
        {
          type: 'comparisonTable',
          headers: ['Offset (in 10.20.1.0/24)', 'AWS VPC Purpose', 'Azure VNet Purpose'],
          rows: [
            ['10.20.1.0 (First)', 'Network address', 'Network address'],
            ['10.20.1.1 (+1)', 'Intrinsic VPC router', 'Default gateway'],
            ['10.20.1.2 (+2)', 'VPC DNS (Route 53 Resolver)', 'Azure DNS IP mapping'],
            ['10.20.1.3 (+3)', 'Reserved by AWS for future use', 'Azure DNS IP mapping'],
            ['10.20.1.255 (Last)', 'Network broadcast (unsupported, reserved)', 'Network broadcast (reserved)'],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: In both clouds, the first IP assigned to a VM or Pod ENI in 10.20.1.0/24 is 10.20.1.4! A tiny /28 subnet (16 raw IPs) yields only 11 usable IPs — autoscaling a node pool or rolling a blue/green deployment in an undersized /28 frequently fails mid-rollout with SubnetOutOfIPAddresses.',
        },
      ],
    },
    {
      heading: 'Critical Architectural Difference: Single-AZ vs. Regional Subnets',
      blocks: [
        {
          type: 'paragraph',
          text: 'Although Azure VNets and AWS VPCs look similar on whiteboard diagrams, they differ in one fundamental structural rule that changes every Terraform or Bicep module you write: Availability Zone scoping of subnets.',
        },
        {
          type: 'comparisonTable',
          headers: ['Dimension', 'AWS VPC', 'Azure Virtual Network (VNet)'],
          rows: [
            ['Virtual network scope', 'Regional (spans all AZs in the region)', 'Regional (spans all AZs in the region)'],
            ['Subnet scope', 'Single Availability Zone ONLY (e.g., us-east-1a)', 'Regional — spans all Availability Zones (1, 2, 3) in the region'],
            ['Multi-AZ 3-tier subnet count', 'Minimum 6 subnets (Web, App, DB × 2 AZs; 9 across 3 AZs)', '3 subnets total (Web, App, DB; VMs pick Zone 1/2/3 inside the same subnet)'],
            ['Minimum / maximum subnet prefix', '/28 (16 IPs) to /16 (65,536 IPs)', '/29 (8 IPs → 3 usable) to /2'],
          ],
        },
        {
          type: 'paragraph',
          text: 'Never assume a 1-to-1 subnet translation when porting architectures between AWS and Azure. An AWS Application Load Balancer refuses to deploy unless you give it at least two subnets in distinct AZs; an Azure Standard Load Balancer or Application Gateway deploys cleanly into a single regional subnet while distributing backends across Zones 1, 2, and 3.',
        },
      ],
    },
  ],
  visualization: azSubnetComparisonScene,
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-scenario-cloud-egress',
      title: 'Design Secure Outbound Internet Egress for Private Subnets',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-cloud-vnets-vpcs-subnets-and-routing-1',
      type: 'single-choice',
      prompt:
        'You allocate subnet 10.40.8.0/27 inside an AWS VPC (or Azure VNet) for a cluster of internal worker nodes. How many usable IPv4 addresses can actually be assigned to workloads, and what is the first assignable IP?',
      difficulty: 'beginner',
      learningObjective:
        'Plan non-overlapping CIDR address spaces and account for the 5 reserved IPv4 addresses per subnet in both Azure VNets and AWS VPCs',
      options: [
        {
          id: 'a',
          label: '30 usable addresses; first assignable IP is 10.40.8.1',
          correct: false,
          explanation:
            '30 usable IPs (32 - 2) applies to traditional on-premises networks; cloud providers reserve .1, .2, and .3 in addition to .0 and broadcast.',
        },
        {
          id: 'b',
          label: '27 usable addresses; first assignable IP is 10.40.8.4',
          correct: true,
          explanation:
            'Correct — a /27 contains 2^5 = 32 addresses, minus 5 cloud-reserved addresses (.0, .1, .2, .3, and .31 broadcast), leaving 27 usable IPs starting at 10.40.8.4.',
        },
        {
          id: 'c',
          label: '29 usable addresses; first assignable IP is 10.40.8.2',
          correct: false,
          explanation:
            'Both AWS and Azure reserve offsets +2 and +3 for platform DNS/future use, so .2 and .3 cannot be assigned to workloads.',
        },
      ],
    },
    {
      id: 'net-kc-cloud-vnets-vpcs-subnets-and-routing-2',
      type: 'scenario',
      prompt:
        'An infrastructure team is porting a 2-AZ high-availability web + app + database design from AWS VPC to Azure VNet. In AWS they created 6 subnets (2 per tier). How does subnet Availability Zone scoping differ in Azure?',
      difficulty: 'intermediate',
      learningObjective:
        'Contrast regional multi-AZ subnets in Azure VNets with single-Availability-Zone subnets in AWS VPCs and explain how that changes high-availability design',
      options: [
        {
          id: 'a',
          label: 'Azure subnets are regional and span Availability Zones automatically, so 3 tier subnets (web, app, db) can host VMs pinned across Zones 1, 2, and 3 without per-AZ subnet splits',
          correct: true,
          explanation:
            'Correct — Azure subnets are regional constructs; zone redundancy is chosen on the VM, VMSS, Load Balancer, or NAT Gateway resource rather than by creating separate per-AZ subnets.',
        },
        {
          id: 'b',
          label: 'Azure VNets are scoped to a single Availability Zone, so the team must create two separate VNets and peer them',
          correct: false,
          explanation:
            'Both Azure VNets and AWS VPCs are regional constructs that span all Availability Zones in their region.',
        },
        {
          id: 'c',
          label: 'Azure requires 1 subnet per VM regardless of Availability Zone',
          correct: false,
          explanation:
            'Multiple VMs across different Availability Zones share the same regional subnet in Azure.',
        },
      ],
    },
  ],
};

const routeTablesIgwAndNatLesson: LessonBody = {
  learningObjectives: [
    'Trace longest-prefix-match route evaluation across local virtual network routes, custom routes, Internet Gateways, and NAT Gateways',
    'Contrast AWS’s explicit Internet Gateway attachment model with Azure’s system routes and User-Defined Routes (UDRs)',
    'Distinguish public vs. private subnets, public vs. private IPs, and troubleshoot common NAT/egress blackholes',
  ],
  sections: [
    {
      heading: 'Route Tables and Longest-Prefix Match in the Cloud',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every cloud subnet is associated with exactly one route table that controls where packets leaving resources in that subnet go next. Just like physical IP routers, cloud route tables select the matching route with the longest prefix length (for example, `10.0.2.0/24` beats `10.0.0.0/16`, which beats `0.0.0.0/0`).',
        },
        {
          type: 'paragraph',
          text: 'What makes a subnet “public” or “private” is NOT a checkbox label — it is purely its route table and IP assignment:',
        },
        {
          type: 'list',
          items: [
            'Public subnet: Its route table sends `0.0.0.0/0` directly to an internet edge (`igw-xxx` in AWS; `Internet` system route in Azure), AND resources intended to accept inbound internet traffic possess a Public IP (or sit behind a public load balancer).',
            'Private subnet: Resources have ONLY RFC 1918 private IPs, and no direct inbound internet path exists. If outbound internet access is needed (for OS patches, container image pulls, or third-party webhooks), `0.0.0.0/0` points to a NAT Gateway.',
            'Isolated private subnet: No `0.0.0.0/0` internet/NAT route exists at all (typical for database tiers); only internal virtual network or Private Endpoint prefixes are routable.',
          ],
        },
      ],
    },
    {
      heading: 'AWS VPC vs. Azure VNet: Internet Gateways, System Routes, and NAT Gateways',
      blocks: [
        {
          type: 'paragraph',
          text: 'AWS and Azure build from opposite defaults for internet routing, and misunderstanding that difference causes either silent egress failures in AWS or accidental exposure in Azure:',
        },
        {
          type: 'comparisonTable',
          headers: ['Mechanism', 'AWS VPC', 'Azure Virtual Network (VNet)'],
          rows: [
            ['Default routes in a new subnet', 'ONLY `10.x.0.0/16 → local`. Zero internet connectivity until you explicitly add routes and gateways.', 'System routes automatically include `VirtualNetwork`, `0.0.0.0/0 → Internet`, and RFC 1918 `→ None` unless overridden by UDRs or private subnet flag.'],
            ['Internet Gateway resource', 'Explicit `aws_internet_gateway` attached to the VPC (1:1). Without it, even a VM with a Public IP is completely unreachable.', 'No attachable Internet Gateway resource exists — internet routing is built into Azure’s SDN fabric and governed by Public IPs, NAT GW, NSGs, and UDRs.'],
            ['NAT Gateway placement', 'Deployed INSIDE a public subnet (which itself needs `0.0.0.0/0 → igw`). Zonal resource: deploy 1 NAT GW per AZ for true Multi-AZ fault isolation.', 'Standalone resource associated directly with private subnets (no separate public subnet or IGW required). Supports zone-pinned or regional deployment.'],
            ['Default outbound without NAT GW', 'Fails immediately (`blackhole` / no route).', 'Historically used implicit default outbound IPs; modern Azure private subnets (`defaultOutboundAccess = false`) disable implicit egress and require explicit NAT Gateway or Load Balancer rules.'],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: When your microservice running in a private subnet times out calling Stripe or GitHub APIs (`connect ETIMEDOUT`), check the subnet’s `0.0.0.0/0` route before debugging application TLS code — in AWS, a missing NAT Gateway route drops outbound TCP SYNs silently.',
        },
      ],
    },
    {
      heading: 'Failure Modes, Troubleshooting, and Common Misconceptions',
      blocks: [
        {
          type: 'list',
          items: [
            'AWS NAT Gateway placed in a private subnet: A classic outage! If you create an AWS NAT Gateway inside `subnet-private` (whose `0.0.0.0/0` points to that same NAT Gateway), outbound packets loop/drop immediately. An AWS NAT Gateway must live in a public subnet whose route table points `0.0.0.0/0` to an Internet Gateway.',
            'Single-AZ AWS NAT Gateway cross-AZ blast radius: Sharing one NAT Gateway in `us-east-1a` across private subnets in `1a`, `1b`, and `1c` saves hourly cost, but if `us-east-1a` goes down, workloads in `1b` and `1c` simultaneously lose all outbound internet access (and incur cross-AZ data transfer charges).',
            'SNAT port exhaustion under connection bursts: A single public IP on a NAT Gateway provides ~55,000–64,512 concurrent SNAT ports per destination tuple. Opening a new TCP connection per HTTP request without connection pooling (`Keep-Alive`) exhausts SNAT ports and triggers intermittent `SYN` drops.',
            'Misconception — “Giving a VM a Public IP puts it on the internet automatically”: In AWS, a Public IP without an attached Internet Gateway and `0.0.0.0/0 → igw` route does nothing; in both clouds, a stateful Security Group / NSG still blocks inbound ports unless explicitly allowed.',
            'Misconception — “Attaching a NAT Gateway makes a private subnet public”: False. NAT Gateway performs stateful outbound-only Source NAT (SNAT); unsolicited inbound packets from the internet have no translation state and are unconditionally dropped.',
          ],
        },
        {
          type: 'code',
          language: 'text',
          code: `# Fast diagnostic checklist when private-subnet outbound HTTPS fails:
1. Subnet Route Table: Does 0.0.0.0/0 exist and point to an active NAT Gateway?
2. Upstream Edge (AWS only): Is the NAT Gateway in a PUBLIC subnet with 0.0.0.0/0 -> igw-xxx?
3. Egress Filtering: Does Security Group / NSG allow outbound TCP 443?
4. Stateless NACL (AWS): Do BOTH public & private subnet NACLs allow ephemeral return ports (1024-65535)?
5. SNAT Metrics: Check ErrorPortAllocation (AWS) or SNATConnectionCount (Azure) for port exhaustion.`,
          caption: 'Five-step cloud routing & NAT troubleshooting sequence.',
        },
      ],
    },
  ],
  visualization: cloudEgressAndNatScene,
  knowledgeCheck: [
    {
      id: 'net-kc-cloud-vnets-vpcs-subnets-and-routing-3',
      type: 'scenario',
      prompt:
        'An engineer deploys an AWS NAT Gateway inside `subnet-private-1a` (`10.0.2.0/24`) and updates `rtb-private-1a` with `0.0.0.0/0 → nat-0abc123`. Every `curl https://deb.debian.org` from EC2 instances in `subnet-private-1a` times out. Security Groups allow all outbound traffic. Why?',
      difficulty: 'intermediate',
      learningObjective:
        'Contrast AWS’s explicit Internet Gateway attachment model with Azure’s system routes and User-Defined Routes (UDRs)',
      options: [
        {
          id: 'a',
          label: 'An AWS NAT Gateway must reside in a public subnet whose route table sends `0.0.0.0/0` to an attached Internet Gateway; placing it in the private subnet gives the NAT Gateway no upstream path to the internet',
          correct: true,
          explanation:
            'Correct — in AWS, NAT Gateway translates private source IPs to its Elastic IP and then relies on its own subnet’s route table (`0.0.0.0/0 → igw`) to reach the internet.',
        },
        {
          id: 'b',
          label: 'EC2 instances in private subnets still need individual Elastic IPs to use a NAT Gateway',
          correct: false,
          explanation:
            'Private instances use only private IPs; the NAT Gateway supplies the shared Elastic IP for outbound SNAT.',
        },
        {
          id: 'c',
          label: 'NAT Gateways only forward HTTP port 80 and drop HTTPS port 443',
          correct: false,
          explanation:
            'NAT Gateways operate at Layer 3/Layer 4 (TCP, UDP, ICMP) and forward encrypted TCP 443 transparently.',
        },
      ],
    },
    {
      id: 'net-kc-cloud-vnets-vpcs-subnets-and-routing-4',
      type: 'single-choice',
      prompt:
        'A security auditor asks whether attaching a NAT Gateway to `snet-private-app` allows attackers on the internet to initiate SSH (`TCP 22`) connections to `10.20.2.15`. What is the accurate architectural answer?',
      difficulty: 'beginner',
      learningObjective:
        'Distinguish public vs. private subnets, public vs. private IPs, and troubleshoot common NAT/egress blackholes',
      options: [
        {
          id: 'a',
          label: 'Yes, unless a port-22 deny rule is added to the NAT Gateway itself',
          correct: false,
          explanation:
            'NAT Gateways do not expose inbound port-forwarding rules; they only translate private-initiated outbound connections.',
        },
        {
          id: 'b',
          label: 'No — NAT Gateway performs stateful outbound-only SNAT; unsolicited inbound packets have no session entry in the NAT table and are dropped at the gateway',
          correct: true,
          explanation:
            'Correct — return traffic is forwarded only when it matches an active 5-tuple entry opened from inside the private subnet.',
        },
        {
          id: 'c',
          label: 'Yes, if the attacker guesses the ephemeral port number within 60 seconds',
          correct: false,
          explanation:
            'Stateful SNAT matches the full 5-tuple (including the remote server IP and port the private VM contacted), so arbitrary third-party source IPs are rejected.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-cloud-vnets-vpcs-subnets-and-routing': vnetsVpcsAndAzScopeLesson,
    'net-cloud-route-tables-igw-and-nat-gateway': routeTablesIgwAndNatLesson,
  },
  labs: {},
  simulations: {},
};
