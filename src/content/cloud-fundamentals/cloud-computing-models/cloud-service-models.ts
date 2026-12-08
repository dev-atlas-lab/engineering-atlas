import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

export const serviceModelLayersScene: SceneDefinition = {
  id: 'cloud-service-models-layers',
  type: 'topology',
  title: 'Cloud Service Model Abstractions',
  description:
    'Visualizing the spectrum of cloud service abstractions from IaaS (maximum control) to PaaS (managed runtime) and SaaS (turnkey applications).',
  nodes: [
    {
      id: 'clientUser',
      type: 'client',
      label: 'Tenant / Engineering Team',
      position: { x: 0, y: 120 },
      data: { Role: 'Manages identity, data, and access policies' },
    },
    {
      id: 'iaasCompute',
      type: 'server',
      label: 'IaaS: Virtual Machines & OS',
      position: { x: 260, y: 30 },
      data: {
        Tenant: 'Configures guest OS, updates runtime, installs software',
        Provider: 'Maintains physical host server and hypervisor',
      },
      status: 'active',
    },
    {
      id: 'paasRuntime',
      type: 'server',
      label: 'PaaS: Managed Application Platform',
      position: { x: 260, y: 120 },
      data: {
        Tenant: 'Deploys code and configures scaling rules',
        Provider: 'Patches OS, manages runtime container, auto-heals',
      },
      status: 'active',
    },
    {
      id: 'saasService',
      type: 'server',
      label: 'SaaS: Turnkey Software',
      position: { x: 260, y: 210 },
      data: {
        Tenant: 'Consumes application features and manages users',
        Provider: 'Full application lifecycle, updates, and database',
      },
      status: 'active',
    },
    {
      id: 'datacenterInfra',
      type: 'server',
      label: 'Cloud Physical Datacenter',
      position: { x: 520, y: 120 },
      data: {
        Provider: 'Power, cooling, physical racks, and global fiber backbone',
      },
      status: 'active',
    },
  ],
  edges: [
    { id: 'client-iaas', source: 'clientUser', target: 'iaasCompute', edgeType: 'request', label: 'Admin / SSH' },
    { id: 'client-paas', source: 'clientUser', target: 'paasRuntime', edgeType: 'request', label: 'Git Push / API' },
    { id: 'client-saas', source: 'clientUser', target: 'saasService', edgeType: 'request', label: 'Web UI / HTTPS' },
    { id: 'iaas-dc', source: 'iaasCompute', target: 'datacenterInfra', edgeType: 'dependency' },
    { id: 'paas-dc', source: 'paasRuntime', target: 'datacenterInfra', edgeType: 'dependency' },
    { id: 'saas-dc', source: 'saasService', target: 'datacenterInfra', edgeType: 'dependency' },
  ],
  boundaries: [
    { id: 'tenant-scope', label: 'Tenant Responsibilities', kind: 'zone', nodeIds: ['clientUser'] },
    { id: 'provider-managed', label: 'Cloud Provider Infrastructure', kind: 'region', nodeIds: ['datacenterInfra'] },
  ],
  states: [
    {
      id: 'all-models',
      label: 'The Three Pillars of Cloud',
      description:
        'Cloud computing categorizes services into IaaS, PaaS, and SaaS. As you ascend from IaaS to SaaS, the provider manages progressively more layers of the stack, freeing engineering teams from undifferentiated heavy lifting.',
    },
    {
      id: 'iaas-focus',
      label: 'Infrastructure as a Service (IaaS)',
      description:
        'In IaaS, tenants rent raw compute, virtual networks, and block storage. Tenants retain complete control over the guest OS, file system, middleware, and database installations, but assume full operational duty for patching and security hardening.',
      nodeOverrides: {
        iaasCompute: { status: 'active' },
        paasRuntime: { status: 'inactive' },
        saasService: { status: 'inactive' },
      },
      edgeOverrides: {
        'client-iaas': { animated: true },
        'iaas-dc': { animated: true },
      },
    },
    {
      id: 'paas-focus',
      label: 'Platform as a Service (PaaS)',
      description:
        'In PaaS, the provider delivers an execution environment where developers deploy application code without managing the operating system or server patches. Examples include Azure App Service and AWS Elastic Beanstalk.',
      nodeOverrides: {
        iaasCompute: { status: 'inactive' },
        paasRuntime: { status: 'active' },
        saasService: { status: 'inactive' },
      },
      edgeOverrides: {
        'client-paas': { animated: true },
        'paas-dc': { animated: true },
      },
    },
    {
      id: 'saas-focus',
      label: 'Software as a Service (SaaS)',
      description:
        'In SaaS, end users and enterprises consume completed software applications over the internet (e.g., Microsoft 365, Salesforce). The vendor hosts and manages everything from infrastructure to application code and bug fixes.',
      nodeOverrides: {
        iaasCompute: { status: 'inactive' },
        paasRuntime: { status: 'inactive' },
        saasService: { status: 'active' },
      },
      edgeOverrides: {
        'client-saas': { animated: true },
        'saas-dc': { animated: true },
      },
    },
  ],
};

const iaasLesson: LessonBody = {
  learningObjectives: [
    'Define Infrastructure as a Service (IaaS) and its foundational architectural primitives',
    'Examine typical IaaS use cases including legacy migrations, custom kernels, and specialized appliances',
    'Identify operational trade-offs of IaaS: high configuration flexibility vs. substantial patching overhead',
  ],
  analogy:
    'IaaS is like leasing an empty plot of land with water and electricity connections hooked up at the property line. You have total freedom to build whatever structure you want — a warehouse, a brick villa, or a steel hangar — but you are entirely responsible for laying the foundation, framing the walls, and repairing roof leaks.',
  sections: [
    {
      heading: 'Understanding Infrastructure as a Service',
      blocks: [
        {
          type: 'paragraph',
          text: 'Infrastructure as a Service (IaaS) provides virtualized computing resources over the internet. The provider abstracts the underlying physical datacenter hardware, providing on-demand virtual machines, raw block storage volumes, software-defined networks, and IP routing.',
        },
        {
          type: 'list',
          items: [
            'Core Primitives: Virtual machines (Azure VMs, AWS EC2), raw block volumes (Azure Managed Disks, AWS EBS), virtual private networks (Azure VNets, AWS VPCs), and load balancers.',
            'Administrative Access: Tenants receive root or administrator access to the guest operating system via SSH, RDP, or serial console.',
            'Architectural Freedom: Any software stack supported by the OS architecture (x86, ARM64) can be installed, including proprietary legacy packages and custom kernel modules.',
          ],
        },
      ],
    },
    {
      heading: 'When to Choose IaaS',
      blocks: [
        {
          type: 'paragraph',
          text: 'While higher abstractions like PaaS reduce operational burdens, IaaS remains essential across several critical enterprise scenarios:',
        },
        {
          type: 'list',
          items: [
            'Lift-and-Shift Migrations: Rehosting legacy on-premises applications with hardcoded dependencies on specific OS file paths, registry keys, or kernel modules without rewriting code.',
            'Custom or Specialized Software: Third-party commercial off-the-shelf (COTS) software certified only on specific OS versions and patch levels.',
            'Network Virtual Appliances (NVAs): Dedicated firewall appliances, custom VPN terminators, or SD-WAN gateways requiring deep packet inspection at the OS level.',
            'Fine-Grained Hardware Tuning: Workloads requiring strict CPU pin affinities, custom disk controller caching configurations, or non-standard kernel parameters.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'The flexibility of IaaS comes at a steep maintenance cost: engineering teams must continuously maintain OS security patch schedules, install antivirus and endpoint detection agents, configure backups, and handle OS version obsolescence.',
        },
      ],
    },
  ],
  visualization: serviceModelLayersScene,
  knowledgeCheck: [
    {
      id: 'iaas-characteristics-check',
      type: 'single-choice',
      prompt: 'Which administrative capability is an architectural hallmark of Infrastructure as a Service (IaaS) that is absent in pure Platform as a Service (PaaS)?',
      difficulty: 'beginner',
      learningObjective: 'Define Infrastructure as a Service (IaaS) and its foundational architectural primitives',
      options: [
        {
          id: 'a',
          label: 'Automatic scaling based on incoming HTTP request volume',
          correct: false,
          explanation: 'Both IaaS and PaaS support auto-scaling mechanisms.',
        },
        {
          id: 'b',
          label: 'Full root or administrative access to customize the underlying guest operating system kernel and filesystem',
          correct: true,
          explanation: 'IaaS grants tenants administrative/root control over the guest OS, enabling custom kernel modules, background daemons, and system-level configuration.',
        },
        {
          id: 'c',
          label: 'Multi-region disaster recovery replication',
          correct: false,
          explanation: 'Multi-region replication is available and often automated in PaaS and SaaS offerings as well.',
        },
        {
          id: 'd',
          label: 'Zero billing when application traffic reaches zero',
          correct: false,
          explanation: 'Standard IaaS VMs incur compute charges whenever they are running, regardless of whether they are serving traffic.',
        },
      ],
    },
  ],
};

const paasLesson: LessonBody = {
  learningObjectives: [
    'Define Platform as a Service (PaaS) and describe the abstraction of operating system maintenance',
    'Evaluate benefits: rapid development, built-in CI/CD pipelines, and automated health checks',
    'Analyze constraints: runtime limitations, vendor lock-in risks, and restricted system-level access',
  ],
  analogy:
    'PaaS is like moving into a turnkey commercial kitchen. Commercial stoves, refrigerators, dishwashers, and health inspections are managed by the facility owner. Chefs (developers) focus 100% on crafting their signature dishes (application code), rather than fixing broken compressor motors or scrubbing exhaust flues.',
  sections: [
    {
      heading: 'The Platform Abstraction',
      blocks: [
        {
          type: 'paragraph',
          text: 'Platform as a Service (PaaS) delivers a complete cloud environment for developing, running, and managing applications without the complexity of building and maintaining the infrastructure typically associated with developing and launching an app.',
        },
        {
          type: 'list',
          items: [
            'Managed Runtimes: Pre-configured runtimes for Node.js, Python, Java, .NET, Go, and PHP, maintained and patched automatically by the provider.',
            'Developer Productivity: Native integration with Git repositories, automated deployment pipelines, zero-downtime blue/green deployment slots, and custom domain SSL certificate management.',
            'Automated Resilience: Built-in health checks that automatically restart crashed application processes or replace malfunctioning runtime instances without manual pager duty.',
          ],
        },
      ],
    },
    {
      heading: 'Trade-Offs and Architectural Considerations',
      blocks: [
        {
          type: 'paragraph',
          text: 'PaaS dramatically shortens time-to-market and eliminates undifferentiated infrastructure maintenance, but imposes certain architectural trade-offs:',
        },
        {
          type: 'list',
          items: [
            'Stateless Design Requirement: PaaS platforms dynamically restart and scale containerized runtimes across physical hosts. Applications must be architected as stateless services, offloading state to external caches or databases.',
            'No OS-Level Customization: Developers cannot install custom Windows registry keys, custom C++ system libraries into /usr/lib, or configure non-standard network sockets.',
            'Portability & Lock-In: Proprietary PaaS configuration models and platform extensions may require refactoring if migrating to another cloud vendor.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Containerization (Docker and Kubernetes) bridges IaaS and PaaS: container platforms provide PaaS-like developer workflows while preserving portable runtime environments that can run on any cloud or on-premises.',
        },
      ],
    },
  ],
  visualization: serviceModelLayersScene,
  knowledgeCheck: [
    {
      id: 'paas-tradeoff-scenario',
      type: 'scenario',
      prompt: 'A software team is refactoring a monolithic reporting app to deploy to a PaaS web app platform. The legacy app writes temporary PDF invoices directly to local disk folder C:\\Temp and expects them to persist across user sessions. What will happen in a standard PaaS environment?',
      difficulty: 'intermediate',
      learningObjective: 'Analyze constraints: runtime limitations, vendor lock-in risks, and restricted system-level access',
      options: [
        {
          id: 'a',
          label: 'The files will remain safely accessible permanently because PaaS includes infinite local SAN storage on each instance.',
          correct: false,
          explanation: 'PaaS local storage on worker instances is ephemeral and not shared across instances.',
        },
        {
          id: 'b',
          label: 'Files stored on local ephemeral disk can be lost whenever the PaaS platform auto-scales or restarts instances, breaking session state.',
          correct: true,
          explanation: 'PaaS compute instances are ephemeral. Applications must externalize persistent files to dedicated object storage (Azure Blob, AWS S3) rather than relying on local disks.',
        },
        {
          id: 'c',
          label: 'The cloud provider will automatically convert the C:\\Temp directory into an NFS network share.',
          correct: false,
          explanation: 'Cloud providers do not silently rewrite application filesystem calls into network shares.',
        },
        {
          id: 'd',
          label: 'The PaaS runtime compiler will throw a fatal syntax error and refuse to deploy the code.',
          correct: false,
          explanation: 'The application may successfully compile and run initially, but fail silently or intermittently at runtime during scale events.',
        },
      ],
    },
  ],
};

const saasLesson: LessonBody = {
  learningObjectives: [
    'Define Software as a Service (SaaS) and its multi-tenant delivery model',
    'Examine business benefits: immediate availability, per-seat licensing, and zero client installation',
    'Identify enterprise security obligations in SaaS: identity access management, data governance, and tenant configuration',
  ],
  analogy:
    'SaaS is like riding a modern high-speed bullet train. You buy a ticket, take a seat, and ride directly to your destination. You do not buy train cars, hire engineers, inspect rails, or fuel the engines. However, you are still responsible for keeping your ticket safe, ensuring your luggage is not stolen, and not opening the emergency exits.',
  sections: [
    {
      heading: 'The Turnkey Software Delivery Model',
      blocks: [
        {
          type: 'paragraph',
          text: 'Software as a Service (SaaS) is a complete software solution that you purchase on a pay-as-you-go basis from a cloud service provider. All underlying infrastructure, middleware, application software, and application data are located in the service provider’s datacenter.',
        },
        {
          type: 'list',
          items: [
            'Universal Examples: Microsoft 365, Google Workspace, Salesforce, ServiceNow, GitHub Enterprise, and Slack.',
            'Continuous Updates: Features and security patches are rolled out seamlessly by the vendor without client downtime or manual upgrade projects.',
            'Subscription Economics: Billed typically per active user per month, converting capital software license purchases into predictable operating costs.',
          ],
        },
      ],
    },
    {
      heading: 'Security & Governance Responsibilities in SaaS',
      blocks: [
        {
          type: 'paragraph',
          text: 'Even though the vendor manages 100% of the code and infrastructure, organizations retain critical responsibilities under the Shared Responsibility Model:',
        },
        {
          type: 'list',
          items: [
            'Identity & Access Security: Enforcing Multi-Factor Authentication (MFA), Conditional Access policies, and single sign-on (SSO) integration with corporate identity providers.',
            'Data Classification: Applying sensitivity labels and preventing employees from uploading regulated data (e.g., PII, HIPAA) to unauthorized SaaS tools.',
            'Data Loss Prevention (DLP): Auditing public sharing links and third-party OAuth app permissions granted by end users.',
            'Retention & Backup: While SaaS vendors guarantee infrastructure availability, accidental or malicious user file deletions often require tenant-managed backup solutions.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Access Security Brokers (CASBs) and identity governance systems allow enterprises to monitor, enforce security policies, and detect data exfiltration across all corporate SaaS applications.',
        },
      ],
    },
  ],
  visualization: serviceModelLayersScene,
  knowledgeCheck: [
    {
      id: 'saas-responsibility-check',
      type: 'single-choice',
      prompt: 'In a Software as a Service (SaaS) collaboration suite like Microsoft 365 or Google Workspace, who is responsible for enforcing Multi-Factor Authentication (MFA) on user accounts?',
      difficulty: 'beginner',
      learningObjective: 'Identify enterprise security obligations in SaaS: identity access management, data governance, and tenant configuration',
      options: [
        {
          id: 'a',
          label: 'The cloud provider automatically enforces and mandates MFA without administrator intervention.',
          correct: false,
          explanation: 'Cloud providers offer MFA capabilities, but tenant administrators must configure and enforce authentication policies.',
        },
        {
          id: 'b',
          label: 'The customer organization’s security and IT administrators.',
          correct: true,
          explanation: 'Identity and access management remains the customer’s responsibility in SaaS; configuring MFA, conditional access, and password policies belongs to the customer.',
        },
        {
          id: 'c',
          label: 'The regional internet service provider (ISP).',
          correct: false,
          explanation: 'ISPs route IP packets and have no visibility into SaaS identity and authentication systems.',
        },
        {
          id: 'd',
          label: 'Hardware vendors manufacturing client laptops.',
          correct: false,
          explanation: 'Hardware device manufacturers do not manage organizational SaaS user authentication policies.',
        },
      ],
    },
  ],
};

const serviceModelsComparison: LessonBody = {
  learningObjectives: [
    'Compare service models across Azure and AWS across compute, database, and storage categories',
    'Map real-world services to IaaS, PaaS, and Serverless equivalents',
    'Apply an architectural decision matrix to select the optimal model for new and migrating workloads',
  ],
  analogy:
    'Think of cloud service selection like dining: IaaS is buying groceries and cooking at home (complete recipe control, you wash all dishes). PaaS is ordering takeout from a gourmet restaurant (you choose the dish, the kitchen prepares and cooks it, you eat and throw away containers). SaaS is dining at an all-inclusive banquet (everything is cooked, served, and cleaned up for you; you just pick what goes on your plate).',
  sections: [
    {
      heading: 'Mapping Azure and AWS Services by Model',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Category', 'IaaS', 'PaaS / Container PaaS', 'Serverless / SaaS'],
          rows: [
            ['General Compute', 'Azure VMs / AWS EC2', 'Azure App Service / AWS Elastic Beanstalk', 'Azure Functions / AWS Lambda'],
            ['Container Orchestration', 'Self-managed Kubernetes on VMs', 'Azure AKS / AWS EKS (Managed Control Plane)', 'Azure Container Apps / AWS Fargate (Serverless Containers)'],
            ['Relational Database', 'SQL Server / PostgreSQL on VM', 'Azure SQL Managed Instance / Amazon RDS', 'Azure SQL Database Serverless / Amazon Aurora Serverless'],
            ['NoSQL / Analytical Data', 'Self-managed MongoDB / Cassandra on VM', 'Azure Cosmos DB / Amazon DynamoDB (Managed PaaS & Serverless)', 'Snowflake / BigQuery (Managed Cloud Data Platforms)'],
            ['File Storage', 'Self-managed Samba / NFS server on VM', 'Azure Files / Amazon EFS', 'SharePoint / Google Drive (SaaS)'],
          ],
        },
        {
          type: 'paragraph',
          text: 'Cloud providers increasingly offer services along a continuous spectrum rather than rigid buckets. Managed Kubernetes (AKS, EKS) provides a PaaS control plane combined with IaaS or serverless worker nodes.',
        },
      ],
    },
    {
      heading: 'Architectural Selection Framework',
      blocks: [
        {
          type: 'paragraph',
          text: 'When choosing an abstraction layer for a workload, follow an "abstraction-first" evaluation hierarchy:',
        },
        {
          type: 'list',
          items: [
            '1. Evaluate SaaS: Does an existing, compliant SaaS offering already solve this business problem (e.g., auth, CRM, email delivery)? If yes, adopt SaaS and avoid building custom software.',
            '2. Evaluate Serverless / PaaS: Can the custom workload run on managed runtimes or containers? If yes, adopt PaaS/Serverless to eliminate OS patching, capacity management, and low-level networking.',
            '3. Fallback to IaaS: Choose IaaS only when strict architectural constraints demand it — such as legacy OS versions, specialized kernel extensions, proprietary hardware drivers, or non-standard protocols.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Starting at the highest practical level of abstraction maximizes developer velocity and minimizes long-term operational maintenance costs.',
        },
      ],
    },
  ],
  visualization: serviceModelLayersScene,
  activityRefs: [
    {
      kind: 'practice',
      id: 'cloud-practice-matching-service-models',
      title: 'Classify Azure and AWS Services by Abstraction Model',
    },
  ],
  knowledgeCheck: [
    {
      id: 'service-models-migration-decision',
      type: 'scenario',
      prompt: 'A company plans to migrate their customized e-commerce backend written in standard Node.js with a PostgreSQL database to the cloud. They want automated OS patching, automated daily backups, and horizontal auto-scaling, but have a lean operations team with no dedicated Linux sysadmins. Which architecture best matches their requirements?',
      difficulty: 'intermediate',
      learningObjective: 'Apply an architectural decision matrix to select the optimal model for new and migrating workloads',
      options: [
        {
          id: 'a',
          label: 'Deploy Node.js and PostgreSQL onto self-managed IaaS Virtual Machines (Azure VMs / AWS EC2).',
          correct: false,
          explanation: 'Self-managed VMs require dedicated Linux sysadmins to configure OS patching, clustering, and manual backup cron jobs.',
        },
        {
          id: 'b',
          label: 'Use PaaS services: Azure App Service or AWS Elastic Beanstalk for the Node.js API, combined with Azure Database for PostgreSQL or Amazon RDS.',
          correct: true,
          explanation: 'PaaS web hosting and managed database services handle OS patching, automated storage backups, point-in-time restore, and auto-scaling without requiring dedicated infrastructure administrators.',
        },
        {
          id: 'c',
          label: 'Purchase an on-premises blade chassis and colocated datacenter cage.',
          correct: false,
          explanation: 'On-premises infrastructure maximizes operational overhead and requires extensive physical datacenter staff.',
        },
        {
          id: 'd',
          label: 'Adopt SaaS office productivity software for the e-commerce backend.',
          correct: false,
          explanation: 'Office productivity suites cannot host custom e-commerce code and custom database schemas.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'iaas-infrastructure-as-a-service': iaasLesson,
    'paas-platform-as-a-service': paasLesson,
    'saas-software-as-a-service': saasLesson,
    'service-models-comparison': serviceModelsComparison,
  },
  labs: {},
  simulations: {},
};
