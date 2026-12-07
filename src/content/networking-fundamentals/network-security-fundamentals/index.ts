import type { Category } from '../../types';
import {
  firewallsStatefulFilteringAndNacls,
  natPatAndNetworkSegmentation,
} from './meta';

export const networkSecurityFundamentals: Category = {
  id: 'network-security-fundamentals',
  title: 'Network Security Fundamentals',
  description:
    'Packet filtering, stateful connection tracking vs. stateless Network ACLs, least-privilege firewall design, NAT/PAT translation mechanics, encrypted VPN tunnels, DMZ segmentation, and Zero Trust networking.',
  concepts: [firewallsStatefulFilteringAndNacls, natPatAndNetworkSegmentation],
};
