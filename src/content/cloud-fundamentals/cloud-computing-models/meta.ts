// Eager metadata for Cloud Computing Models concepts: ids, titles, status, and
// lesson/lab outlines. Never import concept content modules from here — they load
// per concept through ../domain-loaders.ts (ADR-007).

import type { ConceptMeta } from '../../types';

export const whatIsCloudComputing: ConceptMeta = {
  id: 'what-is-cloud-computing',
  title: 'What Is Cloud Computing?',
  description:
    'The shift from owned, on-premises infrastructure to on-demand computing resources — why it happened, how cloud economics work (Capex vs. Opex), and what the shared responsibility model means for who manages what.',
  status: 'available',
  learningObjectives: [
    'Define the essential characteristics of cloud computing according to industry standards (on-demand self-service, broad network access, resource pooling, rapid elasticity, measured service)',
    'Contrast capital expenditure (Capex) on-premises models with operational expenditure (Opex) cloud pay-as-you-go economics',
    'Explain total cost of ownership (TCO) and economies of scale in multi-tenant hyperscaler datacenters',
    'Navigate the shared responsibility boundary across physical, hypervisor, OS, network, runtime, application, and data layers',
    'Compare Azure and AWS cloud economics, discount structures (Reserved Instances, Savings Plans), and cost management tools',
  ],
  prerequisites: [],
  relatedConcepts: ['cloud-service-models', 'cloud-deployment-models', 'regions-and-availability-zones', 'security-fundamentals'],
  estimatedMinutes: 65,
  lessons: [
    { id: 'cloud-computing-definition-and-economics', title: 'Cloud Computing Essentials and Economics', kind: 'concept' },
    { id: 'shared-responsibility-principles', title: 'The Shared Responsibility Model', kind: 'concept' },
    { id: 'cloud-economics-azure-aws', title: 'Comparison: Azure vs. AWS Cloud Economics and Pricing', kind: 'comparison' },
  ],
  labs: [
    {
      id: 'shared-responsibility-matrix-lab',
      title: 'Shared Responsibility Model Explorer',
      type: 'simulation',
    },
  ],
};

export const cloudServiceModels: ConceptMeta = {
  id: 'cloud-service-models',
  title: 'Cloud Service Models',
  description:
    'IaaS, PaaS, and SaaS — the three fundamental layers of cloud service abstraction, how operational control shifts between tenant and provider, and how to choose the right model.',
  status: 'available',
  learningObjectives: [
    'Distinguish Infrastructure as a Service (IaaS), Platform as a Service (PaaS), and Software as a Service (SaaS)',
    'Explain how operational responsibility, control, and management overhead shift across service models',
    'Analyze trade-offs between customization, speed to market, portability, and ongoing operational maintenance',
    'Map Azure services (Azure VMs, App Service, SQL Database, Microsoft 365) to service models',
    'Map AWS services (Amazon EC2, Elastic Beanstalk, RDS, AWS Lambda) to service models',
    'Evaluate architectural decision criteria when migrating workloads between IaaS, PaaS, and Serverless',
  ],
  prerequisites: ['what-is-cloud-computing'],
  relatedConcepts: ['what-is-cloud-computing', 'virtual-machines', 'containers', 'serverless-functions'],
  estimatedMinutes: 70,
  lessons: [
    { id: 'iaas-infrastructure-as-a-service', title: 'Infrastructure as a Service (IaaS)', kind: 'concept' },
    { id: 'paas-platform-as-a-service', title: 'Platform as a Service (PaaS)', kind: 'concept' },
    { id: 'saas-software-as-a-service', title: 'Software as a Service (SaaS)', kind: 'concept' },
    { id: 'service-models-comparison', title: 'Comparison: Service Models across Azure and AWS', kind: 'comparison' },
  ],
};

export const cloudDeploymentModels: ConceptMeta = {
  id: 'cloud-deployment-models',
  title: 'Cloud Deployment Models',
  description:
    'Public, private, hybrid, and multi-cloud deployment strategies, network interconnects, data sovereignty, and their operational trade-offs.',
  status: 'available',
  learningObjectives: [
    'Define public, private, hybrid, and multi-cloud deployment models with their respective governance profiles',
    'Identify drivers for hybrid architectures including latency, legacy systems, data residency, and compliance regulations',
    'Understand dedicated hybrid interconnects (ExpressRoute, Direct Connect) versus site-to-site VPNs',
    'Explain multi-cloud architectures, vendor lock-in mitigation, and the realities of cross-cloud data transfer costs',
    'Compare hybrid and edge offerings between Microsoft Azure (Azure Arc, Azure Stack) and AWS (AWS Outposts, Direct Connect)',
  ],
  prerequisites: ['what-is-cloud-computing', 'cloud-service-models'],
  relatedConcepts: ['what-is-cloud-computing', 'connecting-networks', 'geographic-redundancy-and-data-residency'],
  estimatedMinutes: 65,
  lessons: [
    { id: 'public-cloud-architecture', title: 'Public Cloud Architecture and Multi-Tenancy', kind: 'concept' },
    { id: 'private-and-community-cloud', title: 'Private Cloud and Dedicated Infrastructure', kind: 'concept' },
    { id: 'hybrid-and-multicloud-strategies', title: 'Hybrid and Multi-Cloud Architectures', kind: 'concept' },
    { id: 'deployment-models-comparison', title: 'Comparison: Azure vs. AWS Hybrid Solutions', kind: 'comparison' },
  ],
};
