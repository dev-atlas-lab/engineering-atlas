import type { ConceptMeta } from '../../types';

export const dockerAndContainerNetworking: ConceptMeta = {
  id: 'docker-and-container-networking',
  title: 'Docker and Container Networking',
  description:
    'How Linux network namespaces (`netns`), virtual Ethernet (`veth`) patch cables, software bridges (`docker0` vs. user-defined bridges), `iptables`/`nftables` DNAT port publishing (`-p`), outbound SNAT masquerading, and Docker’s `127.0.0.11` embedded DNS wire isolated containers together on a single host.',
  status: 'available',
  learningObjectives: [
    'Explain how Linux network namespaces (`netns`) isolate each container’s `lo` (`127.0.0.1`), `eth0`, routing table, and port space — and why `localhost` inside a container reaches ONLY that container',
    'Trace east-west Layer 2 packet flow across `veth` virtual cable pairs and the `docker0` / user-defined Linux bridge, plus north-south `-p hostPort:containerPort` DNAT and outbound `MASQUERADE` SNAT',
    'Contrast the legacy default `docker0` bridge (no automatic name resolution) with user-defined bridge networks and Docker’s embedded DNS server at `127.0.0.11:53`',
    'Compare `bridge`, `host`, `none`, and shared `container:<id>` network modes — connecting shared network namespaces directly to the Kubernetes Pod model',
  ],
  prerequisites: [
    'ethernet-switches-and-arp',
    'nat-pat-and-network-segmentation',
    'ports-sockets-and-udp',
  ],
  relatedConcepts: [
    'kubernetes-networking-bridge',
    'dns-and-dhcp-fundamentals',
    'containers',
  ],
  estimatedMinutes: 55,
  lessons: [
    {
      id: 'net-docker-and-container-networking',
      title: 'Docker Bridge Networking, veth Pairs, and Port Mapping',
      kind: 'concept',
    },
    {
      id: 'net-container-dns-and-network-modes',
      title: 'Container-to-Container DNS and Network Modes',
      kind: 'concept',
    },
  ],
};

export const kubernetesNetworkingBridge: ConceptMeta = {
  id: 'kubernetes-networking-bridge',
  title: 'Kubernetes Networking: Pods, Services, CoreDNS, Ingress, and NetworkPolicy',
  description:
    'How Kubernetes replaces per-host port NAT with a flat, cluster-wide CNI Pod network where every Pod gets a routable IP, stabilizes ephemeral Pod lifecycles behind `ClusterIP` / `NodePort` / `LoadBalancer` Services and CoreDNS, terminates Layer 7 HTTP/TLS at `Ingress` / Gateway proxies, and enforces east-west zero-trust segmentation with `NetworkPolicy`.',
  status: 'available',
  learningObjectives: [
    'Explain why single-host Docker port mapping (`-p`) breaks across multi-node clusters and state the fundamental Kubernetes flat-network invariant: every Pod gets a unique IP and communicates Pod-to-Pod without NAT via CNI plugins',
    'Trace how `Service` virtual IPs (`ClusterIP`, `NodePort`, `LoadBalancer`) use label selectors, `EndpointSlice` readiness, and kernel `iptables` / `IPVS` / `eBPF` DNAT to forward traffic to ephemeral Pod `:targetPort` sockets',
    'Trace service-to-service DNS discovery through CoreDNS (`<service>.<namespace>.svc.cluster.local` and `ndots:5` search domains) and Layer 7 HTTP/TLS routing via `Ingress`',
    'Apply `NetworkPolicy` default-allow vs. default-deny semantics to lock down east-west Pod-to-Pod traffic — including mandatory `UDP/53` + `TCP/53` CoreDNS egress rules',
  ],
  prerequisites: [
    'docker-and-container-networking',
    'proxies-load-balancers-and-cdns',
    'cloud-vnets-vpcs-subnets-and-routing',
  ],
  relatedConcepts: [
    'cloud-connectivity-security-and-reference-architectures',
    'firewalls-stateful-filtering-and-nacls',
    'pod-networking',
    'service',
    'clusterip',
    'nodeport',
    'loadbalancer-service',
    'ingress-architecture',
    'coredns',
    'kubernetes-networkpolicy',
  ],
  estimatedMinutes: 60,
  lessons: [
    {
      id: 'net-kubernetes-networking-bridge',
      title: 'Kubernetes Pod Networking and Service Virtual IPs',
      kind: 'concept',
    },
    {
      id: 'net-k8s-coredns-ingress-and-networkpolicy',
      title: 'CoreDNS, Ingress, Network Policies, and Service-to-Service Traffic',
      kind: 'concept',
    },
  ],
};
