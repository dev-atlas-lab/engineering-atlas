import { cn } from '../../../lib/utils';
import {
  ARCHITECTURE_LAYERS,
  INCIDENT_SCENARIOS,
  type SharedResponsibilityState,
  type ResponsibilityOwner,
  type ServiceModelType,
} from './shared-responsibility-model';

const OWNER_BADGES: Record<ResponsibilityOwner, { label: string; badgeClass: string; bgClass: string; textClass: string }> = {
  customer: {
    label: 'Customer Manages',
    badgeClass: 'bg-error/15 text-error border-error/30',
    bgClass: 'border-l-4 border-l-error bg-error/5',
    textClass: 'text-error font-medium',
  },
  provider: {
    label: 'Cloud Provider Manages',
    badgeClass: 'bg-success/15 text-success border-success/30',
    bgClass: 'border-l-4 border-l-success bg-success/5',
    textClass: 'text-success font-medium',
  },
  shared: {
    label: 'Shared Responsibility',
    badgeClass: 'bg-warning/15 text-warning border-warning/30',
    bgClass: 'border-l-4 border-l-warning bg-warning/5',
    textClass: 'text-warning font-medium',
  },
};

const MODEL_LABELS: Record<ServiceModelType, { title: string; subtitle: string }> = {
  'on-premises': {
    title: 'On-Premises (Private Datacenter)',
    subtitle: '100% Customer Responsibility across all physical and logical layers',
  },
  iaas: {
    title: 'Infrastructure as a Service (IaaS)',
    subtitle: 'Provider manages physical hardware and hypervisor; Customer owns OS, network configuration, and everything above',
  },
  paas: {
    title: 'Platform as a Service (PaaS)',
    subtitle: 'Provider manages physical hardware, OS, and runtimes; Customer focuses strictly on Application Code, IAM, and Data',
  },
  saas: {
    title: 'Software as a Service (SaaS)',
    subtitle: 'Provider delivers turnkey application; Customer governs User Access (IAM) and owns their Data',
  },
};

export function renderSharedResponsibilityState(state: SharedResponsibilityState) {
  const { selectedModel, selectedScenarioId, filterOwner } = state;
  const currentScenario = INCIDENT_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? INCIDENT_SCENARIOS[0]!;
  const modelInfo = MODEL_LABELS[selectedModel] ?? MODEL_LABELS.iaas;

  const filteredLayers = ARCHITECTURE_LAYERS.filter((layer) => {
    if (filterOwner === 'all') return true;
    return layer.ownerByModel[selectedModel] === filterOwner;
  });

  return (
    <div className="space-y-6 text-[13px] text-text">
      {/* Model Overview Header */}
      <div className="rounded-lg border border-border bg-bg-surface p-4 shadow-xs">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="text-base font-semibold text-text">{modelInfo.title}</h4>
            <p className="text-text-secondary text-[12px]">{modelInfo.subtitle}</p>
          </div>
          <span className="inline-flex items-center self-start rounded-full px-2.5 py-0.5 text-xs font-medium border border-border bg-bg-muted uppercase tracking-wider text-text-muted">
            {selectedModel.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Incident Scenario Audit Banner */}
      {currentScenario && (
        <div className="rounded-lg border border-accent/30 bg-accent/5 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-accent animate-pulse" />
            <span className="text-xs font-semibold uppercase tracking-wider text-accent">Active Scenario Analysis</span>
            <span className="text-text-secondary text-xs">·</span>
            <span className="font-medium text-text text-sm">{currentScenario.title}</span>
          </div>
          <p className="text-xs text-text-secondary">{currentScenario.description}</p>
          <div className="rounded-md border border-border bg-bg-surface p-3 mt-2 text-xs">
            <div className="flex items-start gap-2">
              <span className="font-semibold text-text shrink-0">Remediation Obligation:</span>
              <span className="text-text-secondary">{currentScenario.expectedResolution}</span>
            </div>
          </div>
        </div>
      )}

      {/* Layer Matrix */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs text-text-secondary font-medium px-1">
          <span>Architectural Layer (Physical to Logical)</span>
          <span>Responsible Party ({selectedModel.toUpperCase()})</span>
        </div>

        <div className="space-y-2">
          {filteredLayers.map((layer) => {
            const owner = layer.ownerByModel[selectedModel];
            const badge = OWNER_BADGES[owner];
            const isScenarioTarget = currentScenario.affectedLayerId === layer.id;

            return (
              <div
                key={layer.id}
                className={cn(
                  'rounded-lg border border-border p-3.5 transition-colors',
                  badge.bgClass,
                  isScenarioTarget && 'ring-2 ring-accent ring-offset-1 ring-offset-bg'
                )}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-text text-sm">{layer.name}</span>
                      {isScenarioTarget && (
                        <span className="rounded bg-accent/20 px-1.5 py-0.2 text-[10px] font-semibold text-accent">
                          Incident Root
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-secondary">{layer.description}</p>
                  </div>

                  <div className="shrink-0">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
                        badge.badgeClass
                      )}
                    >
                      {badge.label}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-border/40 text-xs text-text-muted">
                  <span className="font-medium text-text-secondary">Operational Scope: </span>
                  {layer.explanationByModel[selectedModel]}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Critical Takeaway Footnote */}
      <div className="rounded-md border border-border/60 bg-bg-muted/40 p-3 text-xs text-text-muted">
        <span className="font-semibold text-text-secondary">Golden Invariant: </span>
        Regardless of the cloud model chosen (IaaS, PaaS, or SaaS), the customer{' '}
        <strong className="text-text">always</strong> retains 100% accountability for identity governance, credential
        security, user authorization, and data classification. The cloud provider never replaces customer data governance.
      </div>
    </div>
  );
}
