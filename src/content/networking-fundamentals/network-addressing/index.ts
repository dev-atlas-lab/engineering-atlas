import type { Category } from '../../types';
import { macIpv4AndIpv6Addressing, subnetsCidrAndGateways } from './meta';

export const networkAddressing: Category = {
  id: 'network-addressing',
  title: 'Network Addressing Fundamentals',
  description:
    'How interfaces are identified on a local link and across routed networks — MAC addresses, IPv4 and IPv6 addressing, CIDR prefixes, subnet masks, and default gateways.',
  concepts: [macIpv4AndIpv6Addressing, subnetsCidrAndGateways],
};
