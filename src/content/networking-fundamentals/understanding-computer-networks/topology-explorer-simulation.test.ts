import { describe, expect, it } from 'vitest';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import type { SimulationLab } from '../../types';
import { content as topologyConceptContent } from './network-topologies-and-performance';
import {
  computePhysicalLinkCount,
  FIBER_PROPAGATION_MS_PER_KM,
  readTopologyConfig,
  topologyExplorerSimulation,
} from './topology-explorer-simulation';

describe('topologyExplorerSimulation (net-sim-topology-explorer)', () => {
  it('exposes expected simulation id, 5 user-controllable parameters, and safe parameter clamping', () => {
    expect(topologyExplorerSimulation.id).toBe('net-sim-topology-explorer');
    expect(topologyExplorerSimulation.parameters.map((p) => p.key)).toEqual([
      'topology',
      'nodeCount',
      'failedComponent',
      'linkBandwidthMbps',
      'distanceKm',
    ]);

    const fallback = readTopologyConfig({
      topology: 'invalid-topology',
      nodeCount: 99,
      failedComponent: 'unknown-fault',
      linkBandwidthMbps: 42,
      distanceKm: 123,
    });
    expect(fallback).toEqual({
      topology: 'star',
      nodeCount: 8,
      failedComponent: 'none',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    });

    const minClamped = readTopologyConfig({ nodeCount: 1 });
    expect(minClamped.nodeCount).toBe(4);
  });

  it('computes exact link-scaling geometry and SPOF properties across all 5 topologies', () => {
    const star = computePhysicalLinkCount('star', 6);
    expect(star.totalLinks).toBe(6);
    expect(star.switchingDevicesCount).toBe(1);
    expect(star.hasFabricSpof).toBe(true);

    const mesh = computePhysicalLinkCount('mesh', 6);
    expect(mesh.totalLinks).toBe(15); // 6 * 5 / 2
    expect(mesh.switchingDevicesCount).toBe(0);
    expect(mesh.hasFabricSpof).toBe(false);

    const bus = computePhysicalLinkCount('bus', 6);
    expect(bus.totalLinks).toBe(5); // N - 1
    expect(bus.hasFabricSpof).toBe(true);

    const ring = computePhysicalLinkCount('ring', 6);
    expect(ring.totalLinks).toBe(6);
    expect(ring.hasFabricSpof).toBe(true);

    const leafSpine = computePhysicalLinkCount('leaf-spine', 6);
    expect(leafSpine.totalLinks).toBe(10); // 6 host uplinks + (2 * 2) Spine-Leaf links
    expect(leafSpine.switchingDevicesCount).toBe(4);
    expect(leafSpine.hasFabricSpof).toBe(false);
  });

  it('produces deterministic 5-snapshot history and preserves earlier snapshots immutably', () => {
    const params = {
      topology: 'leaf-spine',
      nodeCount: 6,
      failedComponent: 'single-link',
      linkBandwidthMbps: 10000,
      distanceKm: 1,
    };

    const historyA = computeHistory(topologyExplorerSimulation, params);
    const historyB = computeHistory(topologyExplorerSimulation, params);

    expect(historyA).toEqual(historyB);
    // Initial state + 4 steps = 5 snapshots
    expect(historyA).toHaveLength(5);

    // Earlier history snapshots remain unmutated after subsequent steps run
    expect(historyA[0]!.state.stage).toBe(0);
    expect(historyA[0]!.state.faultApplied).toBe(false);
    expect(historyA[0]!.state.packetHops).toEqual([]);
    expect(historyA[0]!.state.deliveryStatus).toBe('pending');
    expect(historyA[0]!.state.delayBreakdown).toBeNull();

    expect(historyA[2]!.state.stage).toBe(2);
    expect(historyA[2]!.state.faultApplied).toBe(true);
    expect(historyA[2]!.state.activeLinks).toBe(9);
    expect(historyA[2]!.state.reachableHostCount).toBe(6);
    expect(historyA[2]!.state.packetHops).toEqual([]);

    expect(historyA[3]!.state.stage).toBe(3);
    expect(historyA[3]!.state.packetHops).toHaveLength(4);
    expect(historyA[3]!.state.packetHops[1]!.verdict).toBe('rerouted');
    expect(historyA[3]!.state.packetHops[1]!.to).toBe('Spine-2');

    const finalState = historyA[4]!.state;
    expect(finalState.stage).toBe(4);
    expect(finalState.deliveryStatus).toBe('delivered');
    expect(finalState.effectiveThroughputMbps).toBeGreaterThan(0);
  });

  it('models SPOF blast radius and hard packet drops on Star, Bus, and Ring faults', () => {
    const starSwitchDead = computeHistory(topologyExplorerSimulation, {
      topology: 'star',
      nodeCount: 6,
      failedComponent: 'central-switch',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;

    expect(starSwitchDead.activeLinks).toBe(0);
    expect(starSwitchDead.reachableHostCount).toBe(0);
    expect(starSwitchDead.blastRadiusPercent).toBe(100);
    expect(starSwitchDead.deliveryStatus).toBe('dropped');
    expect(starSwitchDead.delayBreakdown?.totalRttMs).toBeNull();
    expect(starSwitchDead.effectiveThroughputMbps).toBe(0);

    const starSingleLinkCut = computeHistory(topologyExplorerSimulation, {
      topology: 'star',
      nodeCount: 5,
      failedComponent: 'single-link',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;

    expect(starSingleLinkCut.reachableHostCount).toBe(4);
    expect(starSingleLinkCut.blastRadiusPercent).toBe(20);
    expect(starSingleLinkCut.deliveryStatus).toBe('dropped');
    expect(starSingleLinkCut.aggregateFabricMbps).toBeGreaterThan(0);

    const busCut = computeHistory(topologyExplorerSimulation, {
      topology: 'bus',
      nodeCount: 6,
      failedComponent: 'single-link',
      linkBandwidthMbps: 100,
      distanceKm: 1,
    })[4]!.state;
    expect(busCut.blastRadiusPercent).toBe(100);
    expect(busCut.deliveryStatus).toBe('dropped');

    const ringCut = computeHistory(topologyExplorerSimulation, {
      topology: 'ring',
      nodeCount: 6,
      failedComponent: 'single-link',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;
    expect(ringCut.blastRadiusPercent).toBe(100);
    expect(ringCut.deliveryStatus).toBe('dropped');
  });

  it('reroutes seamlessly across Full Mesh and Leaf-Spine under single-link or spine failures', () => {
    const meshRerouted = computeHistory(topologyExplorerSimulation, {
      topology: 'mesh',
      nodeCount: 6,
      failedComponent: 'single-link',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;

    expect(meshRerouted.blastRadiusPercent).toBe(0);
    expect(meshRerouted.reachableHostCount).toBe(6);
    expect(meshRerouted.packetHops).toHaveLength(2);
    expect(meshRerouted.packetHops[0]!.verdict).toBe('rerouted');
    expect(meshRerouted.deliveryStatus).toBe('delivered');

    const spineFailure = computeHistory(topologyExplorerSimulation, {
      topology: 'leaf-spine',
      nodeCount: 8,
      failedComponent: 'central-switch',
      linkBandwidthMbps: 10000,
      distanceKm: 1,
    })[4]!.state;

    expect(spineFailure.blastRadiusPercent).toBe(0);
    expect(spineFailure.reachableHostCount).toBe(8);
    expect(spineFailure.deliveryStatus).toBe('delivered');
  });

  it('separates speed-of-light propagation RTT floor from bandwidth-dependent serialization delay', () => {
    const wan100M = computeHistory(topologyExplorerSimulation, {
      topology: 'star',
      nodeCount: 4,
      failedComponent: 'none',
      linkBandwidthMbps: 100,
      distanceKm: 5000,
    })[4]!.state;

    const wan10G = computeHistory(topologyExplorerSimulation, {
      topology: 'star',
      nodeCount: 4,
      failedComponent: 'none',
      linkBandwidthMbps: 10000,
      distanceKm: 5000,
    })[4]!.state;

    const expectedPropagationMs = 2 * 5000 * FIBER_PROPAGATION_MS_PER_KM; // 50 ms
    expect(wan100M.delayBreakdown?.rttPropagationMs).toBe(expectedPropagationMs);
    expect(wan10G.delayBreakdown?.rttPropagationMs).toBe(expectedPropagationMs);

    // Increasing bandwidth 100x cuts serialization delay 100x and scales single-flow goodput 100x
    expect(wan100M.delayBreakdown!.rttSerializationMs).toBeCloseTo(
      wan10G.delayBreakdown!.rttSerializationMs * 100,
      4,
    );
    expect(wan10G.effectiveThroughputMbps).toBeCloseTo(wan100M.effectiveThroughputMbps * 100, 1);
  });

  it('evaluates SimulationLab validationRules accurately for failing SPOF vs passing resilient fabrics', () => {
    const simLab = topologyConceptContent.labs['net-sim-topology-explorer']!.content as SimulationLab;
    expect(simLab.validationRules.length).toBeGreaterThanOrEqual(2);

    const healthyStar = computeHistory(topologyExplorerSimulation, {
      topology: 'star',
      nodeCount: 6,
      failedComponent: 'none',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;
    // Healthy run did not inject a fault and uses a SPOF topology -> fails validation
    expect(simLab.validationRules.every((rule) => rule.check(healthyStar))).toBe(false);

    const faultedStar = computeHistory(topologyExplorerSimulation, {
      topology: 'star',
      nodeCount: 6,
      failedComponent: 'single-link',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;
    expect(simLab.validationRules.every((rule) => rule.check(faultedStar))).toBe(false);

    const resilientLeafSpine = computeHistory(topologyExplorerSimulation, {
      topology: 'leaf-spine',
      nodeCount: 6,
      failedComponent: 'single-link',
      linkBandwidthMbps: 10000,
      distanceKm: 1,
    })[4]!.state;
    expect(simLab.validationRules.every((rule) => rule.check(resilientLeafSpine))).toBe(true);
  });

  it('covers star aggregate capacity degradation, mesh central-switch resilience, ring loop hops, and bus contention scaling', () => {
    const healthyStar = computeHistory(topologyExplorerSimulation, {
      topology: 'star',
      nodeCount: 6,
      failedComponent: 'none',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;
    const faultedStar = computeHistory(topologyExplorerSimulation, {
      topology: 'star',
      nodeCount: 6,
      failedComponent: 'single-link',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;
    expect(faultedStar.aggregateFabricMbps).toBeLessThan(healthyStar.aggregateFabricMbps);

    const meshCentralFault = computeHistory(topologyExplorerSimulation, {
      topology: 'mesh',
      nodeCount: 6,
      failedComponent: 'central-switch',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;
    expect(meshCentralFault.blastRadiusPercent).toBe(0);
    expect(meshCentralFault.packetHops).toHaveLength(1);
    expect(meshCentralFault.deliveryStatus).toBe('delivered');

    const healthyRing = computeHistory(topologyExplorerSimulation, {
      topology: 'ring',
      nodeCount: 5,
      failedComponent: 'none',
      linkBandwidthMbps: 1000,
      distanceKm: 1,
    })[4]!.state;
    expect(healthyRing.roundTripLinkHops).toBe(5);
    expect(healthyRing.deliveryStatus).toBe('delivered');

    const bus4 = computeHistory(topologyExplorerSimulation, {
      topology: 'bus',
      nodeCount: 4,
      failedComponent: 'none',
      linkBandwidthMbps: 100,
      distanceKm: 1,
    })[4]!.state;
    const bus8 = computeHistory(topologyExplorerSimulation, {
      topology: 'bus',
      nodeCount: 8,
      failedComponent: 'none',
      linkBandwidthMbps: 100,
      distanceKm: 1,
    })[4]!.state;
    expect(bus8.effectiveThroughputMbps).toBeLessThan(bus4.effectiveThroughputMbps);
  });
});
