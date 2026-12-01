import type { ConceptContentModule } from '../types';

export type ConceptModuleLoader = () => Promise<{ content: ConceptContentModule }>;

// Per-concept lazy loaders for Cloud Fundamentals (ADR-007).
// Each entry is a dynamic import so Vite emits one chunk per concept.
export const cloudFundamentalsLoaders: Record<string, ConceptModuleLoader> = {
  'what-is-cloud-computing': () => import('./cloud-computing-models/what-is-cloud-computing'),
  'cloud-service-models': () => import('./cloud-computing-models/cloud-service-models'),
  'cloud-deployment-models': () => import('./cloud-computing-models/cloud-deployment-models'),
  'virtual-machines': () => import('./compute/virtual-machines'),
  containers: () => import('./compute/containers'),
  'serverless-functions': () => import('./compute/serverless-functions'),
  'regions-and-availability-zones': () => import('./global-infrastructure/regions-and-availability-zones'),
  'data-centers-and-edge-locations': () => import('./global-infrastructure/data-centers-and-edge-locations'),
  'geographic-redundancy-and-data-residency': () =>
    import('./global-infrastructure/geographic-redundancy-and-data-residency'),
  'block-storage': () => import('./storage/block-storage'),
  'object-storage': () => import('./storage/object-storage'),
  'file-storage': () => import('./storage/file-storage'),
  'virtual-networks': () => import('./networking/virtual-networks'),
  'subnets-and-routing': () => import('./networking/subnets-and-routing'),
  'connecting-networks': () => import('./networking/connecting-networks'),
  'dns-and-content-delivery': () => import('./networking/dns-and-content-delivery'),
  'identity-and-authentication': () => import('./identity-and-access-management/identity-and-authentication'),
  'authorization-and-policies': () => import('./identity-and-access-management/authorization-and-policies'),
  'workload-and-federated-identity': () => import('./identity-and-access-management/workload-and-federated-identity'),
  'security-fundamentals': () => import('./security/security-fundamentals'),
  'encryption-and-key-management': () => import('./security/encryption-and-key-management'),
  'network-security': () => import('./security/network-security'),
  'security-monitoring-and-compliance': () => import('./security/security-monitoring-and-compliance'),
  'load-balancing-fundamentals': () => import('./load-balancing/load-balancing-fundamentals'),
  'application-load-balancing': () => import('./load-balancing/application-load-balancing'),
  'network-load-balancing': () => import('./load-balancing/network-load-balancing'),
  'global-traffic-distribution': () => import('./load-balancing/global-traffic-distribution'),
  'auto-scaling': () => import('./scalability-and-reliability/auto-scaling'),
  'high-availability': () => import('./scalability-and-reliability/high-availability'),
  'disaster-recovery': () => import('./scalability-and-reliability/disaster-recovery'),
  'observability-fundamentals': () => import('./monitoring-and-observability/observability-fundamentals'),
  'metrics-and-alerting': () => import('./monitoring-and-observability/metrics-and-alerting'),
  logging: () => import('./monitoring-and-observability/logging'),
  'distributed-tracing': () => import('./monitoring-and-observability/distributed-tracing'),
};
