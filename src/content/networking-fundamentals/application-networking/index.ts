import type { Category } from '../../types';
import {
  dnsAndDhcpFundamentals,
  httpHttpsTlsAndWebsockets,
  proxiesLoadBalancersAndCdns,
} from './meta';

export const applicationNetworking: Category = {
  id: 'application-networking',
  title: 'Application Networking',
  description:
    'Core Layer 7 protocols and infrastructure components every engineer relies on daily — DNS hierarchy and TTL caching, DHCP DORA host bootstrapping, HTTP/1.1–HTTP/3, TLS 1.3 and X.509 PKI, WebSockets, forward/reverse proxies, L4/L7 load balancers, CDNs, and an end-to-end browser request synthesis.',
  concepts: [dnsAndDhcpFundamentals, httpHttpsTlsAndWebsockets, proxiesLoadBalancersAndCdns],
};
