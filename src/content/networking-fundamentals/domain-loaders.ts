import type { ConceptContentModule } from '../types';

export type ConceptModuleLoader = () => Promise<{ content: ConceptContentModule }>;

// Per-concept lazy loaders for Networking Fundamentals (ADR-007).
// Each entry is a dynamic import so Vite emits one chunk per concept.
export const networkingFundamentalsLoaders: Record<string, ConceptModuleLoader> = {
  // 1. Understanding Computer Networks
  'network-foundations-and-models': () =>
    import('./understanding-computer-networks/network-foundations-and-models'),
  'network-topologies-and-performance': () =>
    import('./understanding-computer-networks/network-topologies-and-performance'),

  // 2. Network Addressing Fundamentals
  'mac-ipv4-and-ipv6-addressing': () =>
    import('./network-addressing/mac-ipv4-and-ipv6-addressing'),
  'subnets-cidr-and-gateways': () =>
    import('./network-addressing/subnets-cidr-and-gateways'),

  // 3. How Devices Communicate
  'ethernet-switches-and-arp': () =>
    import('./how-devices-communicate/ethernet-switches-and-arp'),
  'routers-forwarding-and-hop-by-hop-delivery': () =>
    import('./how-devices-communicate/routers-forwarding-and-hop-by-hop-delivery'),

  // 4. OSI Model and TCP/IP Model
  'why-layered-network-models-exist': () =>
    import('./osi-and-tcp-ip-models/why-layered-network-models-exist'),
  'osi-seven-layers-deep-dive': () =>
    import('./osi-and-tcp-ip-models/osi-seven-layers-deep-dive'),
  'encapsulation-and-decapsulation': () =>
    import('./osi-and-tcp-ip-models/encapsulation-and-decapsulation'),
  'http-https-request-packet-journey': () =>
    import('./osi-and-tcp-ip-models/http-https-request-packet-journey'),
  'osi-troubleshooting-mental-model': () =>
    import('./osi-and-tcp-ip-models/osi-troubleshooting-mental-model'),

  // 5. Transport Layer: TCP and UDP
  'ports-sockets-and-udp': () =>
    import('./transport-layer-tcp-udp/ports-sockets-and-udp'),
  'tcp-connections-and-reliability': () =>
    import('./transport-layer-tcp-udp/tcp-connections-and-reliability'),

  // 6. Application Networking
  'dns-and-dhcp-fundamentals': () =>
    import('./application-networking/dns-and-dhcp-fundamentals'),
  'http-https-tls-and-websockets': () =>
    import('./application-networking/http-https-tls-and-websockets'),
  'proxies-load-balancers-and-cdns': () =>
    import('./application-networking/proxies-load-balancers-and-cdns'),

  // 7. Network Security Fundamentals
  'firewalls-stateful-filtering-and-nacls': () =>
    import('./network-security-fundamentals/firewalls-stateful-filtering-and-nacls'),
  'nat-pat-and-network-segmentation': () =>
    import('./network-security-fundamentals/nat-pat-and-network-segmentation'),

  // 8. Network Troubleshooting for Engineers
  'network-diagnostic-toolkit': () =>
    import('./network-troubleshooting/network-diagnostic-toolkit'),
  'diagnosing-real-world-network-failures': () =>
    import('./network-troubleshooting/diagnosing-real-world-network-failures'),

  // 9. Cloud Networking Fundamentals
  'cloud-vnets-vpcs-subnets-and-routing': () =>
    import('./cloud-networking-fundamentals/cloud-vnets-vpcs-subnets-and-routing'),
  'cloud-connectivity-security-and-reference-architectures': () =>
    import('./cloud-networking-fundamentals/cloud-connectivity-security-and-reference-architectures'),

  // 10. Networking for Containers and Kubernetes
  'docker-and-container-networking': () =>
    import('./container-and-kubernetes-networking/docker-and-container-networking'),
  'kubernetes-networking-bridge': () =>
    import('./container-and-kubernetes-networking/kubernetes-networking-bridge'),
};
