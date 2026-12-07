import type { Category } from '../../types';
import {
  cloudConnectivitySecurityAndReferenceArchitectures,
  cloudVnetsVpcsSubnetsAndRouting,
} from './meta';

export const cloudNetworkingFundamentals: Category = {
  id: 'cloud-networking-fundamentals',
  title: 'Cloud Networking Fundamentals',
  description:
    'Mapping classical IP, CIDR, routing, NAT, and firewall fundamentals onto Azure Virtual Networks and AWS VPCs — including AZ scoping, gateways, private connectivity, and five production reference architectures.',
  concepts: [
    cloudVnetsVpcsSubnetsAndRouting,
    cloudConnectivitySecurityAndReferenceArchitectures,
  ],
};
