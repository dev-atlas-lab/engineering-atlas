// Networking Fundamentals domain metadata — eager, metadata-only. Never import
// concept content modules from here; those load per concept through
// ./domain-loaders.ts via src/content/loaders.ts (ADR-007).
import type { Domain } from '../types';
import { understandingComputerNetworks } from './understanding-computer-networks';
import { networkAddressing } from './network-addressing';
import { howDevicesCommunicate } from './how-devices-communicate';
import { osiAndTcpIpModels } from './osi-and-tcp-ip-models';
import { transportLayerTcpUdp } from './transport-layer-tcp-udp';
import { applicationNetworking } from './application-networking';
import { networkSecurityFundamentals } from './network-security-fundamentals';
import { networkTroubleshooting } from './network-troubleshooting';
import { cloudNetworkingFundamentals } from './cloud-networking-fundamentals';
import { containerAndKubernetesNetworking } from './container-and-kubernetes-networking';

export const networkingFundamentals: Domain = {
  id: 'networking-fundamentals',
  title: 'Networking Fundamentals — From Zero to Cloud',
  description:
    'How modern computer networks work from physical links, MAC/IP/CIDR addressing, Ethernet switching, ARP, and hop-by-hop routing through the OSI & TCP/IP stack, TCP/UDP sockets, DNS, HTTP/TLS, firewalls, NAT, CLI packet troubleshooting, Azure VNet / AWS VPC cloud topologies, and Docker / Kubernetes container networking.',
  categories: [
    understandingComputerNetworks,
    networkAddressing,
    howDevicesCommunicate,
    osiAndTcpIpModels,
    transportLayerTcpUdp,
    applicationNetworking,
    networkSecurityFundamentals,
    networkTroubleshooting,
    cloudNetworkingFundamentals,
    containerAndKubernetesNetworking,
  ],
};
