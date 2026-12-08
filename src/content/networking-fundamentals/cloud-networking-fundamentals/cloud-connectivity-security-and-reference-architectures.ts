import type { ConceptContentModule, LabBody, LessonBody, ValidationRule } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import {
  cloudNetworkTopologySimulation,
  hasScopedDatabaseSecurity,
  hasValidPrivateOutboundTopology,
  hasVerifiedExpectedFlowOutcome,
} from './cloud-network-topology-simulation';
import { renderCloudNetworkTopologyState } from './cloud-network-topology-view';

const peeringAndPrivateEndpointScene: SceneDefinition = {
  id: 'net-scene-peering-nontransitive-and-privatelink',
  type: 'topology',
  title: 'Non-Transitive VNet/VPC Peering and Private Endpoint / PrivateLink PaaS Access',
  description:
    'Spoke A peers with Hub and Hub peers with Spoke B, showing that direct Spoke A to Spoke B peering traffic is blocked by non-transitivity unless routed via a Transit Gateway or hub firewall, while Spoke A reaches Managed PaaS privately via a Private Endpoint NIC.',
  nodes: [
    {
      id: 'spokeA',
      type: 'server',
      label: 'Spoke A App (10.10.2.15)',
      position: { x: 40, y: 120 },
      data: {
        Network: 'Spoke A (10.10.0.0/16)',
        DNS: 'Private DNS resolves PaaS → 10.10.4.8',
      },
      status: 'active',
    },
    {
      id: 'privateEp',
      type: 'gateway',
      label: 'Private Endpoint / PrivateLink (10.10.4.8)',
      position: { x: 310, y: 35 },
      data: {
        Mechanism: 'Private NIC inside Spoke A',
        'Public Internet': 'Bypassed completely',
      },
      status: 'active',
    },
    {
      id: 'managedPaas',
      type: 'storage',
      label: 'Managed PaaS (Blob / S3 / Key Vault)',
      position: { x: 610, y: 35 },
      data: {
        'Public Access': 'Disabled on resource firewall',
        Path: 'Cloud backbone private link',
      },
      status: 'active',
    },
    {
      id: 'hubNet',
      type: 'network',
      label: 'Hub VNet / VPC (10.0.0.0/16)',
      position: { x: 310, y: 205 },
      data: {
        Peerings: 'Peered with Spoke A & Spoke B',
        VPN: 'IPsec BGP VPN Gateway to On-Prem',
      },
      status: 'active',
    },
    {
      id: 'spokeB',
      type: 'server',
      label: 'Spoke B Service (10.20.2.30)',
      position: { x: 610, y: 205 },
      data: {
        Network: 'Spoke B (10.20.0.0/16)',
        Transitivity: 'Not reachable via plain peering alone!',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'e-spokea-pep',
      source: 'spokeA',
      target: 'privateEp',
      label: 'TLS to 10.10.4.8',
      edgeType: 'data',
      flow: 'allow',
    },
    {
      id: 'e-pep-paas',
      source: 'privateEp',
      target: 'managedPaas',
      label: 'PrivateLink backbone',
      edgeType: 'data',
      flow: 'allow',
    },
    {
      id: 'e-spokea-hub',
      source: 'spokeA',
      target: 'hubNet',
      label: 'Peering A ↔ Hub',
      edgeType: 'network',
      flow: 'allow',
    },
    {
      id: 'e-hub-spokeb',
      source: 'hubNet',
      target: 'spokeB',
      label: 'Peering Hub ↔ B',
      edgeType: 'network',
      flow: 'allow',
    },
    {
      id: 'e-spokea-spokeb-blocked',
      source: 'spokeA',
      target: 'spokeB',
      label: 'Transitive A → B (Dropped without TGW/NVA)',
      edgeType: 'network',
      flow: 'blocked',
    },
  ],
  boundaries: [
    {
      id: 'b-spoke-a',
      label: 'Spoke A (10.10.0.0/16)',
      kind: 'network',
      nodeIds: ['spokeA', 'privateEp'],
    },
  ],
  states: [
    {
      id: 'private-paas-flow',
      label: '1. Private Endpoint / PrivateLink to Managed PaaS',
      description:
        'Spoke A resolves storage/vault DNS to private IP 10.10.4.8 via Private DNS and reaches the managed PaaS service over the provider backbone with public network access disabled.',
      edgeOverrides: {
        'e-spokea-pep': { animated: true },
        'e-pep-paas': { animated: true },
        'e-spokea-hub': { animated: false },
        'e-hub-spokeb': { animated: false },
      },
    },
    {
      id: 'peering-nontransitivity',
      label: '2. Non-Transitive Peering Boundary',
      description:
        'Spoke A can talk to Hub and Hub can talk to Spoke B, but plain peering is strictly non-transitive: Spoke A → Spoke B packets are dropped unless explicit direct peering, AWS Transit Gateway, or a Hub NVA/Firewall with UDRs is configured.',
      edgeOverrides: {
        'e-spokea-pep': { animated: false },
        'e-pep-paas': { animated: false },
        'e-spokea-hub': { animated: true },
        'e-hub-spokeb': { animated: true },
        'e-spokea-spokeb-blocked': { flow: 'blocked' },
      },
    },
  ],
};

const fiveReferenceArchitecturesScene: SceneDefinition = {
  id: 'net-scene-five-cloud-reference-architectures',
  type: 'topology',
  title: 'Unified View of the Five Core Cloud Network Reference Architectures',
  description:
    'Production virtual network combining (1) Public Web LB tier, (2) Private Backend tier, (3) Isolated Private Database tier, (4) Outbound-only NAT Gateway egress, and (5) Private Endpoint connectivity to managed PaaS.',
  nodes: [
    {
      id: 'extUser',
      type: 'client',
      label: 'Internet Clients & External APIs',
      position: { x: 30, y: 145 },
      data: {
        Inbound: 'HTTPS :443 to Public LB VIP',
        OutboundTarget: 'External webhooks & OS repos',
      },
      status: 'active',
    },
    {
      id: 'pubWebLb',
      type: 'loadbalancer',
      label: '1. Public L7 Load Balancer',
      position: { x: 265, y: 40 },
      data: {
        Subnet: 'Public Subnet 10.20.1.0/24',
        Role: 'TLS termination & WAF',
      },
      status: 'active',
    },
    {
      id: 'natGwNode',
      type: 'gateway',
      label: '4. NAT Gateway (Outbound SNAT)',
      position: { x: 265, y: 250 },
      data: {
        Subnet: 'Public/Edge SNAT 203.0.113.45',
        Direction: 'Private → Internet ONLY',
      },
      status: 'active',
    },
    {
      id: 'privAppTier',
      type: 'server',
      label: '2. Private Backend Fleet',
      position: { x: 535, y: 145 },
      data: {
        Subnet: 'Private Subnet 10.20.2.0/24',
        'Public IP': 'None',
        Ingress: 'TCP 8080 from Public LB SG/NSG only',
      },
      status: 'active',
    },
    {
      id: 'privDbTier',
      type: 'database',
      label: '3. Isolated Private Database',
      position: { x: 810, y: 55 },
      data: {
        Subnet: 'Isolated DB Subnet 10.20.3.0/24',
        '0.0.0.0/0 Route': 'None (air-gapped from internet)',
        Ingress: 'TCP 5432 from App SG/ASG only',
      },
      status: 'active',
    },
    {
      id: 'privPaasEp',
      type: 'storage',
      label: '5. Private Endpoint → PaaS',
      position: { x: 810, y: 235 },
      data: {
        Subnet: 'Endpoint Subnet 10.20.4.0/26',
        Target: 'Managed Storage / Secrets / Bus',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'e-ref-1-https',
      source: 'extUser',
      target: 'pubWebLb',
      label: '(1) HTTPS :443',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-ref-2-app',
      source: 'pubWebLb',
      target: 'privAppTier',
      label: '(2) :8080 internal',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-ref-3-db',
      source: 'privAppTier',
      target: 'privDbTier',
      label: '(3) :5432 scoped SG/NSG',
      edgeType: 'data',
      flow: 'allow',
    },
    {
      id: 'e-ref-4-nat-hop1',
      source: 'privAppTier',
      target: 'natGwNode',
      label: '(4) 0.0.0.0/0 egress',
      edgeType: 'network',
      flow: 'allow',
    },
    {
      id: 'e-ref-4-nat-hop2',
      source: 'natGwNode',
      target: 'extUser',
      label: 'SNAT HTTPS out',
      edgeType: 'network',
      flow: 'allow',
    },
    {
      id: 'e-ref-5-paas',
      source: 'privAppTier',
      target: 'privPaasEp',
      label: '(5) PrivateLink :443',
      edgeType: 'data',
      flow: 'allow',
    },
    {
      id: 'e-ref-deny-web-db',
      source: 'pubWebLb',
      target: 'privDbTier',
      label: 'Web → DB Direct (Denied by SG/NSG)',
      edgeType: 'network',
      flow: 'deny',
    },
  ],
  boundaries: [
    {
      id: 'b-ref-pub',
      label: 'Public Edge Tier',
      kind: 'zone',
      nodeIds: ['pubWebLb', 'natGwNode'],
    },
    {
      id: 'b-ref-priv',
      label: 'Private Compute & Data Tiers',
      kind: 'trust',
      nodeIds: ['privAppTier', 'privDbTier', 'privPaasEp'],
    },
  ],
  states: [
    {
      id: 'request-and-data-path',
      label: '1. Patterns 1–3: Public Web → Private Backend → Isolated DB',
      description:
        'External HTTPS enters exclusively via the Public L7 Load Balancer (1), forwards to the Private Backend Fleet (2), and queries the Isolated Database (3) while direct Web → DB lateral hops are denied.',
      edgeOverrides: {
        'e-ref-1-https': { animated: true },
        'e-ref-2-app': { animated: true },
        'e-ref-3-db': { animated: true },
        'e-ref-4-nat-hop1': { animated: false },
        'e-ref-4-nat-hop2': { animated: false },
        'e-ref-5-paas': { animated: false },
        'e-ref-deny-web-db': { flow: 'deny' },
      },
    },
    {
      id: 'private-egress-and-paas',
      label: '2. Patterns 4–5: Outbound NAT Egress & Private PaaS Link',
      description:
        'Private Backend instances call external webhooks via NAT Gateway (4) and read secrets/blobs over Private Endpoints / PrivateLink (5) without ever traversing the public internet.',
      edgeOverrides: {
        'e-ref-1-https': { animated: false },
        'e-ref-2-app': { animated: false },
        'e-ref-3-db': { animated: false },
        'e-ref-4-nat-hop1': { animated: true },
        'e-ref-4-nat-hop2': { animated: true },
        'e-ref-5-paas': { animated: true },
        'e-ref-deny-web-db': { flow: 'deny' },
      },
    },
  ],
};

const connectivityAndSecurityComparisonLesson: LessonBody = {
  learningObjectives: [
    'Compare stateful Azure NSGs and AWS Security Groups with stateless AWS NACLs across attachment scope, rule ordering, and return-traffic handling',
    'Explain VNet/VPC peering non-transitivity, VPN Gateways, cloud load balancers, and Private Endpoints / AWS PrivateLink',
    'Avoid split-brain Private DNS and stateless ephemeral-port lockouts in multi-network cloud environments',
  ],
  analogy:
    'Security Groups and NSGs are smart badge-readers on every room door that remember who walked out so they can walk back in; AWS NACLs are stateless perimeter guards at the hallway entrance who check your ID both coming and going with zero memory of five milliseconds ago.',
  sections: [
    {
      heading: 'Cloud Network Filtering: Azure NSGs vs. AWS Security Groups & NACLs',
      blocks: [
        {
          type: 'paragraph',
          text: 'Routing decides whether a path exists; network security controls decide whether a packet is permitted to traverse that path. AWS splits virtual network filtering across two distinct primitives (stateful Security Groups + stateless Network ACLs), whereas Azure unifies numbered Allow/Deny rules inside stateful Network Security Groups (NSGs):',
        },
        {
          type: 'comparisonTable',
          headers: ['Capability', 'AWS Security Group (SG)', 'AWS Network ACL (NACL)', 'Azure NSG'],
          rows: [
            ['Statefulness', 'Stateful (return traffic automatically allowed)', 'Stateless (inbound & outbound evaluated independently)', 'Stateful (return traffic automatically allowed)'],
            ['Attachment boundary', 'Instance / ENI (vNIC) level only', 'Subnet level only', 'Subnet level, NIC level, or both (both must allow if dual-attached)'],
            ['Rule types', 'Allow rules ONLY (implicit deny for everything else)', 'Allow AND Deny rules', 'Allow AND Deny rules'],
            ['Evaluation order', 'All rules aggregated together (cannot block a single bad IP)', 'Numbered rules in ascending order; first match wins', 'Priority numbers (100–4096); lowest number wins before default rules (65000+)'],
            ['Workload grouping', 'Reference another SG ID (`sg-app`) as source/destination', 'CIDR blocks only', 'CIDR blocks, Service Tags, or Application Security Groups (ASGs)'],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer Perspective: Because AWS Security Groups are allow-only, you cannot add a “deny 198.51.100.77” blocklist rule to a Security Group — you must place IP blocklists in a subnet NACL or AWS WAF. Conversely, if you customize an AWS NACL, remember to allow ephemeral return ports (`1024–65535`) in both directions or every TCP handshake will hang!',
        },
      ],
    },
    {
      heading: 'Private Endpoints / AWS PrivateLink, Peering, VPN, and Load Balancers',
      blocks: [
        {
          type: 'paragraph',
          text: 'Real production workloads rarely live inside a single isolated VNet/VPC with zero external dependencies. Four building blocks connect virtual networks to PaaS services, peer networks, on-premises data centers, and end users:',
        },
        {
          type: 'list',
          items: [
            'Azure Private Endpoint & AWS PrivateLink (Interface VPC Endpoints): Provision a virtual NIC with a private IP from your own subnet (e.g., `10.10.4.8`) mapped over the cloud backbone directly to supported PaaS services or private endpoints (Azure Storage, Key Vault, Azure SQL, Amazon S3, Secrets Manager, the RDS control-plane API, or custom VPC Endpoint Services — note that Amazon RDS database instances themselves deploy ENIs directly inside your VPC subnets). Paired with a Private DNS Zone (`privatelink.*`), applications continue using the standard service hostname while public internet access on the PaaS resource is completely disabled.',
            'VNet Peering & VPC Peering (Strictly Non-Transitive!): Connects two virtual networks over the cloud provider’s private backbone at line rate without NAT or public gateways. Crucially, peering is NEVER transitive: if `Spoke A ↔ Hub` and `Hub ↔ Spoke B` are peered, `Spoke A` CANNOT reach `Spoke B` unless you peer `A ↔ B` directly or insert a transit router (AWS Transit Gateway, Azure Virtual WAN, or a Hub Firewall/NVA with User-Defined Routes).',
            'VPN Gateway (Site-to-Site IPsec + BGP): Establishes encrypted IPsec/IKEv2 tunnels over the public internet between a cloud hub gatewaysubnet (`GatewaySubnet` in Azure, Virtual Private Gateway / Transit Gateway VPN attachment in AWS) and an on-premises firewall/router. Production deployments run dual active-active tunnels with BGP dynamic route exchange; mission-critical workloads upgrade to dedicated private fiber (Azure ExpressRoute / AWS Direct Connect) with VPN kept as encrypted failover.',
            'Cloud Load Balancers across AZ Boundaries: Layer 7 load balancers (AWS ALB, Azure Application Gateway) terminate TLS, inspect HTTP host/path headers, and attach WAF policies; Layer 4 load balancers (AWS NLB, Azure Standard Load Balancer) forward ultra-low-latency TCP/UDP flows. Always deploy zone-redundant / Multi-AZ frontends so an entire Availability Zone failure drains unhealthy targets automatically without DNS TTL delays.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: The #1 Private Endpoint bug in both Azure and AWS is Private DNS misconfiguration. If you create a Private Endpoint for `vault.azure.net` or Secrets Manager and disable public access, but forget to link the Private DNS Zone to your app’s VNet/VPC, your app still resolves the public IP via public DNS and fails with `403 Forbidden: Public network access is disabled`.',
        },
      ],
    },
  ],
  visualization: peeringAndPrivateEndpointScene,
  knowledgeCheck: [
    {
      id: 'net-kc-cloud-connectivity-security-and-reference-architectures-1',
      type: 'single-choice',
      prompt:
        'VNet `Spoke-Payments` (`10.10.0.0/16`) is peered with `Hub` (`10.0.0.0/16`), and `Hub` is peered with `Spoke-Ledger` (`10.20.0.0/16`). No Transit Gateway, NVA firewall, or direct `Spoke-Payments ↔ Spoke-Ledger` peering exists. What happens when `10.10.2.10` sends a packet to `10.20.2.30`?',
      difficulty: 'beginner',
      learningObjective:
        'Explain why VNet/VPC peering is strictly non-transitive and when Private Endpoints / AWS PrivateLink replace public PaaS traffic paths',
      options: [
        {
          id: 'a',
          label: 'The Hub VNet forwards packets transitively between spoke VNets by propagating learned BGP prefixes across peering links',
          correct: false,
          explanation:
            'Native VNet/VPC peering is strictly non-transitive; `Hub` will not forward spoke-to-spoke packets without a transit router/NVA and UDRs.',
        },
        {
          id: 'b',
          label: 'Packets drop because peering is non-transitive without direct peering or a Transit Gateway / Virtual WAN / NVA',
          correct: true,
          explanation:
            'Correct — peering only exchanges routes between the two directly peered networks, leaving `Spoke-Payments` with no path to `10.20.0.0/16`.',
        },
        {
          id: 'c',
          label: 'Packets hairpin over the public internet via Hub NAT Gateways and re-enter Spoke-Ledger’s public load balancer endpoint',
          correct: false,
          explanation:
            '10.20.2.30 is an RFC 1918 private address; even if sent to a NAT Gateway, private space is unroutable on the public internet.',
        },
      ],
    },
    {
      id: 'net-kc-cloud-connectivity-security-and-reference-architectures-2',
      type: 'scenario',
      prompt:
        'An AWS engineer tightens a subnet NACL to allow inbound TCP 443 from `0.0.0.0/0` and outbound TCP 443 to `0.0.0.0/0`, removing the default allow-all rules. Security Groups are properly configured. External clients’ HTTPS connections to the subnet’s load balancer immediately hang. Why?',
      difficulty: 'intermediate',
      learningObjective:
        'Compare stateful Azure NSGs and AWS Security Groups with stateless AWS NACLs and layer them without redundant lockouts',
      options: [
        {
          id: 'a',
          label: 'AWS NACLs inspect stateless network headers only and cannot match destination TCP port `443` on Application Load Balancers',
          correct: false,
          explanation:
            'NACLs filter Layer 3/4 protocols and port ranges, including TCP 443.',
        },
        {
          id: 'b',
          label: 'Combining a stateless NACL with a stateful Security Group clears established ENI conntrack state timers on return flows',
          correct: false,
          explanation:
            'Security Groups remain stateful; the packet was dropped independently at the stateless subnet NACL boundary.',
        },
        {
          id: 'c',
          label: 'Stateless NACLs drop outbound `SYN-ACK` replies targeting client ephemeral ports `1024–65535` unless allowed',
          correct: true,
          explanation:
            'Correct — stateless NACLs do not track sessions; when a client connects from `54321 → 443`, the outbound reply targets destination port `54321` and must be explicitly permitted.',
        },
      ],
    },
  ],
};

const fiveCloudArchitecturesLesson: LessonBody = {
  learningObjectives: [
    'Compose the five foundational cloud network reference architectures into a cohesive production blueprint',
    'Specify exact route-table next hops, IP exposure, and SG/NSG scoping rules for each of the five patterns',
    'Audit common anti-patterns (public databases, flat /16 security rules, NAT hairpins to cloud storage, single-AZ bottlenecks)',
  ],
  sections: [
    {
      heading: 'Mastering the Five Production Cloud Network Reference Architectures',
      blocks: [
        {
          type: 'paragraph',
          text: 'Almost every well-architected AWS or Azure system is assembled from five repeatable network patterns. Memorizing vendor menus is brittle; understanding the exact routing, addressing, and filtering invariants of each pattern lets you design or review any cloud environment with confidence.',
        },
        {
          type: 'comparisonTable',
          headers: ['Reference Pattern', 'Subnet & IP Posture', '0.0.0.0/0 Route', 'Security Rule Invariant'],
          rows: [
            ['1. Public Web Application', 'Public subnet; Public VIP ONLY on L7 Load Balancer (ALB / App Gateway)', '`igw` (AWS) / `Internet` (Azure)', 'Allow inbound TCP 443 (and 80→443 redirect) from internet to LB; attach WAF'],
            ['2. Private Backend Services', 'Private subnet; RFC 1918 private IPs ONLY', 'NAT Gateway (if egress needed) or `None`', 'Allow application port (e.g., 8080/8443) ONLY from Public LB SG/ASG'],
            ['3. Database in Private Subnet', 'Isolated private subnet across ≥ 2 AZs; private IPs ONLY', '`None` / local-only (zero internet egress or ingress)', 'Allow DB port (5432/3306/1433) EXCLUSIVELY from Private Backend SG/ASG'],
            ['4. Outbound Internet from Private Resources', 'Private subnet routed through zonal/redundant NAT Gateway', 'NAT Gateway (`nat-gw` / Azure NAT GW)', 'Outbound TCP 443 allowed; unsolicited inbound dropped by stateful SNAT'],
            ['5. Private Connectivity to Managed PaaS', 'Dedicated endpoint subnet (`/26`–`/27`) hosting Private Endpoints / PrivateLink ENIs', 'Local VNet/VPC route (`10.x.0.0/16`) + Private DNS Zone', 'Allow TCP 443 to endpoint NIC from Backend SG/ASG; disable public access on PaaS'],
          ],
        },
      ],
    },
    {
      heading: 'Deep Dive into Each Architecture Pattern & Failure Modes',
      blocks: [
        {
          type: 'list',
          ordered: true,
          items: [
            'Pattern 1 — Public Web Application: Terminate TLS at a Multi-AZ Layer 7 Load Balancer (preceded by CloudFront / Azure Front Door CDN + WAF for global caching and DDoS absorption). Even if web servers themselves are stateless, keep compute instances in private subnets and place ONLY the load balancer in the public subnet — shrinking the internet-reachable surface to a single hardened managed proxy.',
            'Pattern 2 — Private Backend Services: Microservices, API workers, and gRPC backends run in private subnets with zero public IPs. East-west service calls stay inside the `10.x.0.0/16` local fabric via internal load balancers or service discovery. Never scope backend firewall rules to the entire `/16` VNet/VPC CIDR when you can reference the exact upstream Security Group or Application Security Group.',
            'Pattern 3 — Database in an Isolated Private Subnet: Databases hold your crown-jewel state. Place primary and standby replicas across Availability Zones inside dedicated isolated DB subnets that have NO `0.0.0.0/0` route to an IGW or NAT Gateway. Even if an attacker achieves SQL command execution, lack of an outbound route blocks reverse shells and direct data exfiltration to external IPs.',
            'Pattern 4 — Outbound Internet Access via NAT Gateway: When private app nodes pull container images, fetch OS security patches, or invoke external payment APIs, route `0.0.0.0/0` to a NAT Gateway. Reuse HTTP connection pools so bursts do not exhaust SNAT ports, and deploy per-AZ NAT Gateways in AWS (or zone-redundant Azure NAT Gateway) so a single AZ outage cannot sever egress.',
            'Pattern 5 — Private Connectivity to Managed PaaS Services: Sending gigabytes of S3/Blob backups or Key Vault/Secrets Manager calls out through a NAT Gateway pays unnecessary per-GB NAT processing fees and traverses public service endpoints. Adding AWS Gateway/Interface VPC Endpoints or Azure Private Endpoints keeps traffic 100% private, cuts NAT Gateway bills, and lets you lock down the PaaS resource policy against external credential replay.',
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'DevOps Engineer Perspective: Before approving any production Terraform/Bicep PR, run a 30-second “5-Pattern Sanity Check”: (1) Zero VMs/Databases with public IPs? (2) Every DB security rule references `sg-app`/`asg-app` rather than `0.0.0.0/0` or the whole `/16`? (3) Heavy S3/Blob/ACR/ECR traffic uses PrivateLink/Gateway Endpoints instead of burning NAT Gateway dollars?',
        },
      ],
    },
  ],
  visualization: fiveReferenceArchitecturesScene,
  knowledgeCheck: [
    {
      id: 'net-kc-cloud-connectivity-security-and-reference-architectures-3',
      type: 'scenario',
      prompt:
        'A startup’s cloud bill shows $1,400/month in NAT Gateway data-processing charges because private worker nodes in `10.20.2.0/24` upload terabytes of ML artifacts to Amazon S3 / Azure Blob Storage over HTTPS every night. Which architectural change cuts NAT Gateway cost AND improves security?',
      difficulty: 'intermediate',
      learningObjective:
        'Design and audit five canonical cloud network architectures: public web tier, private backend, isolated database, NAT egress, and private PaaS connectivity',
      options: [
        {
          id: 'a',
          label: 'Add an S3 VPC Gateway / Azure Storage Private Endpoint so storage traffic stays on the backbone without NAT',
          correct: true,
          explanation:
            'Correct — Pattern 5 (Private PaaS Connectivity with Private DNS) eliminates per-GB NAT Gateway hairpin charges for cloud storage while letting you disable public storage access.',
        },
        {
          id: 'b',
          label: 'Assign public IPs to each worker node inside a public subnet so storage traffic skips NAT Gateways over public routes',
          correct: false,
          explanation:
            'Moving private compute workers into a public subnet with public IPs dramatically increases attack surface while keeping storage traffic on public endpoints.',
        },
        {
          id: 'c',
          label: 'Downgrade S3/Blob uploads from HTTPS (`443`) to plaintext HTTP (`80`) to cut TLS framing overhead across the gateway',
          correct: false,
          explanation:
            'TLS overhead is tiny (~1–2%), and unencrypted storage transfers violate basic security baselines without bypassing the NAT Gateway.',
        },
      ],
    },
    {
      id: 'net-kc-cloud-connectivity-security-and-reference-architectures-4',
      type: 'single-choice',
      prompt:
        'In a 3-tier cloud architecture, why should the database subnet’s security group / NSG allow TCP `5432` ONLY from the Private Backend tier (`sg-app` / `asg-app`) rather than from the entire virtual network CIDR (`10.20.0.0/16`)?',
      difficulty: 'beginner',
      learningObjective:
        'Specify exact route-table next hops, IP exposure, and SG/NSG scoping rules for each of the five patterns',
      options: [
        {
          id: 'a',
          label: 'VPC Security Groups and Azure NSGs silently reject CIDR source rules wider than `/24` when protecting managed databases',
          correct: false,
          explanation:
            'Both AWS and Azure accept `/16` or even `0.0.0.0/0` in security rules — which is why engineers must intentionally scope them!',
        },
        {
          id: 'b',
          label: 'Allowing `10.20.0.0/16` would let a compromised public web host or SSRF probe reach the database directly',
          correct: true,
          explanation:
            'Correct — least-privilege tier segmentation ensures every tier only accepts traffic from its immediate upstream tier (`sg-app` / `asg-app`), blocking direct DB access from the web tier (`10.20.1.0/24`) and application authentication bypasses.',
        },
        {
          id: 'c',
          label: 'Referencing `sg-app` enables automatic database mutual-TLS offload on ENIs without configuring Postgres SSL certificates',
          correct: false,
          explanation:
            'Security Groups filter Layer 3/4 access; application-layer TLS in transit must still be enabled on the database connection.',
        },
      ],
    },
  ],
};

const cloudTopologyValidationRules: ValidationRule[] = [
  {
    id: 'val-private-egress-configured',
    label:
      'Configured resilient outbound NAT Gateway path for private subnets (including upstream IGW when in AWS VPC mode)',
    check: hasValidPrivateOutboundTopology,
  },
  {
    id: 'val-db-least-privilege-scoped',
    label:
      'Scoped Database Security Group / NSG strictly to the Private App tier (eliminating 0.0.0.0/0 lateral-movement exposure)',
    check: hasScopedDatabaseSecurity,
  },
  {
    id: 'val-step-5-flow-verified',
    label:
      'Stepped through all 5 stages to verify the expected end-to-end delivery or private-boundary isolation outcome',
    check: hasVerifiedExpectedFlowOutcome,
  },
];

const cloudNetworkTopologyLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '25 minutes',
  description:
    'Explore a live 3-tier virtual network across both AWS VPC and Azure VNet models. Diagnose broken private outbound updates, compare AWS NAT Gateway’s upstream IGW dependency against Azure NAT Gateway, verify direct internet-to-DB isolation, and enforce least-privilege database security rules.',
  learningObjectives: [
    'Contrast single-AZ subnets + explicit Internet Gateways in AWS VPC with regional multi-AZ subnets + standalone NAT Gateways in Azure VNet',
    'Fix private-subnet outbound internet access via NAT Gateway without exposing private workloads to unsolicited inbound traffic',
    'Enforce defense-in-depth by combining RFC 1918 private isolation with least-privilege database Security Group / NSG scoping',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'cloud-vnets-vpcs-subnets-and-routing',
      label: 'VNets, VPCs, Subnets, and Cloud Routing',
      description: 'Understand cloud subnet CIDRs, 5 reserved IPs, route tables, IGW, and NAT Gateway.',
    },
  ],
  content: {
    simulationId: cloudNetworkTopologySimulation.id,
    parameters: [],
    instructions: [
      {
        id: 'instr-1-diagnose-missing-nat',
        label: '1. Diagnose broken private outbound access',
        description:
          'Step forward to Step 5 with the default settings (AWS VPC, Private App → Internet OS Updates, NAT Gateway off). Observe why 10.20.2.15 drops at Step 2 despite Security Groups allowing outbound 443.',
      },
      {
        id: 'instr-2-enable-nat-and-scope-db',
        label: '2. Fix NAT egress & scope DB security rules',
        description:
          'Turn ON “NAT Gateway Configured on Private App Subnet” and “Scope DB Security Rule to App Tier Only”, then step to Step 5. All three validation checks below will pass!',
      },
      {
        id: 'instr-3-aws-vs-azure-igw-contrast',
        label: '3. Compare AWS NAT GW’s IGW dependency vs. Azure NAT GW',
        description:
          'Turn OFF “Internet Edge / IGW Attached” while keeping NAT Gateway ON. In AWS VPC mode, Step 3 drops because nat-gw-1a relies on igw-01! Now switch Cloud Provider Model to Azure VNet and step to Step 5 — observe how Azure NAT Gateway still delivers outbound updates independently, and see how Azure subnets span Zones 1–3 regionally.',
      },
      {
        id: 'instr-4-verify-3tier-and-db-isolation',
        label: '4. Trace 3-tier HTTPS and direct DB attack isolation',
        description:
          'Re-enable “Internet Edge / IGW Attached” and test both “External User → Public LB → Private App → Private DB” and “External Attacker → Private DB 10.20.3.25:5432” across Steps 1–5.',
      },
    ],
    validationRules: cloudTopologyValidationRules,
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-cloud-connectivity-security-and-reference-architectures':
      connectivityAndSecurityComparisonLesson,
    'net-five-cloud-network-architectures': fiveCloudArchitecturesLesson,
  },
  labs: {
    'net-sim-cloud-network-topology': cloudNetworkTopologyLab,
  },
  simulations: {
    'net-sim-cloud-network-topology': bindSimulation(
      cloudNetworkTopologySimulation,
      renderCloudNetworkTopologyState,
    ),
  },
};
