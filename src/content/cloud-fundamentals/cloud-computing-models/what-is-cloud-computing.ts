import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import { sharedResponsibilitySimulation } from './shared-responsibility-model';
import { renderSharedResponsibilityState } from './shared-responsibility-view';

const definitionAndEconomics: LessonBody = {
  learningObjectives: [
    'Define the five essential characteristics of cloud computing per NIST SP 800-145',
    'Contrast on-premises Capital Expenditure (Capex) with cloud Operational Expenditure (Opex)',
    'Explain multi-tenancy, resource pooling, and hyper-scale economies of scale',
    'Calculate and evaluate Total Cost of Ownership (TCO) beyond simple server costs',
  ],
  analogy:
    'Buying on-premises servers is like building your own power generator and water treatment plant for a factory — you pay massive upfront costs, must build for peak load, and handle maintenance yourself. Cloud computing is plugging into the electrical grid: you pay for kilowatt-hours consumed, capacity scales instantly with demand, and the utility absorbs infrastructure lifecycle upgrades.',
  sections: [
    {
      heading: 'The Five Essential Characteristics of Cloud Computing',
      blocks: [
        {
          type: 'paragraph',
          text: 'The National Institute of Standards and Technology (NIST SP 800-145) defines cloud computing as a model for enabling ubiquitous, convenient, on-demand network access to a shared pool of configurable computing resources that can be rapidly provisioned and released with minimal management effort.',
        },
        {
          type: 'list',
          items: [
            'On-Demand Self-Service: Consumers provision computing capabilities (server time, storage, network) automatically without requiring human interaction with the service provider.',
            'Broad Network Access: Capabilities are available over the network and accessed through standard mechanisms (HTTP REST APIs, CLI, SDKs) across heterogeneous client platforms.',
            'Resource Pooling: The provider’s computing resources are pooled to serve multiple consumers using a multi-tenant model, with physical and virtual resources dynamically assigned and reassigned according to consumer demand.',
            'Rapid Elasticity: Capabilities can be elastically provisioned and released, in some cases automatically, to scale outward and inward commensurate with demand.',
            'Measured Service: Cloud systems automatically control and optimize resource use by leveraging a metering capability at some level of abstraction appropriate to the type of service (e.g., storage, processing, bandwidth, active user accounts).',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Resource pooling relies on virtualization and software-defined isolation to safely place workloads from competing enterprises onto the same underlying physical server hardware without data leakage.',
        },
      ],
    },
    {
      heading: 'Cloud Economics: Capex vs. Opex',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Dimension', 'On-Premises (Capex)', 'Public Cloud (Opex)'],
          rows: [
            ['Upfront Investment', 'High upfront capital expenses (servers, storage, racks, HVAC, real estate)', 'Zero upfront infrastructure investment; pay-as-you-go operational expense'],
            ['Capacity Planning', 'Sized for peak anticipated capacity (often idle 70-80% of the time)', 'Dynamic scaling matched exactly to actual workload consumption'],
            ['Depreciation & Accounting', 'Capital assets depreciated over 3–5 year accounting cycles', 'Deducted as operational business expense in the billing month incurred'],
            ['Procurement Velocity', 'Months for hardware ordering, delivery, racking, and qualification', 'Seconds to minutes via declarative Infrastructure as Code or API calls'],
            ['Decommissioning Cost', 'Disposal, asset retirement, and residual write-downs', 'Immediate termination with zero ongoing cost'],
          ],
        },
        {
          type: 'paragraph',
          text: 'By transforming high fixed capital costs into variable operating costs, organizations reduce the financial risk of new initiatives. If a new application fails, it can be terminated immediately without stranded hardware investments.',
        },
      ],
    },
    {
      heading: 'Total Cost of Ownership (TCO) and Economies of Scale',
      blocks: [
        {
          type: 'paragraph',
          text: 'A common mistake when evaluating cloud migration is comparing only the hourly rate of a virtual machine against the purchase invoice of a physical server. A rigorous Total Cost of Ownership (TCO) calculation encompasses the entire operational lifecycle:',
        },
        {
          type: 'list',
          items: [
            'Direct Hardware: Servers, top-of-rack switches, SAN storage arrays, and network cabling.',
            'Facility Costs: Datacenter floor space leasing, electrical power feeds, redundant generators, UPS battery systems, and precision cooling (HVAC).',
            'Operational Personnel: Systems administrators, datacenter facilities engineers, network technicians, and physical security guards.',
            'Software Licensing: Hypervisor virtualization licenses, OS licenses, backup agents, and hardware monitoring tools.',
            'Opportunity Cost: Engineering time spent patching firmware and replacing failed hard drives instead of shipping product features.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Hyperscalers (Azure, AWS, Google Cloud) achieve economies of scale impossible for individual enterprises. They design custom low-power silicon, buy hardware in bulk millions of units, negotiate multi-gigawatt utility contracts, and automate datacenter operations to achieve unmatched cost efficiencies.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'cloud-essentials-nist',
      type: 'scenario',
      prompt: 'An enterprise IT team sets up virtual machines in their private datacenter. However, developers still must submit Jira tickets and wait 5 days for manual IT approval and network assignment before an instance is provisioned. Which essential cloud characteristic is violated?',
      difficulty: 'beginner',
      learningObjective: 'Define the five essential characteristics of cloud computing per NIST SP 800-145',
      options: [
        {
          id: 'a',
          label: 'On-demand self-service',
          correct: true,
          explanation: 'On-demand self-service requires that users can provision compute resources unilaterally without human intervention from the provider or system administrators.',
        },
        {
          id: 'b',
          label: 'Resource pooling',
          correct: false,
          explanation: 'Resource pooling relates to multi-tenant hardware sharing, which virtual machines in a datacenter can still perform even if provisioning requires manual tickets.',
        },
        {
          id: 'c',
          label: 'Broad network access',
          correct: false,
          explanation: 'Broad network access means capabilities are accessible over standard network protocols, not how fast requests are approved.',
        },
        {
          id: 'd',
          label: 'Rapid elasticity',
          correct: false,
          explanation: 'While manual ticket delays prevent rapid elasticity, the root failure of requiring human approval for basic resource provisioning specifically violates on-demand self-service.',
        },
      ],
    },
    {
      id: 'cloud-economics-capex-opex',
      type: 'single-choice',
      prompt: 'How does the shift from Capex to Opex primarily alter an organization’s financial risk profile when launching experimental projects?',
      difficulty: 'intermediate',
      learningObjective: 'Contrast on-premises Capital Expenditure (Capex) with cloud Operational Expenditure (Opex)',
      options: [
        {
          id: 'a',
          label: 'It eliminates software bugs by offloading quality assurance to the cloud provider.',
          correct: false,
          explanation: 'Cloud providers manage infrastructure, not the quality or correctness of customer software code.',
        },
        {
          id: 'b',
          label: 'It lowers financial downside because failed experiments can be terminated immediately without stranded capital assets.',
          correct: true,
          explanation: 'In an Opex model, you pay only for consumed runtime. If an experiment yields poor business results, shutting it down immediately stops all ongoing expenses, avoiding costly stranded physical hardware.',
        },
        {
          id: 'c',
          label: 'It guarantees that cloud running costs will always be lower than on-premises running costs under 100% steady-state utilization.',
          correct: false,
          explanation: 'Under predictable 100% steady-state 24/7 utilization over 5 years, unmanaged cloud resources can actually cost more than owned hardware if cost optimization is ignored.',
        },
        {
          id: 'd',
          label: 'It shifts all regulatory and compliance liabilities directly to the cloud provider.',
          correct: false,
          explanation: 'Compliance remains a shared responsibility; the customer always retains liability for their data and regulatory obligations.',
        },
      ],
    },
  ],
};

const sharedResponsibility: LessonBody = {
  learningObjectives: [
    'Articulate the core boundary of the Shared Responsibility Model across all cloud architectures',
    'Identify customer vs. cloud provider responsibilities in IaaS, PaaS, and SaaS',
    'Recognize that customer data, identity, and access configuration remain the customer’s responsibility in every model',
    'Analyze security incident post-mortems through the lens of shared responsibility',
  ],
  analogy:
    'Think of shared responsibility like home occupancy: renting an unfurnished house (IaaS) means the landlord maintains the building structure, roof, and plumbing, while you bring all furniture, lock the doors, and set up your alarm system. Staying in an extended-stay hotel (PaaS) means utilities, bed, and cleaning are provided, but you must still secure your room key and personal valuables. Living in an all-inclusive serviced suite (SaaS) means everything is maintained for you, but you remain strictly responsible for whom you invite inside and what personal items you leave on the table.',
  sections: [
    {
      heading: 'The Foundational Rule: "Security OF the Cloud" vs. "Security IN the Cloud"',
      blocks: [
        {
          type: 'paragraph',
          text: 'AWS and Microsoft Azure both describe the shared responsibility model using a fundamental distinction: the cloud provider is responsible for the "Security OF the Cloud", while the customer is responsible for the "Security IN the Cloud".',
        },
        {
          type: 'list',
          items: [
            'Security OF the Cloud (Provider): Protecting the physical infrastructure that runs all of the services offered in the cloud. This includes physical datacenter security, power, environmental controls, hardware lifecycle, host hypervisors, and core networking backbone.',
            'Security IN the Cloud (Customer): The security measures that the customer chooses and implements based on the cloud service model they consume. This includes guest operating systems, firewall rules, network ACLs, patch management, application code, identity management, and data encryption.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'In every cloud service model — without exception — customer data classification, access management (IAM), identity credentials, and client endpoint security remain 100% the customer’s responsibility.',
        },
      ],
    },
    {
      heading: 'How Responsibility Shifts Across Service Models',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Architectural Layer', 'On-Premises', 'IaaS (e.g., VMs)', 'PaaS (e.g., App Service)', 'SaaS (e.g., M365)'],
          rows: [
            ['Data & Information', 'Customer', 'Customer', 'Customer', 'Customer'],
            ['Identity & Access (IAM)', 'Customer', 'Customer', 'Customer', 'Customer'],
            ['Applications', 'Customer', 'Customer', 'Customer', 'Provider / Shared'],
            ['Runtime & Middleware', 'Customer', 'Customer', 'Provider', 'Provider'],
            ['Operating System (Guest)', 'Customer', 'Customer', 'Provider', 'Provider'],
            ['Virtualization / Hypervisor', 'Customer', 'Provider', 'Provider', 'Provider'],
            ['Physical Network & Hardware', 'Customer', 'Provider', 'Provider', 'Provider'],
            ['Physical Datacenter Security', 'Customer', 'Provider', 'Provider', 'Provider'],
          ],
        },
        {
          type: 'paragraph',
          text: 'When moving from IaaS to PaaS, the responsibility for guest operating system patching, runtime maintenance, and underlying network configuration shifts from the customer to the cloud provider. This dramatically reduces operational overhead for engineering teams.',
        },
      ],
    },
    {
      heading: 'Common Misconceptions in Cloud Security Incidents',
      blocks: [
        {
          type: 'paragraph',
          text: 'Industry analyses consistently attribute the vast majority of cloud security incidents to customer-side misconfigurations, over-privileged access, and mistaken assumptions about cloud provider responsibilities.',
        },
        {
          type: 'list',
          items: [
            'Misconception 1: "The cloud provider backs up my virtual machine data automatically." False. In IaaS, the provider ensures disk hardware availability, but data backup, snapshot schedules, and disaster recovery replication are the customer’s operational duty.',
            'Misconception 2: "Because I use PaaS, my database is immune to SQL injection and data theft." False. While the provider patches the database engine and OS, application code vulnerabilities and table access rights belong entirely to the tenant.',
            'Misconception 3: "SaaS accounts are fully protected by Microsoft or Google." False. SaaS providers guarantee service uptime and multitenant isolation, but if an employee leaks their credentials without multi-factor authentication (MFA), the tenant is breached.',
          ],
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'shared-responsibility-iaas-patching',
      type: 'scenario',
      prompt: 'A company runs their core production web application on AWS EC2 instances and Azure Virtual Machines. A critical zero-day remote code execution vulnerability is discovered in the Linux kernel installed on those instances. Who is responsible for applying the kernel patch?',
      difficulty: 'intermediate',
      learningObjective: 'Identify customer vs. cloud provider responsibilities in IaaS, PaaS, and SaaS',
      options: [
        {
          id: 'a',
          label: 'The cloud provider, because hypervisor and OS maintenance is always an infrastructure duty.',
          correct: false,
          explanation: 'In IaaS, the cloud provider manages the physical host and hypervisor, but the guest operating system is exclusively controlled and managed by the customer.',
        },
        {
          id: 'b',
          label: 'The customer, because in IaaS the guest operating system maintenance and patching belongs to the tenant.',
          correct: true,
          explanation: 'In Infrastructure as a Service (IaaS), virtual machines provide full OS-level control to the tenant. Consequently, guest OS security patching, kernel upgrades, and antivirus tools are 100% the customer’s responsibility.',
        },
        {
          id: 'c',
          label: 'It is a 50/50 split where the provider patches memory management while the customer patches user accounts.',
          correct: false,
          explanation: 'Guest OS kernel patching is not split; the tenant has full root control and must execute or automate OS updates.',
        },
        {
          id: 'd',
          label: 'Neither, because cloud firewalls automatically intercept all kernel-level exploits.',
          correct: false,
          explanation: 'Network security firewalls cannot prevent all application-level or authenticated zero-day exploits targeting vulnerable operating system kernels.',
        },
      ],
    },
    {
      id: 'shared-responsibility-universal-customer',
      type: 'multi-select',
      prompt: 'Which of the following responsibilities ALWAYS remain the customer’s responsibility, regardless of whether they consume IaaS, PaaS, or SaaS? (Select all that apply)',
      difficulty: 'intermediate',
      learningObjective: 'Recognize that customer data, identity, and access configuration remain the customer’s responsibility in every model',
      options: [
        {
          id: 'a',
          label: 'Customer data classification, protection, and encryption policies',
          correct: true,
          explanation: 'Customer data and information assets remain under the sole ownership and governance of the tenant across all cloud models.',
        },
        {
          id: 'b',
          label: 'User identity, credential management, and role-based access authorization',
          correct: true,
          explanation: 'Who has access to what resources (IAM, passwords, API tokens, MFA) is always governed by the customer.',
        },
        {
          id: 'c',
          label: 'Physical security of server racks and biometric datacenter entry controls',
          correct: false,
          explanation: 'Physical datacenter security is always the provider’s responsibility in public cloud.',
        },
        {
          id: 'd',
          label: 'Client endpoint devices (laptops, mobile phones) used to access cloud services',
          correct: true,
          explanation: 'The security posture of client devices connecting to cloud environments is always managed by the customer organization.',
        },
      ],
    },
  ],
};

const cloudEconomicsComparison: LessonBody = {
  learningObjectives: [
    'Compare pricing models across Azure and AWS (On-Demand, Reserved, Savings Plans, Spot)',
    'Evaluate commitment-based discounts and calculate break-even trade-offs',
    'Understand cost governance, tagging strategies, and budget anomaly detection',
    'Compare Azure Cost Management with AWS Cost Explorer',
  ],
  analogy:
    'Cloud purchasing options mirror hotel booking options: On-Demand is booking a room night-by-night at the standard rack rate (maximum flexibility, highest price). Reserved Instances and Savings Plans are signing a 1-year or 3-year lease contract (30–72% discount in exchange for guaranteed payment). Spot Instances are standby airline tickets: you fly for an 80–90% discount, but if a full-fare passenger arrives, you get bumped with two minutes notice.',
  sections: [
    {
      heading: 'Cloud Pricing Models and Discount Structures',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Pricing Tier', 'Flexibility', 'Typical Discount', 'Ideal Workloads'],
          rows: [
            ['On-Demand / Pay-As-You-Go', 'Maximum (hourly/per-second billing, cancel anytime)', '0% (baseline catalog rate)', 'Unpredictable, spiky, or short-lived experimental workloads'],
            ['Reserved Instances (RI)', '1 or 3-year term commitment to specific instance families/regions', '30% – 60% discount', 'Predictable, steady-state baselines (databases, core production VMs)'],
            ['Savings Plans / Compute Savings', '1 or 3-year commitment to hourly spend ($/hr) across compute', '30% – 66% discount', 'Dynamic fleets evolving across instance families, containers, and serverless'],
            ['Spot Instances / Azure Spot VMs', 'Zero commitment; provider can reclaim capacity with short notice', '70% – 90% discount', 'Fault-tolerant, stateless batch jobs, CI/CD runners, rendering, big data'],
          ],
        },
        {
          type: 'paragraph',
          text: 'Modern cloud cost engineering (FinOps) combines these tiers into a balanced portfolio: Spot instances handle burstable batch processing, Reserved/Savings commitments cover predictable baseline capacity, and On-Demand absorbs unexpected demand spikes.',
        },
      ],
    },
    {
      heading: 'Azure vs. AWS Economics & Cost Management Tooling',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Feature', 'Microsoft Azure', 'Amazon Web Services (AWS)'],
          rows: [
            ['Commitment Vehicle', 'Azure Reservations & Azure Savings Plans', 'AWS Reserved Instances & AWS Compute Savings Plans'],
            ['Licensing Portability', 'Azure Hybrid Benefit (bring existing Windows Server/SQL Server licenses)', 'Bring Your Own License (BYOL) / AWS License Manager'],
            ['Core Cost Tooling', 'Microsoft Cost Management (native, free for Azure resources)', 'AWS Cost Explorer, AWS Budgets, Cost and Usage Report (CUR)'],
            ['Ephemeral Compute', 'Azure Spot Virtual Machines (30-second eviction notice via event)', 'Amazon EC2 Spot Instances (2-minute warning via EventBridge / metadata)'],
            ['Cost Allocation Tags', 'Resource Tags (key-value pairs, inherited via Azure Policy)', 'Cost Allocation Tags (must be activated in Billing Console)'],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Azure Hybrid Benefit provides substantial discounts (up to 40-85% when combined with reservations) for enterprises with existing Software Assurance contracts for Windows Server and SQL Server, making Azure highly cost-effective for Microsoft-centric legacy migrations.',
        },
      ],
    },
    {
      heading: 'Best Practices for Cloud Financial Operations (FinOps)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Cost optimization is a continuous cultural practice rather than a one-time project. Key operational disciplines include:',
        },
        {
          type: 'list',
          items: [
            'Mandatory Tagging: Enforce tags for Environment (prod/dev), Owner, CostCenter, and Project via Azure Policy or AWS Service Control Policies.',
            'Rightsizing: Routinely inspect CPU, RAM, and IOPS metrics to downscale oversized virtual machines before purchasing long-term reservations.',
            'Automated Cleanup: Implement scheduled automation to stop development and staging environments outside of business hours.',
            'Budget Alerts: Configure budget alerts at 50%, 80%, and 100% of forecasted monthly spend to detect runaway resources before billing month-end.',
          ],
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'cloud-economics-spot-workload',
      type: 'scenario',
      prompt: 'A machine learning data team processes petabytes of asynchronous video frames every evening. If an individual worker node is terminated mid-job, the queue manager automatically re-queues the uncompleted frame to another node. Which pricing model delivers the highest cost reduction for this workload?',
      difficulty: 'intermediate',
      learningObjective: 'Compare pricing models across Azure and AWS (On-Demand, Reserved, Savings Plans, Spot)',
      options: [
        {
          id: 'a',
          label: 'On-Demand instances, because they never get terminated unexpectedly.',
          correct: false,
          explanation: 'On-Demand provides stability but charges maximum catalog pricing, which is wasteful for fault-tolerant batch workloads.',
        },
        {
          id: 'b',
          label: 'Spot instances (Azure Spot VMs / AWS Spot Instances), because the workload is stateless and fault-tolerant, allowing 70-90% savings.',
          correct: true,
          explanation: 'Spot instances (Azure Spot VMs / AWS Spot) offer massive 70-90% discounts specifically intended for workloads that can tolerate unexpected interruptions and re-queue failed tasks.',
        },
        {
          id: 'c',
          label: '3-year all-upfront Reserved Instances, to eliminate any possibility of eviction.',
          correct: false,
          explanation: 'While RIs provide discounts, committing upfront for 3 years locks capital and costs significantly more than Spot instances for nightly intermittent batch jobs.',
        },
        {
          id: 'd',
          label: 'Serverless functions exclusively, regardless of duration or network limits.',
          correct: false,
          explanation: 'Long-running multi-hour batch video processing often exceeds serverless execution timeout limits (e.g., 15 minutes) and can be significantly more expensive than batch compute clusters.',
        },
      ],
    },
    {
      id: 'cloud-economics-azure-hybrid-benefit',
      type: 'single-choice',
      prompt: 'What unique cost optimization mechanism does Microsoft Azure offer for enterprises migrating existing on-premises Windows Server and SQL Server licenses with Software Assurance?',
      difficulty: 'beginner',
      learningObjective: 'Compare Azure Cost Management with AWS Cost Explorer',
      options: [
        {
          id: 'a',
          label: 'Azure Hybrid Benefit',
          correct: true,
          explanation: 'Azure Hybrid Benefit allows organizations to use their existing on-premises Windows Server and SQL Server licenses with active Software Assurance in Azure, paying only base compute rates.',
        },
        {
          id: 'b',
          label: 'AWS License Manager Discount',
          correct: false,
          explanation: 'AWS License Manager is an AWS governance service, not Microsoft’s licensing portability benefit.',
        },
        {
          id: 'c',
          label: 'Azure Free Tier Credits',
          correct: false,
          explanation: 'Azure Free Tier provides a one-time trial credit and limited free services for 12 months, not enterprise license portability.',
        },
        {
          id: 'd',
          label: 'ExpressRoute Direct Rebate',
          correct: false,
          explanation: 'ExpressRoute is a dedicated network connectivity service, not a software licensing discount.',
        },
      ],
    },
  ],
};

const sharedResponsibilityLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '20 minutes',
  description:
    'Explore how operational and security responsibilities shift across On-Premises, IaaS, PaaS, and SaaS across physical, hypervisor, OS, runtime, and data layers.',
  learningObjectives: [
    'Observe the shift in operational ownership from On-Premises to SaaS across 8 architectural layers',
    'Examine real-world incident scenarios to determine remediation accountability',
    'Understand why customer data and access policies always remain the tenant’s responsibility',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'shared-responsibility-principles',
      label: 'The Shared Responsibility Model',
      description: 'Understanding who manages what in the cloud.',
    },
  ],
  content: {
    simulationId: sharedResponsibilitySimulation.id,
    instructions: [
      {
        id: 'step-iaas',
        label: '1. Inspect IaaS',
        description:
          'Select Infrastructure as a Service (IaaS) to observe that physical hardware and hypervisor belong to the provider, while guest OS, runtime, and app belong to the customer.',
      },
      {
        id: 'step-paas',
        label: '2. Inspect PaaS',
        description:
          'Select Platform as a Service (PaaS) to observe that guest OS and runtime maintenance shift to the cloud provider.',
      },
      {
        id: 'step-scenario',
        label: '3. Simulate Incidents',
        description:
          'Select simulated incident scenarios (such as an OS kernel vulnerability or physical power outage) to see which party is contractually obligated to remediate the failure.',
      },
    ],
    parameters: [],
    validationRules: [
      {
        id: 'rule-inspect-iaas',
        label: 'Observed IaaS boundaries',
        check: (state) => (state as unknown as { selectedModel: string }).selectedModel === 'iaas',
      },
      {
        id: 'rule-inspect-paas',
        label: 'Observed PaaS boundaries',
        check: (state) => (state as unknown as { selectedModel: string }).selectedModel === 'paas',
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'cloud-computing-definition-and-economics': definitionAndEconomics,
    'shared-responsibility-principles': sharedResponsibility,
    'cloud-economics-azure-aws': cloudEconomicsComparison,
  },
  labs: {
    'shared-responsibility-matrix-lab': sharedResponsibilityLab,
  },
  simulations: {
    'shared-responsibility-matrix-lab': bindSimulation(
      sharedResponsibilitySimulation,
      renderSharedResponsibilityState,
    ),
  },
};
