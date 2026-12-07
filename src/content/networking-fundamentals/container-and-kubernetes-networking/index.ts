import type { Category } from '../../types';
import {
  dockerAndContainerNetworking,
  kubernetesNetworkingBridge,
} from './meta';

export const containerAndKubernetesNetworking: Category = {
  id: 'container-and-kubernetes-networking',
  title: 'Networking for Containers and Kubernetes',
  description:
    'Bridges foundational Layer 2–7 networking directly into modern container runtimes and Kubernetes clusters — tracing Linux network namespaces, veth pairs, Docker bridges, NAT port publishing, embedded container DNS, flat CNI Pod networks, Service virtual IPs, CoreDNS, L7 Ingress, and NetworkPolicies.',
  concepts: [dockerAndContainerNetworking, kubernetesNetworkingBridge],
};
