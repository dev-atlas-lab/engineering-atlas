import type { ConceptContentModule } from '../types';

export type ConceptModuleLoader = () => Promise<{ content: ConceptContentModule }>;

// Per-concept lazy loaders for Kubernetes Fundamentals (ADR-007).
// Each entry is a dynamic import so Vite emits one chunk per concept.
export const kubernetesFundamentalsLoaders: Record<string, ConceptModuleLoader> = {
  // Foundations (Slice 3A)
  'what-is-kubernetes': () => import('./foundations/what-is-kubernetes'),
  'why-container-orchestration': () => import('./foundations/why-container-orchestration'),
  'kubernetes-vs-docker': () => import('./foundations/kubernetes-vs-docker'),
  'declarative-vs-imperative-configuration': () =>
    import('./foundations/declarative-vs-imperative-configuration'),
  'desired-state-vs-actual-state': () => import('./foundations/desired-state-vs-actual-state'),
  'kubernetes-reconciliation-loop': () => import('./foundations/kubernetes-reconciliation-loop'),

  // Architecture (Slice 3A)
  'kubernetes-cluster-architecture': () => import('./architecture/kubernetes-cluster-architecture'),
  'control-plane': () => import('./architecture/control-plane'),
  'worker-nodes': () => import('./architecture/worker-nodes'),
  'kubernetes-api-server': () => import('./architecture/kubernetes-api-server'),
  etcd: () => import('./architecture/etcd'),
  scheduler: () => import('./architecture/scheduler'),
  'controller-manager': () => import('./architecture/controller-manager'),
  kubelet: () => import('./architecture/kubelet'),
  'kube-proxy': () => import('./architecture/kube-proxy'),
  'container-runtime': () => import('./architecture/container-runtime'),

  // Workloads (Slice 3A)
  pod: () => import('./workloads/pod'),
  'multi-container-pods': () => import('./workloads/multi-container-pods'),
  replicaset: () => import('./workloads/replicaset'),
  deployment: () => import('./workloads/deployment'),
  statefulset: () => import('./workloads/statefulset'),
  daemonset: () => import('./workloads/daemonset'),
  'job-and-cronjob': () => import('./workloads/job-and-cronjob'),

  // Networking (Slice 3A)
  'pod-networking': () => import('./networking/pod-networking'),
  service: () => import('./networking/service'),
  clusterip: () => import('./networking/clusterip'),
  nodeport: () => import('./networking/nodeport'),
  'loadbalancer-service': () => import('./networking/loadbalancer-service'),
  'service-discovery': () => import('./networking/service-discovery'),
  coredns: () => import('./networking/coredns'),

  // Configuration (Slice 3A)
  'kubernetes-objects': () => import('./configuration/kubernetes-objects'),
  'yaml-manifests': () => import('./configuration/yaml-manifests'),
  'labels-and-selectors': () => import('./configuration/labels-and-selectors'),
  namespaces: () => import('./configuration/namespaces'),
  configmaps: () => import('./configuration/configmaps'),
  secrets: () => import('./configuration/secrets'),
  'resource-requests-and-limits': () => import('./configuration/resource-requests-and-limits'),

  // Pod lifecycle & health management (Slice 3B)
  'pod-lifecycle-phases': () => import('./pod-lifecycle/pod-lifecycle-phases'),
  'container-lifecycle': () => import('./pod-lifecycle/container-lifecycle'),
  'container-restart-policies': () => import('./pod-lifecycle/container-restart-policies'),
  'liveness-probes': () => import('./pod-lifecycle/liveness-probes'),
  'readiness-probes': () => import('./pod-lifecycle/readiness-probes'),
  'startup-probes': () => import('./pod-lifecycle/startup-probes'),
  'pod-termination-and-graceful-shutdown': () =>
    import('./pod-lifecycle/pod-termination-and-graceful-shutdown'),

  // Scheduling & placement (Slice 3B)
  'scheduling-deep-dive': () => import('./scheduling/scheduling-deep-dive'),
  'node-selectors': () => import('./scheduling/node-selectors'),
  'node-affinity-and-anti-affinity': () => import('./scheduling/node-affinity-and-anti-affinity'),
  'pod-affinity-and-anti-affinity': () => import('./scheduling/pod-affinity-and-anti-affinity'),
  'taints-and-tolerations': () => import('./scheduling/taints-and-tolerations'),
  'priority-classes-and-preemption': () => import('./scheduling/priority-classes-and-preemption'),
  'topology-spread-constraints': () => import('./scheduling/topology-spread-constraints'),

  // Resource management (Slice 3B)
  'cpu-requests-and-limits': () => import('./resource-management/cpu-requests-and-limits'),
  'memory-requests-and-limits': () => import('./resource-management/memory-requests-and-limits'),
  'resource-qos-classes': () => import('./resource-management/resource-qos-classes'),
  oomkilled: () => import('./resource-management/oomkilled'),
  'cpu-throttling': () => import('./resource-management/cpu-throttling'),
  limitrange: () => import('./resource-management/limitrange'),
  resourcequota: () => import('./resource-management/resourcequota'),

  // Scaling & availability (Slice 3B)
  'horizontal-pod-autoscaler': () => import('./scaling/horizontal-pod-autoscaler'),
  'vertical-pod-autoscaler': () => import('./scaling/vertical-pod-autoscaler'),
  'cluster-autoscaler': () => import('./scaling/cluster-autoscaler'),
  'pod-disruption-budget': () => import('./scaling/pod-disruption-budget'),
  'kubernetes-high-availability': () => import('./scaling/kubernetes-high-availability'),
  'replication-and-failure-recovery': () => import('./scaling/replication-and-failure-recovery'),

  // Deployment strategies & rollouts (Slice 3B)
  'rolling-updates': () => import('./deployment-strategies/rolling-updates'),
  rollback: () => import('./deployment-strategies/rollback'),
  'deployment-revision-history': () => import('./deployment-strategies/deployment-revision-history'),
  'blue-green-deployment': () => import('./deployment-strategies/blue-green-deployment'),
  'canary-deployment': () => import('./deployment-strategies/canary-deployment'),
  'maxsurge-and-maxunavailable': () => import('./deployment-strategies/maxsurge-and-maxunavailable'),
  'zero-downtime-deployment': () => import('./deployment-strategies/zero-downtime-deployment'),

  // Networking internals (Slice 3C)
  'kubernetes-network-model': () => import('./networking-internals/kubernetes-network-model'),
  'container-network-interface': () => import('./networking-internals/container-network-interface'),
  'cni-plugin-architecture': () => import('./networking-internals/cni-plugin-architecture'),
  'pod-to-pod-communication': () => import('./networking-internals/pod-to-pod-communication'),
  'cross-node-pod-networking': () => import('./networking-internals/cross-node-pod-networking'),
  'network-routing-and-encapsulation': () =>
    import('./networking-internals/network-routing-and-encapsulation'),
  'kube-proxy-and-service-routing': () =>
    import('./networking-internals/kube-proxy-and-service-routing'),
  'iptables-vs-ipvs': () => import('./networking-internals/iptables-vs-ipvs'),
  'network-troubleshooting-fundamentals': () =>
    import('./networking-internals/network-troubleshooting-fundamentals'),

  // Ingress & traffic management (Slice 3C)
  'ingress-architecture': () => import('./ingress-and-traffic/ingress-architecture'),
  'ingress-controller': () => import('./ingress-and-traffic/ingress-controller'),
  'ingress-rules-and-path-routing': () =>
    import('./ingress-and-traffic/ingress-rules-and-path-routing'),
  'tls-termination': () => import('./ingress-and-traffic/tls-termination'),
  'gateway-api': () => import('./ingress-and-traffic/gateway-api'),
  'north-south-vs-east-west-traffic': () =>
    import('./ingress-and-traffic/north-south-vs-east-west-traffic'),
  'service-mesh-fundamentals': () => import('./ingress-and-traffic/service-mesh-fundamentals'),
  'sidecar-proxy-architecture': () => import('./ingress-and-traffic/sidecar-proxy-architecture'),

  // Network security (Slice 3C)
  'kubernetes-networkpolicy': () => import('./network-security/kubernetes-networkpolicy'),
  'ingress-and-egress-policies': () => import('./network-security/ingress-and-egress-policies'),
  'kubernetes-network-isolation': () => import('./network-security/kubernetes-network-isolation'),
  'default-deny-policies': () => import('./network-security/default-deny-policies'),
  'namespace-network-segmentation': () =>
    import('./network-security/namespace-network-segmentation'),
  'network-policy-enforcement-by-cni': () =>
    import('./network-security/network-policy-enforcement-by-cni'),

  // Identity & access management (Slice 3C)
  'authn-authz-admission': () => import('./identity-and-access/authn-authz-admission'),
  'kubernetes-authentication': () => import('./identity-and-access/kubernetes-authentication'),
  'kubernetes-authorization': () => import('./identity-and-access/kubernetes-authorization'),
  'rbac-architecture': () => import('./identity-and-access/rbac-architecture'),
  'role-and-clusterrole': () => import('./identity-and-access/role-and-clusterrole'),
  'rolebinding-and-clusterrolebinding': () =>
    import('./identity-and-access/rolebinding-and-clusterrolebinding'),
  serviceaccounts: () => import('./identity-and-access/serviceaccounts'),
  'serviceaccount-token-projection': () =>
    import('./identity-and-access/serviceaccount-token-projection'),

  // Workload security (Slice 3C)
  'pod-security-standards': () => import('./workload-security/pod-security-standards'),
  'pod-security-admission': () => import('./workload-security/pod-security-admission'),
  'security-context': () => import('./workload-security/security-context'),
  'linux-capabilities': () => import('./workload-security/linux-capabilities'),
  'privileged-containers': () => import('./workload-security/privileged-containers'),
  'seccomp-and-apparmor': () => import('./workload-security/seccomp-and-apparmor'),
  'secrets-security': () => import('./workload-security/secrets-security'),
  'image-security-and-supply-chain-basics': () =>
    import('./workload-security/image-security-and-supply-chain-basics'),

  // Storage fundamentals (Slice 3D)
  'container-filesystem-and-ephemeral-storage': () =>
    import('./storage-fundamentals/container-filesystem-and-ephemeral-storage'),
  'kubernetes-volumes': () => import('./storage-fundamentals/kubernetes-volumes'),
  emptydir: () => import('./storage-fundamentals/emptydir'),
  hostpath: () => import('./storage-fundamentals/hostpath'),
  'persistent-volumes': () => import('./storage-fundamentals/persistent-volumes'),
  'persistent-volume-claims': () => import('./storage-fundamentals/persistent-volume-claims'),
  storageclass: () => import('./storage-fundamentals/storageclass'),
  'access-modes': () => import('./storage-fundamentals/access-modes'),
  'reclaim-policies': () => import('./storage-fundamentals/reclaim-policies'),
  'volume-lifecycle': () => import('./storage-fundamentals/volume-lifecycle'),

  // Storage internals (Slice 3D)
  'container-storage-interface': () => import('./storage-internals/container-storage-interface'),
  'csi-architecture': () => import('./storage-internals/csi-architecture'),
  'csi-controller-plugin': () => import('./storage-internals/csi-controller-plugin'),
  'csi-node-plugin': () => import('./storage-internals/csi-node-plugin'),
  'volume-provisioning': () => import('./storage-internals/volume-provisioning'),
  'static-provisioning': () => import('./storage-internals/static-provisioning'),
  'dynamic-provisioning': () => import('./storage-internals/dynamic-provisioning'),
  'immediate-binding': () => import('./storage-internals/immediate-binding'),
  waitforfirstconsumer: () => import('./storage-internals/waitforfirstconsumer'),
  'volume-attach-and-mount-lifecycle': () =>
    import('./storage-internals/volume-attach-and-mount-lifecycle'),
  'csi-volume-expansion': () => import('./storage-internals/csi-volume-expansion'),
  'volume-snapshots': () => import('./storage-internals/volume-snapshots'),

  // Stateful workloads (Slice 3D)
  'statefulset-architecture': () => import('./stateful-workloads/statefulset-architecture'),
  'stable-network-identity': () => import('./stateful-workloads/stable-network-identity'),
  'ordered-deployment-and-termination': () =>
    import('./stateful-workloads/ordered-deployment-and-termination'),
  'volumeclaimtemplates-and-per-replica-storage': () =>
    import('./stateful-workloads/volumeclaimtemplates-and-per-replica-storage'),
  'running-databases-on-kubernetes': () =>
    import('./stateful-workloads/running-databases-on-kubernetes'),
  'statefulset-scaling-and-updates': () =>
    import('./stateful-workloads/statefulset-scaling-and-updates'),
  'stateful-failure-and-recovery': () => import('./stateful-workloads/stateful-failure-and-recovery'),

  // Data reliability & recovery (Slice 3D)
  'backup-fundamentals': () => import('./data-reliability/backup-fundamentals'),
  'snapshot-based-recovery': () => import('./data-reliability/snapshot-based-recovery'),
  'backup-consistency-models': () => import('./data-reliability/backup-consistency-models'),
  'rpo-and-rto-in-kubernetes': () => import('./data-reliability/rpo-and-rto-in-kubernetes'),
  'restore-workflows-and-verification': () =>
    import('./data-reliability/restore-workflows-and-verification'),
  'kubernetes-disaster-recovery-limits': () =>
    import('./data-reliability/kubernetes-disaster-recovery-limits'),

  // Production storage operations (Slice 3D)
  'pvc-pending-troubleshooting': () => import('./storage-operations/pvc-pending-troubleshooting'),
  'volume-attach-and-mount-failures': () =>
    import('./storage-operations/volume-attach-and-mount-failures'),
  'multi-attach-and-rwo-constraints': () =>
    import('./storage-operations/multi-attach-and-rwo-constraints'),
  'node-failure-and-volume-recovery': () =>
    import('./storage-operations/node-failure-and-volume-recovery'),
  'storage-capacity-and-disk-pressure': () =>
    import('./storage-operations/storage-capacity-and-disk-pressure'),
  'storage-performance-tuning': () => import('./storage-operations/storage-performance-tuning'),
  'storage-observability-and-diagnostics': () =>
    import('./storage-operations/storage-observability-and-diagnostics'),
};
