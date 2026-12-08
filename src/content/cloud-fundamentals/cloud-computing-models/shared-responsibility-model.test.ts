import { describe, it, expect } from 'vitest';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import type { SimulationParams } from '../../../engines/simulation/types';
import {
  ARCHITECTURE_LAYERS,
  INCIDENT_SCENARIOS,
  SHARED_RESPONSIBILITY_PARAMETERS,
  sharedResponsibilitySimulation,
  type ResponsibilityOwner,
  type ServiceModelType,
  type SharedResponsibilityState,
} from './shared-responsibility-model';

function finalState(params: SimulationParams): SharedResponsibilityState {
  const history = computeHistory(sharedResponsibilitySimulation, params);
  return history[history.length - 1]!.state;
}

describe('sharedResponsibilitySimulation', () => {
  it('exposes the expected simulation metadata and selectable parameters', () => {
    expect(sharedResponsibilitySimulation.id).toBe('shared-responsibility-simulation');
    expect(SHARED_RESPONSIBILITY_PARAMETERS.map((p) => p.key)).toEqual([
      'serviceModel',
      'scenario',
      'filterOwner',
    ]);
    const serviceModelOptions = SHARED_RESPONSIBILITY_PARAMETERS[0]?.options?.map((o) => o.value);
    expect(serviceModelOptions).toEqual(['on-premises', 'iaas', 'paas', 'saas']);

    const filterOptions = SHARED_RESPONSIBILITY_PARAMETERS[2]?.options?.map((o) => o.value);
    expect(filterOptions).toEqual(['all', 'customer', 'provider', 'shared']);
  });

  it('defaults to IaaS, os-kernel-vulnerability, and showing all layers when params are omitted, empty, or invalid', () => {
    expect(sharedResponsibilitySimulation.createInitialState({})).toEqual({
      selectedModel: 'iaas',
      selectedScenarioId: 'os-kernel-vulnerability',
      filterOwner: 'all',
    });

    expect(
      sharedResponsibilitySimulation.createInitialState({
        serviceModel: '',
        scenario: '',
        filterOwner: '',
      }),
    ).toEqual({
      selectedModel: 'iaas',
      selectedScenarioId: 'os-kernel-vulnerability',
      filterOwner: 'all',
    });

    expect(
      sharedResponsibilitySimulation.createInitialState({
        serviceModel: 'bogus-model',
        scenario: 'unknown-scenario',
        filterOwner: 'invalid-owner',
      }),
    ).toEqual({
      selectedModel: 'iaas',
      selectedScenarioId: 'os-kernel-vulnerability',
      filterOwner: 'all',
    });
  });

  it('defines all 8 architectural layers with valid ownership and explanations for every service model', () => {
    const models: ServiceModelType[] = ['on-premises', 'iaas', 'paas', 'saas'];
    const validOwners: ResponsibilityOwner[] = ['customer', 'provider', 'shared'];

    expect(ARCHITECTURE_LAYERS).toHaveLength(8);
    const layerIds = new Set(ARCHITECTURE_LAYERS.map((l) => l.id));
    expect(layerIds.size).toBe(8);

    for (const layer of ARCHITECTURE_LAYERS) {
      expect(layer.name.length).toBeGreaterThan(0);
      expect(layer.description.length).toBeGreaterThan(0);
      for (const model of models) {
        expect(validOwners).toContain(layer.ownerByModel[model]);
        expect(layer.explanationByModel[model].length).toBeGreaterThan(0);
      }
    }
  });

  it('enforces exact responsibility boundaries across On-Premises, IaaS, PaaS, and SaaS and keeps IAM/data customer-owned', () => {
    const ownershipFor = (model: ServiceModelType) =>
      Object.fromEntries(ARCHITECTURE_LAYERS.map((layer) => [layer.id, layer.ownerByModel[model]]));

    expect(ownershipFor('on-premises')).toEqual({
      'physical-datacenter': 'customer',
      'virtualization-hypervisor': 'customer',
      'operating-system': 'customer',
      'network-controls': 'customer',
      'application-runtime': 'customer',
      'application-logic': 'customer',
      'identity-and-access': 'customer',
      'customer-data': 'customer',
    });

    expect(ownershipFor('iaas')).toEqual({
      'physical-datacenter': 'provider',
      'virtualization-hypervisor': 'provider',
      'operating-system': 'customer',
      'network-controls': 'shared',
      'application-runtime': 'customer',
      'application-logic': 'customer',
      'identity-and-access': 'customer',
      'customer-data': 'customer',
    });

    expect(ownershipFor('paas')).toEqual({
      'physical-datacenter': 'provider',
      'virtualization-hypervisor': 'provider',
      'operating-system': 'provider',
      'network-controls': 'shared',
      'application-runtime': 'provider',
      'application-logic': 'customer',
      'identity-and-access': 'customer',
      'customer-data': 'customer',
    });

    expect(ownershipFor('saas')).toEqual({
      'physical-datacenter': 'provider',
      'virtualization-hypervisor': 'provider',
      'operating-system': 'provider',
      'network-controls': 'provider',
      'application-runtime': 'provider',
      'application-logic': 'provider',
      'identity-and-access': 'customer',
      'customer-data': 'customer',
    });
  });

  it('maps every incident scenario to a valid architecture layer with remediation guidance', () => {
    expect(INCIDENT_SCENARIOS).toHaveLength(5);
    const layerIds = new Set(ARCHITECTURE_LAYERS.map((l) => l.id));

    for (const scenario of INCIDENT_SCENARIOS) {
      expect(layerIds.has(scenario.affectedLayerId), scenario.id).toBe(true);
      expect(scenario.title.length).toBeGreaterThan(0);
      expect(scenario.description.length).toBeGreaterThan(0);
      expect(scenario.expectedResolution.length).toBeGreaterThan(0);

      const state = finalState({ serviceModel: 'paas', scenario: scenario.id, filterOwner: 'all' });
      expect(state.selectedScenarioId).toBe(scenario.id);
    }
  });

  it('steps through model inspection and scenario evaluation without mutating prior snapshots and stays deterministic', () => {
    const models: ServiceModelType[] = ['on-premises', 'iaas', 'paas', 'saas'];
    const filters: Array<'all' | ResponsibilityOwner> = ['all', 'customer', 'provider', 'shared'];

    for (const serviceModel of models) {
      for (const filterOwner of filters) {
        const params = {
          serviceModel,
          scenario: 'compromised-credentials',
          filterOwner,
        };
        const defs = sharedResponsibilitySimulation.steps(params);
        expect(defs.map((s) => s.id)).toEqual(['step-examine-model', 'step-simulate-scenario']);

        const historyA = computeHistory(sharedResponsibilitySimulation, params);
        const historyB = computeHistory(sharedResponsibilitySimulation, params);

        expect(historyA).toHaveLength(3); // initial + 2 steps
        expect(historyA[0]?.stepLabel).toBe('Initial state');
        expect(historyA[1]?.stepLabel).toBe('Inspect Model Boundaries');
        expect(historyA[2]?.stepLabel).toBe('Evaluate Incident Response');
        expect(historyA[2]?.state.selectedModel).toBe(serviceModel);
        expect(historyA[2]?.state.filterOwner).toBe(filterOwner);
        expect(historyA[0]?.state).toEqual(historyA[2]?.state);
        expect(historyA[1]?.state).not.toBe(historyA[0]?.state);
        expect(historyA).toEqual(historyB);
      }
    }
  });
});
