import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

export const hybridConnectivityScene: SceneDefinition = {
  id: 'cloud-deployment-models-topology',
  type: 'topology',
  title: 'Enterprise Deployment Models & Hybrid Interconnects',
  description:
    'Architecture topology connecting private on-premises infrastructure to public cloud environments and edge appliances via dedicated interconnects.',
  nodes: [
    {
      id: 'onPremDatacenter',
      type: 'server',
      label: 'Corporate On-Premises Datacenter',
      position: { x: 0, y: 120 },
      data: {
        Hosting: 'Private cloud, SAN storage, legacy mainframes',
        Governance: 'Self-managed capital equipment and security team',
      },
      status: 'active',
    },
    {
      id: 'hybridInterconnect',
      type: 'network',
      label: 'Dedicated Interconnect (ExpressRoute / Direct Connect)',
      position: { x: 260, y: 50 },
      data: {
        Bandwidth: '1 Gbps – 100 Gbps dedicated fiber circuit',
        Latency: 'Consistent sub-millisecond private routing bypassing the public internet',
      },
      status: 'active',
    },
    {
      id: 'edgeAppliance',
      type: 'server',
      label: 'Hybrid Edge Appliance (Azure Local / AWS Outposts)',
      position: { x: 0, y: 250 },
      data: {
        Location: 'Local on-premises rack managed by cloud control plane',
        Use: 'Ultra-low latency factory floor execution and data sovereignty',
      },
      status: 'active',
    },
    {
      id: 'cloudVpc',
      type: 'network',
      label: 'Public Cloud Virtual Network',
      position: { x: 520, y: 50 },
      data: {
        Isolation: 'Software-defined tenant boundary in hyperscaler region',
      },
      status: 'active',
    },
    {
      id: 'cloudCompute',
      type: 'server',
      label: 'Cloud Elastic Compute & Storage',
      position: { x: 520, y: 170 },
      data: {
        Scalability: 'Auto-scaling web clusters, PaaS databases, and data lakes',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'onprem-interconnect',
      source: 'onPremDatacenter',
      target: 'hybridInterconnect',
      edgeType: 'network',
      label: 'Private BGP Peering',
    },
    {
      id: 'interconnect-vpc',
      source: 'hybridInterconnect',
      target: 'cloudVpc',
      edgeType: 'network',
      label: 'Encrypted VNet Gateway',
    },
    {
      id: 'vpc-compute',
      source: 'cloudVpc',
      target: 'cloudCompute',
      edgeType: 'request',
    },
    {
      id: 'onprem-edge',
      source: 'onPremDatacenter',
      target: 'edgeAppliance',
      edgeType: 'network',
      label: 'Local LAN / 10GbE',
    },
  ],
  boundaries: [
    {
      id: 'onprem-boundary',
      label: 'Enterprise Private Datacenter & Edge',
      kind: 'zone',
      nodeIds: ['onPremDatacenter', 'edgeAppliance'],
    },
    {
      id: 'public-cloud-boundary',
      label: 'Hyperscaler Public Cloud Region',
      kind: 'region',
      nodeIds: ['cloudVpc', 'cloudCompute'],
    },
  ],
  states: [
    {
      id: 'topology-overview',
      label: 'Hybrid and Multi-Cloud Topology',
      description:
        'Enterprises combine private on-premises datacenters, public cloud hyperscalers, and edge appliances into a unified architecture connected by secure private networks.',
    },
    {
      id: 'traffic-flow',
      label: 'Dedicated Private Traffic Flow',
      description:
        'Dedicated circuits (Azure ExpressRoute or AWS Direct Connect) bypass the public internet, providing reliable throughput and deterministic latency for hybrid transactional workloads.',
      edgeOverrides: {
        'onprem-interconnect': { animated: true },
        'interconnect-vpc': { animated: true },
        'vpc-compute': { animated: true },
      },
    },
    {
      id: 'edge-processing',
      label: 'Edge Local Execution',
      description:
        'Edge platforms (Azure Local, Azure Stack Hub, or AWS Outposts) run cloud-native services inside local factory or hospital datacenters to meet single-digit millisecond latency or strict local data residency mandates.',
      nodeOverrides: {
        edgeAppliance: { status: 'active' },
        cloudCompute: { status: 'inactive' },
      },
      edgeOverrides: {
        'onprem-edge': { animated: true },
      },
    },
  ],
};

const publicCloudLesson: LessonBody = {
  learningObjectives: [
    'Define the Public Cloud model and describe its multi-tenant architecture',
    'Explain how software-defined hypervisors and network overlays prevent cross-tenant data leakage',
    'Evaluate benefits: global scale, zero capital outlay, and rapid innovation',
  ],
  analogy:
    'Public cloud is like a modern commercial skyscraper. Tenants lease individual office suites. Everyone shares the structural foundation, high-speed elevators, security lobby, and utility feeds, but electronic access keycards ensure that no other tenant can walk into your private office or view your confidential whiteboards.',
  sections: [
    {
      heading: 'Architecture of the Public Cloud',
      blocks: [
        {
          type: 'paragraph',
          text: 'In a public cloud, a third-party service provider owns and manages the physical infrastructure, computing hardware, datacenters, and networking backbone. Computing resources are made available to the general public or enterprises over the internet on a pay-as-you-go basis.',
        },
        {
          type: 'list',
          items: [
            'Multi-Tenancy: Multiple independent organizations (tenants) share the same underlying physical server hardware, storage arrays, and network backbones.',
            'Logical Isolation: Strict software-defined boundaries — including hardware-assisted virtualization (Intel VT-x, AMD-V, AWS Nitro), virtual networks (VXLAN/Geneve), and tenant-scoped identity tokens — ensure absolute isolation between customer environments.',
            'Global Footprint: Hyperscalers operate dozens of geographic regions worldwide, enabling organizations to deploy applications close to their users with minutes of notice.',
          ],
        },
      ],
    },
    {
      heading: 'Enterprise Benefits and Perceived Risks',
      blocks: [
        {
          type: 'paragraph',
          text: 'Public cloud eliminates the capital barriers of physical infrastructure, but requires understanding of multi-tenant realities:',
        },
        {
          type: 'list',
          items: [
            'Agility & Innovation: Instant access to advanced services (machine learning accelerators, distributed databases, serverless compute) without investing millions in research hardware.',
            'High Availability by Default: Multi-datacenter Availability Zones allow resilient designs with minimal engineering complexity.',
            'Noisy Neighbor Mitigation: Early cloud platforms suffered when an adjacent VM consumed excessive CPU or I/O. Modern cloud hypervisors and custom silicon (e.g., AWS Nitro, Azure Boost) enforce hard hardware QoS limits to eliminate noisy neighbor interference.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Public cloud does not mean public data. By default, resources in a public cloud virtual network have no public IP addresses and cannot be reached from the public internet unless explicitly configured by the tenant.',
        },
      ],
    },
  ],
  visualization: hybridConnectivityScene,
  knowledgeCheck: [
    {
      id: 'public-cloud-isolation-check',
      type: 'single-choice',
      prompt: 'In a public cloud multi-tenant architecture, what prevents one customer from inspecting or tampering with memory and network packets belonging to an adjacent customer on the same physical server host?',
      difficulty: 'intermediate',
      learningObjective: 'Explain how software-defined hypervisors and network overlays prevent cross-tenant data leakage',
      options: [
        {
          id: 'a',
          label: 'Honor system agreements signed in the cloud acceptable use terms of service',
          correct: false,
          explanation: 'Terms of service are legal contracts, not technical isolation mechanisms.',
        },
        {
          id: 'b',
          label: 'Hardware-enforced hypervisor virtualization memory protection and software-defined network encapsulation (VNet/VPC)',
          correct: true,
          explanation: 'Hardware virtualization extensions (CPU rings, nested page tables, IOMMU) combined with software-defined networking isolate tenant memory spaces and packet flows at the hardware/firmware level.',
        },
        {
          id: 'c',
          label: 'Public clouds allocate one physical motherboard per customer account, eliminating shared hardware.',
          correct: false,
          explanation: 'Standard public cloud instances share physical hosts unless dedicated host instances are explicitly purchased.',
        },
        {
          id: 'd',
          label: 'Tenant traffic is sent only over standard unencrypted public Wi-Fi networks.',
          correct: false,
          explanation: 'Public cloud internal traffic flows over private hyperscaler fiber backbones with transparent physical link encryption (MACsec).',
        },
      ],
    },
  ],
};

const privateCloudLesson: LessonBody = {
  learningObjectives: [
    'Define Private Cloud and Community Cloud deployment models',
    'Analyze drivers for private cloud: strict compliance, legacy hardware integration, and extreme data residency',
    'Examine the total cost and operational realities of building and running private cloud software stacks',
  ],
  analogy:
    'Private cloud is like owning a private corporate jet fleet. You have complete exclusive access, absolute privacy, and total authority over flight schedules and interior furnishings. However, you must pay for the planes, maintain hangar space, hire certified mechanics and pilots, and carry all financial depreciation risks yourself.',
  sections: [
    {
      heading: 'Understanding Private and Community Clouds',
      blocks: [
        {
          type: 'paragraph',
          text: 'A private cloud consists of cloud computing resources used exclusively by one business or organization. It can be physically located at your organization’s on-site datacenter or hosted by a third-party service provider on dedicated, single-tenant hardware.',
        },
        {
          type: 'list',
          items: [
            'Single-Tenant Dedication: Infrastructure and services are maintained on a private network, and hardware is never shared with external organizations.',
            'Self-Service Automation: To qualify as a true private cloud (rather than traditional virtualization), it must offer programmatic API self-service, automated resource provisioning, and dynamic metering (e.g., OpenStack, VMware vSphere with Tanzu).',
            'Community Cloud: A collaborative cloud deployment shared by multiple organizations with common concerns (such as security, compliance, or jurisdiction), such as government agencies or healthcare research consortia.',
          ],
        },
      ],
    },
    {
      heading: 'Motivations and Operational Realities',
      blocks: [
        {
          type: 'paragraph',
          text: 'While public cloud dominates modern workloads, private clouds remain prevalent under specific conditions:',
        },
        {
          type: 'list',
          items: [
            'Strict Regulatory Mandates: Defense, classified government programs, or financial systems that legally forbid multi-tenant infrastructure.',
            'Existing Datacenter Sunk Investments: Fully paid-off datacenter facilities and hardware leases with years of useful life remaining.',
            'Predictable 24/7 High-Throughput Compute: Specialized scientific research or financial high-frequency trading where custom hardware tuning justifies dedicated engineering staff.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Private clouds require substantial, continuous operational expenditure. Organizations must maintain 24/7 facilities teams, replace failed disk drives, patch hypervisors, and continuously expand capacity before hardware exhaustion.',
        },
      ],
    },
  ],
  visualization: hybridConnectivityScene,
  knowledgeCheck: [
    {
      id: 'private-cloud-qualification-check',
      type: 'single-choice',
      prompt: 'An enterprise IT department operates 50 physical servers running hypervisors in their server room. What capability must they implement to transform this traditional virtualized datacenter into a genuine "Private Cloud"?',
      difficulty: 'intermediate',
      learningObjective: 'Examine the total cost and operational realities of building and running private cloud software stacks',
      options: [
        {
          id: 'a',
          label: 'Paint all server racks blue and install larger LCD status monitors.',
          correct: false,
          explanation: 'Cosmetic changes do not alter cloud architectural properties.',
        },
        {
          id: 'b',
          label: 'Implement on-demand self-service APIs, automated resource provisioning, and metered usage for internal consumers.',
          correct: true,
          explanation: 'Per NIST, cloud computing requires on-demand self-service, resource pooling, rapid elasticity, and measured service. Without self-service APIs and automated provisioning, it remains traditional server virtualization.',
        },
        {
          id: 'c',
          label: 'Open all server ports directly to the public internet without firewalls.',
          correct: false,
          explanation: 'Exposing servers without firewalls creates severe security vulnerabilities and has nothing to do with cloud architecture.',
        },
        {
          id: 'd',
          label: 'Purchase external domain names for every physical server motherboard.',
          correct: false,
          explanation: 'DNS names do not provide cloud self-service orchestration or rapid elasticity.',
        },
      ],
    },
  ],
};

const hybridAndMulticloudLesson: LessonBody = {
  learningObjectives: [
    'Define Hybrid Cloud and Multi-Cloud architectures and explain their distinctions',
    'Analyze technical challenges: consistent identity, distributed networking, data synchronization, and egress costs',
    'Examine dedicated hybrid connectivity: IPsec VPN vs. Dedicated Cloud Interconnects',
  ],
  analogy:
    'Hybrid cloud is like operating a corporate headquarters connected to regional branch offices by a dedicated bullet-train rail spur. Employees and goods flow seamlessly back and forth between headquarters and branch offices, combining the security and control of home base with the boundless expansion capacity of regional hubs.',
  sections: [
    {
      heading: 'Hybrid Cloud vs. Multi-Cloud',
      blocks: [
        {
          type: 'paragraph',
          text: 'Organizations often combine multiple environments to balance agility, compliance, and risk:',
        },
        {
          type: 'list',
          items: [
            'Hybrid Cloud: Connects an organization’s on-premises private cloud/datacenter infrastructure with one or more public clouds. Workloads and data interoperate across the boundary via unified networking and identity.',
            'Multi-Cloud: Using services from two or more distinct public cloud providers (e.g., Azure and AWS). Multi-cloud may be heterogeneous (different apps on different clouds) or federated (the same workload spanning providers for vendor independence).',
          ],
        },
      ],
    },
    {
      heading: 'Hybrid Network Connectivity Patterns',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Connectivity Type', 'Underlying Medium', 'Bandwidth & Latency', 'Best For'],
          rows: [
            ['Site-to-Site IPsec VPN', 'Public Internet (Encrypted tunnel)', 'Up to 1.25 Gbps per tunnel; variable latency subject to public ISP congestion', 'Quick setup, low cost, dev/test environments, and backup link'],
            ['Dedicated Interconnect (Direct Connect / ExpressRoute)', 'Dedicated private optical fiber cross-connect (bypasses internet)', '1 Gbps to 100 Gbps; deterministic sub-millisecond latency; 99.9% - 99.99% SLA', 'Production databases, hybrid transactional APIs, large-scale data replication'],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Data Egress Costs: While inbound data transfer into cloud environments is almost universally free, cloud providers charge per gigabyte for data egress exiting the cloud to the internet or on-premises. High-volume cross-cloud data replication can generate substantial unforeseen monthly egress bills.',
        },
      ],
    },
  ],
  visualization: hybridConnectivityScene,
  knowledgeCheck: [
    {
      id: 'hybrid-interconnect-selection',
      type: 'scenario',
      prompt: 'A financial trading firm is deploying an application where a microservice hosted in public cloud must execute 50,000 queries per minute against a latency-sensitive on-premises mainframe database. The connection requires deterministic sub-2ms latency and guaranteed bandwidth. Which connectivity mechanism should be selected?',
      difficulty: 'advanced',
      learningObjective: 'Examine dedicated hybrid connectivity: IPsec VPN vs. Dedicated Cloud Interconnects',
      options: [
        {
          id: 'a',
          label: 'A standard Site-to-Site IPsec VPN tunnel over the public commercial internet',
          correct: false,
          explanation: 'Internet VPNs suffer from variable internet routing hops, latency jitter, and bandwidth congestion, making them unsuitable for sub-2ms low-latency transactional workloads.',
        },
        {
          id: 'b',
          label: 'A dedicated private cloud interconnect (such as AWS Direct Connect or Azure ExpressRoute)',
          correct: true,
          explanation: 'Dedicated interconnects provide private, uncontended optical fiber paths directly into the cloud provider’s backbone, delivering predictable sub-millisecond latency and guaranteed bandwidth without traversing the public internet.',
        },
        {
          id: 'c',
          label: 'Public FTP uploads over port 21 every 15 minutes',
          correct: false,
          explanation: 'FTP batch uploads cannot support real-time high-throughput transactional database queries.',
        },
        {
          id: 'd',
          label: 'Cellular 4G LTE hotspot tethering from a mobile phone',
          correct: false,
          explanation: 'Cellular wireless lacks the bandwidth, reliability, and low latency required for enterprise hybrid database communication.',
        },
      ],
    },
  ],
};

const deploymentModelsComparison: LessonBody = {
  learningObjectives: [
    'Compare hybrid solutions between Microsoft Azure and Amazon Web Services',
    'Examine edge computing platforms: Azure Local vs. AWS Outposts',
    'Analyze hybrid control planes: Azure Arc vs. AWS Systems Manager / ECS Anywhere',
  ],
  analogy:
    'Comparing modern hybrid solutions is like comparing global franchise operations: you can either invite the cloud provider to ship their custom branded cooking equipment directly into your private kitchen (AWS Outposts / Azure Local), or use a unified management tablet that lets you control your existing kitchen appliances using the cloud’s master menu (Azure Arc).',
  sections: [
    {
      heading: 'Azure vs. AWS Hybrid Solutions Portfolio',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Capability', 'Microsoft Azure', 'Amazon Web Services (AWS)'],
          rows: [
            ['Dedicated Physical Interconnect', 'Azure ExpressRoute (Private peering, Microsoft peering)', 'AWS Direct Connect (Private VIF, Transit VIF, Public VIF)'],
            ['On-Premises Hardware Appliance', 'Azure Local (formerly Azure Stack HCI); legacy Azure Stack Hub (existing deployments)', 'AWS Outposts (1U/2U servers or full 42U datacenter racks)'],
            ['Hybrid Management Control Plane', 'Azure Arc (Extends Azure Resource Manager to any K8s, VM, or SQL Server)', 'AWS Systems Manager, Amazon ECS Anywhere, Amazon EKS Anywhere'],
            ['Software-Defined Edge Computing', 'Azure IoT Edge, Azure Private Multi-Access Edge Compute (MEC)', 'AWS Wavelength (5G telco edge); AWS Outposts servers (note: AWS Snowcone retired Nov 2024 and Snowball Edge is unavailable to new commercial customers — use AWS DataSync / AWS Data Transfer Terminal for bulk data transfer)'],
          ],
        },
        {
          type: 'paragraph',
          text: 'Microsoft and AWS approach hybrid cloud with distinct strengths: Azure’s deep enterprise heritage enables Azure Arc to govern heterogeneous on-premises servers and multicloud Kubernetes clusters as native Azure resources. AWS Outposts brings identical AWS-engineered hardware racks directly into customer datacenters to run native EC2 and EBS APIs on-premises.',
        },
      ],
    },
    {
      heading: 'Architectural Selection Criteria for Edge & Hybrid',
      blocks: [
        {
          type: 'list',
          items: [
            'Ultra-Low Latency Manufacturing: When robotic assembly line sensors require sub-millisecond response times that speed-of-light transit to the nearest public cloud region cannot meet, deploy edge compute (AWS Outposts or Azure Local, formerly Azure Stack HCI) directly on the factory floor.',
            'Data Sovereignty & Local Residency: Where federal law mandates that patient health records or citizen biometric data must physically reside inside municipal borders where no public cloud datacenter exists.',
            'Disconnected Operations: Maritime vessels, remote mines, and remote edge sites that must operate autonomously during extended satellite connectivity blackouts rely on Azure Local disconnected operations or ruggedized edge compute nodes (note: legacy Azure Stack Hub is phasing out new deployments and AWS Snowcone / commercial Snowball Edge are retired or discontinued).',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Azure Arc provides a single pane of glass to apply Azure Policy, Defender for Cloud, and automated patch baselines across virtual machines running in Azure, on VMware, and in AWS simultaneously.',
        },
      ],
    },
  ],
  visualization: hybridConnectivityScene,
  activityRefs: [
    {
      kind: 'practice',
      id: 'cloud-practice-scenario-deployment-model',
      title: 'Select a Hybrid Governance and Edge Deployment Architecture',
    },
  ],
  knowledgeCheck: [
    {
      id: 'hybrid-comparison-arc-outposts',
      type: 'scenario',
      prompt: 'An organization has existing Dell and HP hardware running in three regional datacenters. They want to govern all servers with unified security policies, compliance audits, and centralized role-based access control from their cloud management console WITHOUT purchasing new proprietary hardware racks. Which cloud solution aligns with this requirement?',
      difficulty: 'intermediate',
      learningObjective: 'Analyze hybrid control planes: Azure Arc vs. AWS Systems Manager / ECS Anywhere',
      options: [
        {
          id: 'a',
          label: 'AWS Outposts 42U rack replacement',
          correct: false,
          explanation: 'AWS Outposts requires leasing custom AWS-built physical hardware racks, which would replace rather than govern existing Dell/HP servers.',
        },
        {
          id: 'b',
          label: 'Azure Arc-enabled servers',
          correct: true,
          explanation: 'Azure Arc installs a lightweight connected agent on existing Windows and Linux servers (on any hardware or cloud) and projects them into Azure Resource Manager, allowing centralized policy, tagging, and RBAC governance without hardware replacement.',
        },
        {
          id: 'c',
          label: 'A pure SaaS email subscription',
          correct: false,
          explanation: 'SaaS email cannot manage or enforce compliance on on-premises operating system servers.',
        },
        {
          id: 'd',
          label: 'Decommissioning all firewalls and running servers over public DNS',
          correct: false,
          explanation: 'Removing firewalls destroys security posture and does not provide unified server governance.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'public-cloud-architecture': publicCloudLesson,
    'private-and-community-cloud': privateCloudLesson,
    'hybrid-and-multicloud-strategies': hybridAndMulticloudLesson,
    'deployment-models-comparison': deploymentModelsComparison,
  },
  labs: {},
  simulations: {},
};
