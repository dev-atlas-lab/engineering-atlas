// Eager metadata for Category 9 (Cloud Networking Fundamentals).
// Never import concept body modules, simulations, or React views from here
// (ADR-007 metadata/body split).

import type { ConceptMeta } from '../../types';

export const cloudVnetsVpcsSubnetsAndRouting: ConceptMeta = {
  id: 'cloud-vnets-vpcs-subnets-and-routing',
  title: 'VNets, VPCs, Subnets, and Cloud Routing',
  description:
    'How Azure Virtual Networks and AWS VPCs translate CIDR blocks, subnet boundaries, availability-zone scope, route tables, internet gateways, and NAT gateways into software-defined networks.',
  status: 'available',
  learningObjectives: [
    'Plan non-overlapping CIDR address spaces and account for the 5 reserved IPv4 addresses per subnet in both Azure VNets and AWS VPCs',
    'Contrast regional multi-AZ subnets in Azure VNets with single-Availability-Zone subnets in AWS VPCs and explain how that changes high-availability design',
    'Trace longest-prefix-match route evaluation across system/local routes, custom route tables, AWS Internet Gateways, and Azure outbound paths',
    'Distinguish public subnets, private subnets, instance-level public IPs, and outbound-only NAT Gateways',
  ],
  prerequisites: [
    'subnets-cidr-and-gateways',
    'routers-forwarding-and-hop-by-hop-delivery',
    'nat-pat-and-network-segmentation',
  ],
  relatedConcepts: [
    'subnets-cidr-and-gateways',
    'nat-pat-and-network-segmentation',
    'cloud-connectivity-security-and-reference-architectures',
    'firewalls-stateful-filtering-and-nacls',
    'virtual-networks',
    'subnets-and-routing',
  ],
  estimatedMinutes: 60,
  lessons: [
    {
      id: 'net-cloud-vnets-vpcs-subnets-and-routing',
      title: 'Azure VNets vs. AWS VPCs: Address Spaces, Subnets, and AZ Scope',
      kind: 'concept',
    },
    {
      id: 'net-cloud-route-tables-igw-and-nat-gateway',
      title: 'Route Tables, Internet Gateways, NAT Gateways, and Public vs. Private Subnets',
      kind: 'comparison',
    },
  ],
};

export const cloudConnectivitySecurityAndReferenceArchitectures: ConceptMeta = {
  id: 'cloud-connectivity-security-and-reference-architectures',
  title: 'Cloud Connectivity, Security Controls, and Reference Architectures',
  description:
    'Stateful and stateless cloud network security (NSGs, Security Groups, NACLs), Private Endpoints vs. AWS PrivateLink, non-transitive peering, hybrid VPNs, cloud load balancers, and five core production reference topologies.',
  status: 'available',
  learningObjectives: [
    'Compare stateful Azure NSGs and AWS Security Groups with stateless AWS NACLs and layer them without redundant lockouts',
    'Explain why VNet/VPC peering is strictly non-transitive and when Private Endpoints / AWS PrivateLink replace public PaaS traffic paths',
    'Position Site-to-Site VPN Gateways, Layer 4/Layer 7 cloud load balancers, and Availability Zone boundaries inside resilient topologies',
    'Design and audit five canonical cloud network architectures: public web tier, private backend, isolated database, NAT egress, and private PaaS connectivity',
  ],
  prerequisites: [
    'cloud-vnets-vpcs-subnets-and-routing',
    'proxies-load-balancers-and-cdns',
    'firewalls-stateful-filtering-and-nacls',
  ],
  relatedConcepts: [
    'diagnosing-real-world-network-failures',
    'kubernetes-networking-bridge',
    'connecting-networks',
    'network-security',
    'load-balancing-fundamentals',
  ],
  estimatedMinutes: 65,
  lessons: [
    {
      id: 'net-cloud-connectivity-security-and-reference-architectures',
      title: 'NSGs vs. Security Groups, Private Endpoints, Peering, VPN, and Cloud Load Balancers',
      kind: 'comparison',
    },
    {
      id: 'net-five-cloud-network-architectures',
      title: 'Five Reference Cloud Network Architectures in Production',
      kind: 'practical',
    },
  ],
  labs: [
    {
      id: 'net-sim-cloud-network-topology',
      title: 'Cloud VNet vs. VPC Topology & Reachability Explorer',
      type: 'simulation',
    },
  ],
};
