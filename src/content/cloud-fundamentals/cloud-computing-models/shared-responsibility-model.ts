import type { SimulationDefinition, SimulationParameter } from '../../../engines/simulation/types';

export type ServiceModelType = 'on-premises' | 'iaas' | 'paas' | 'saas';

export type ResponsibilityOwner = 'customer' | 'provider' | 'shared';

export interface ArchitectureLayer {
  id: string;
  name: string;
  description: string;
  ownerByModel: Record<ServiceModelType, ResponsibilityOwner>;
  explanationByModel: Record<ServiceModelType, string>;
}

export const ARCHITECTURE_LAYERS: ArchitectureLayer[] = [
  {
    id: 'physical-datacenter',
    name: 'Physical Datacenter & Hardware',
    description: 'Physical server racks, power generators, cooling systems, perimeter security, and raw networking hardware.',
    ownerByModel: {
      'on-premises': 'customer',
      iaas: 'provider',
      paas: 'provider',
      saas: 'provider',
    },
    explanationByModel: {
      'on-premises': 'You own or lease the building, maintain generators, physical biometric security, and cabling.',
      iaas: 'Hyperscaler cloud engineers maintain physical servers, campus security, and power redundancies.',
      paas: 'Fully abstracted and protected by the cloud provider.',
      saas: 'Fully abstracted and protected by the cloud provider.',
    },
  },
  {
    id: 'virtualization-hypervisor',
    name: 'Virtualization & Hypervisor',
    description: 'Type-1 hypervisors (KVM, Hyper-V, Nitro), host kernel isolation, and multi-tenant resource orchestration.',
    ownerByModel: {
      'on-premises': 'customer',
      iaas: 'provider',
      paas: 'provider',
      saas: 'provider',
    },
    explanationByModel: {
      'on-premises': 'Customer manages hypervisor installations, host CPU microcode patches, and VM scheduler tuning.',
      iaas: 'Cloud provider patches hypervisor vulnerabilities (e.g. Spectre/Meltdown) transparently.',
      paas: 'Managed entirely by the cloud provider.',
      saas: 'Managed entirely by the cloud provider.',
    },
  },
  {
    id: 'operating-system',
    name: 'Operating System & Kernel',
    description: 'Guest OS images, kernel updates, security patching, and system daemon configuration.',
    ownerByModel: {
      'on-premises': 'customer',
      iaas: 'customer',
      paas: 'provider',
      saas: 'provider',
    },
    explanationByModel: {
      'on-premises': 'Customer is responsible for OS licensing, lifecycle upgrades, and security patch automation.',
      iaas: 'Customer chooses the OS (Ubuntu, Windows Server, RHEL) and must apply OS updates and kernel security fixes.',
      paas: 'Provider provisions and automatically patches the underlying Linux/Windows host runtime.',
      saas: 'Provider manages the underlying system entirely.',
    },
  },
  {
    id: 'network-controls',
    name: 'Network Routing & Firewalls',
    description: 'Subnets, route tables, firewall filtering rules, security groups, and ingress/egress access controls.',
    ownerByModel: {
      'on-premises': 'customer',
      iaas: 'shared',
      paas: 'shared',
      saas: 'provider',
    },
    explanationByModel: {
      'on-premises': 'Customer configures physical core switches, BGP routers, and edge firewalls.',
      iaas: 'Provider guarantees SDN physical isolation; customer defines VNet/VPC subnets, route tables, and security groups.',
      paas: 'Provider maintains service gateways; customer configures virtual network integration and IP allowlists.',
      saas: 'Provider protects endpoints with DDoS mitigation and TLS termination.',
    },
  },
  {
    id: 'application-runtime',
    name: 'Runtime & Middleware',
    description: 'Node.js, Python, Java JRE, .NET CLR, web servers (Nginx/Apache), and execution containers.',
    ownerByModel: {
      'on-premises': 'customer',
      iaas: 'customer',
      paas: 'provider',
      saas: 'provider',
    },
    explanationByModel: {
      'on-premises': 'Customer installs, tunes, and upgrades language runtimes and application servers.',
      iaas: 'Customer installs software stacks and manages runtime versions inside the virtual machine.',
      paas: 'Provider manages runtime containers (e.g., Azure App Service runtime or AWS Elastic Beanstalk platform stack).',
      saas: 'Integrated invisibly into the turnkey SaaS software.',
    },
  },
  {
    id: 'application-logic',
    name: 'Application Code & Logic',
    description: 'Business logic, REST API endpoints, algorithms, third-party libraries, and software dependencies.',
    ownerByModel: {
      'on-premises': 'customer',
      iaas: 'customer',
      paas: 'customer',
      saas: 'provider',
    },
    explanationByModel: {
      'on-premises': 'Customer designs, tests, deploys, and debugs all custom application code.',
      iaas: 'Customer writes and deploys their proprietary code and manages software vulnerabilities.',
      paas: 'Customer focuses 100% of development effort on writing business code while the platform runs it.',
      saas: 'Provider authors and continuously updates the software application (e.g., Salesforce, Microsoft 365).',
    },
  },
  {
    id: 'identity-and-access',
    name: 'Identity & Access Management (IAM)',
    description: 'User accounts, passwords, MFA enforcement, service principals, and least-privilege role assignments.',
    ownerByModel: {
      'on-premises': 'customer',
      iaas: 'customer',
      paas: 'customer',
      saas: 'customer',
    },
    explanationByModel: {
      'on-premises': 'Customer manages Active Directory, credential lifecycles, and access policies.',
      iaas: 'Customer configures cloud IAM users, roles, SSH key pairs, and least-privilege policies.',
      paas: 'Customer governs API access, database connection strings, and application authentication tokens.',
      saas: 'Customer creates users, assigns licenses, enforces MFA, and revokes access when employees leave.',
    },
  },
  {
    id: 'customer-data',
    name: 'Customer Data & Content',
    description: 'Databases, object storage records, documents, customer PII, encryption keys, and regulatory classification.',
    ownerByModel: {
      'on-premises': 'customer',
      iaas: 'customer',
      paas: 'customer',
      saas: 'customer',
    },
    explanationByModel: {
      'on-premises': 'Customer protects data at rest, data in transit, retention schedules, and backup integrity.',
      iaas: 'Customer owns, encrypts, backs up, and controls access to all stored data and database files.',
      paas: 'Customer defines database schemas, manages query access, and classifies sensitive business records.',
      saas: 'Customer strictly owns their data, intellectual property, and compliance classification.',
    },
  },
];

export interface IncidentScenario {
  id: string;
  title: string;
  description: string;
  affectedLayerId: string;
  expectedResolution: string;
}

export const INCIDENT_SCENARIOS: IncidentScenario[] = [
  {
    id: 'datacenter-hardware-failure',
    title: 'Physical Server Memory DIMM Failure',
    description: 'An ECC memory stick experiences catastrophic failure inside a server rack.',
    affectedLayerId: 'physical-datacenter',
    expectedResolution: 'In IaaS/PaaS/SaaS, the cloud provider automatically replaces hardware. In On-Premises, your technicians must physically swap the RAM.',
  },
  {
    id: 'os-kernel-vulnerability',
    title: 'Critical Linux Kernel Privilege Escalation (CVE)',
    description: 'A critical vulnerability is disclosed affecting the Linux kernel.',
    affectedLayerId: 'operating-system',
    expectedResolution: 'In IaaS and On-Premises, the customer must test and apply the kernel patch. In PaaS and SaaS, the provider updates the underlying OS platform.',
  },
  {
    id: 'sql-injection-attack',
    title: 'SQL Injection in Public API Parameter',
    description: 'A malicious actor exploits an unescaped SQL parameter in an endpoint.',
    affectedLayerId: 'application-logic',
    expectedResolution: 'In On-Premises, IaaS, and PaaS, the customer wrote the code and must sanitize queries. In SaaS, the vendor fixes application-level bugs.',
  },
  {
    id: 'compromised-credentials',
    title: 'Compromised Employee Password via Phishing',
    description: 'An attacker obtains user credentials to access sensitive cloud storage.',
    affectedLayerId: 'identity-and-access',
    expectedResolution: 'Across ALL models (even SaaS!), the customer is responsible for identity governance, enforcing MFA, and revoking compromised credentials.',
  },
  {
    id: 'accidental-data-deletion',
    title: 'Production Table Accidental Drop',
    description: 'A junior engineer accidentally drops a core production customer table.',
    affectedLayerId: 'customer-data',
    expectedResolution: 'The customer ALWAYS owns their data. Data governance, backup policies, point-in-time recovery, and soft-delete controls remain customer duties.',
  },
];

export interface SharedResponsibilityState {
  selectedModel: ServiceModelType;
  selectedScenarioId: string;
  filterOwner: 'all' | ResponsibilityOwner;
}

export const SHARED_RESPONSIBILITY_PARAMETERS: SimulationParameter[] = [
  {
    key: 'serviceModel',
    label: 'Cloud Service Model',
    type: 'select',
    default: 'iaas',
    options: [
      { label: 'On-Premises (Traditional Datacenter)', value: 'on-premises' },
      { label: 'Infrastructure as a Service (IaaS)', value: 'iaas' },
      { label: 'Platform as a Service (PaaS)', value: 'paas' },
      { label: 'Software as a Service (SaaS)', value: 'saas' },
    ],
    description: 'Select a computing model to observe how operational boundaries shift.',
  },
  {
    key: 'scenario',
    label: 'Simulated Incident Scenario',
    type: 'select',
    default: 'os-kernel-vulnerability',
    options: INCIDENT_SCENARIOS.map((s) => ({ label: s.title, value: s.id })),
    description: 'Test who is responsible for mitigating real-world infrastructure and application failures.',
  },
  {
    key: 'filterOwner',
    label: 'Highlight Responsibility',
    type: 'select',
    default: 'all',
    options: [
      { label: 'Show All Layers', value: 'all' },
      { label: 'Customer Responsibility Only', value: 'customer' },
      { label: 'Provider Responsibility Only', value: 'provider' },
      { label: 'Shared Responsibility Only', value: 'shared' },
    ],
    description: 'Filter layers by the responsible party.',
  },
];

const ALLOWED_MODELS: readonly ServiceModelType[] = ['on-premises', 'iaas', 'paas', 'saas'];
const ALLOWED_FILTERS: readonly ('all' | ResponsibilityOwner)[] = ['all', 'customer', 'provider', 'shared'];
const ALLOWED_SCENARIOS: readonly string[] = INCIDENT_SCENARIOS.map((s) => s.id);

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && allowed.includes(value as T) ? (value as T) : fallback;
}

export const sharedResponsibilitySimulation: SimulationDefinition<SharedResponsibilityState> = {
  id: 'shared-responsibility-simulation',
  title: 'Shared Responsibility Model Explorer',
  description: 'Deterministic inspection of security, operational, and management boundaries across On-Premises, IaaS, PaaS, and SaaS.',
  parameters: SHARED_RESPONSIBILITY_PARAMETERS,
  createInitialState(params): SharedResponsibilityState {
    const selectedModel = pick(params.serviceModel, ALLOWED_MODELS, 'iaas');
    const selectedScenarioId = pick(params.scenario, ALLOWED_SCENARIOS, 'os-kernel-vulnerability');
    const filterOwner = pick(params.filterOwner, ALLOWED_FILTERS, 'all');

    return {
      selectedModel,
      selectedScenarioId,
      filterOwner,
    };
  },
  steps: () => [
    {
      id: 'step-examine-model',
      label: 'Inspect Model Boundaries',
      description: 'Observe operational ownership across all 8 architectural layers.',
      apply(state: SharedResponsibilityState) {
        return { ...state };
      },
    },
    {
      id: 'step-simulate-scenario',
      label: 'Evaluate Incident Response',
      description: 'Derive who must remediate the simulated outage or security incident.',
      apply(state: SharedResponsibilityState) {
        return { ...state };
      },
    },
  ],
};
