import { describe, expect, it } from 'vitest';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import type { SimulationLab } from '../../types';
import {
  arpPacketForwardingSimulation,
  TOPOLOGY_CONSTANTS,
} from './arp-packet-forwarding-simulation';
import { content as routersConceptContent } from './routers-forwarding-and-hop-by-hop-delivery';

describe('arpPacketForwardingSimulation (net-sim-arp-packet-forwarding)', () => {
  it('exposes expected simulation id, 4 user-controllable parameters, and TTL clamping', () => {
    expect(arpPacketForwardingSimulation.id).toBe('net-sim-arp-packet-forwarding');
    expect(arpPacketForwardingSimulation.parameters.map((p) => p.key)).toEqual([
      'destinationTarget',
      'arpCacheWarm',
      'defaultGatewayConfigured',
      'initialTtl',
    ]);

    const clampedLow = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'same-lan-host',
      arpCacheWarm: false,
      defaultGatewayConfigured: true,
      initialTtl: -5,
    })[0]!.state;
    expect(clampedLow.initialTtl).toBe(1);

    const clampedHigh = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'same-lan-host',
      arpCacheWarm: false,
      defaultGatewayConfigured: true,
      initialTtl: 999,
    })[0]!.state;
    expect(clampedHigh.initialTtl).toBe(64);
  });

  it('delivers same-LAN traffic directly via L2 ARP & switching even without a default gateway and leaves TTL untouched', () => {
    const coldLanHistory = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'same-lan-host',
      arpCacheWarm: false,
      defaultGatewayConfigured: false,
      initialTtl: 64,
    });

    // Initial + 5 same-LAN steps = 6 snapshots
    expect(coldLanHistory).toHaveLength(6);

    const finalCold = coldLanHistory[5]!.state;
    expect(finalCold.sameSubnet).toBe(true);
    expect(finalCold.nextHop).toBe(TOPOLOGY_CONSTANTS.hostB.ip);
    expect(finalCold.arpExchangeCount).toBe(1);
    expect(finalCold.headerRewrittenByRouter).toBe(false);
    expect(finalCold.lpmSelectedPrefix).toBeNull();
    expect(finalCold.frame.srcMAC).toBe(TOPOLOGY_CONSTANTS.hostA.mac);
    expect(finalCold.frame.dstMAC).toBe(TOPOLOGY_CONSTANTS.hostB.mac);
    expect(finalCold.packet.ttl).toBe(64);
    expect(finalCold.deliveryStatus).toBe('delivered');

    const warmLanHistory = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'same-lan-host',
      arpCacheWarm: true,
      defaultGatewayConfigured: false,
      initialTtl: 64,
    });
    expect(warmLanHistory[5]!.state.arpExchangeCount).toBe(0);
    expect(warmLanHistory[5]!.state.deliveryStatus).toBe('delivered');
  });

  it('suppresses off-link ARP and drops locally with dropped-no-gateway when remote subnet lacks a default gateway', () => {
    const noGwHistory = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'remote-subnet-host',
      arpCacheWarm: false,
      defaultGatewayConfigured: false,
      initialTtl: 64,
    });

    expect(noGwHistory).toHaveLength(6);

    const finalState = noGwHistory[5]!.state;
    expect(finalState.sameSubnet).toBe(false);
    expect(finalState.nextHop).toBeNull();
    expect(finalState.arpExchangeCount).toBe(0);
    expect(finalState.sw1MacTable).toEqual([]);
    expect(finalState.frame.srcMAC).toBeNull();
    expect(finalState.frame.dstMAC).toBeNull();
    expect(finalState.deliveryStatus).toBe('dropped-no-gateway');
    expect(finalState.failureReason).toContain('Network is unreachable');
  });

  it('expires cross-subnet packets with initialTtl === 1 at Router R1 and returns ICMP Time Exceeded', () => {
    const ttlExpiredHistory = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'remote-subnet-host',
      arpCacheWarm: false,
      defaultGatewayConfigured: true,
      initialTtl: 1,
    });

    expect(ttlExpiredHistory).toHaveLength(6);

    // Stage 2: Host A ARPs for gateway 10.0.1.1 (never remote 10.0.2.50)
    expect(ttlExpiredHistory[2]!.state.frame.dstMAC).toBe(TOPOLOGY_CONSTANTS.routerEth0.mac);
    expect(ttlExpiredHistory[2]!.state.packet.dstIP).toBe(TOPOLOGY_CONSTANTS.serverD.ip);

    // Stage 4: Router R1 matches 10.0.2.0/24 via LPM and drops when TTL hits 0
    expect(ttlExpiredHistory[4]!.state.lpmSelectedPrefix).toBe('10.0.2.0/24');
    expect(ttlExpiredHistory[4]!.state.packet.ttl).toBe(0);
    expect(ttlExpiredHistory[4]!.state.deliveryStatus).toBe('dropped-ttl-exceeded');

    // Stage 5: Router R1 originates ICMP Time Exceeded back to Host A
    const finalState = ttlExpiredHistory[5]!.state;
    expect(finalState.deliveryStatus).toBe('dropped-ttl-exceeded');
    expect(finalState.icmpErrorGenerated).toContain('ICMP Time Exceeded');
  });

  it('completes full cross-subnet hop-by-hop delivery deterministically while rewriting L2 MACs and preserving end-to-end IPs', () => {
    const params = {
      destinationTarget: 'remote-subnet-host',
      arpCacheWarm: false,
      defaultGatewayConfigured: true,
      initialTtl: 64,
    };

    const historyA = computeHistory(arpPacketForwardingSimulation, params);
    const historyB = computeHistory(arpPacketForwardingSimulation, params);

    expect(historyA).toEqual(historyB);
    // Initial + 6 cross-subnet steps = 7 snapshots
    expect(historyA).toHaveLength(7);

    // Snapshot immutability check: Hop 1 snapshot (index 2) keeps Subnet A MACs and TTL = 64
    // even after Router R1 strips and rewrites headers in Steps 4–6
    const hop1State = historyA[2]!.state;
    expect(hop1State.frame.srcMAC).toBe(TOPOLOGY_CONSTANTS.hostA.mac);
    expect(hop1State.frame.dstMAC).toBe(TOPOLOGY_CONSTANTS.routerEth0.mac);
    expect(hop1State.packet.ttl).toBe(64);
    expect(hop1State.headerRewrittenByRouter).toBe(false);

    // Step 4: Router R1 LPM selects /24 over /16 and /0
    const routerState = historyA[4]!.state;
    expect(routerState.lpmSelectedPrefix).toBe('10.0.2.0/24');
    const matchedPrefixes = routerState.routerRoutingTable
      .filter((r) => r.matched)
      .map((r) => r.prefix);
    expect(matchedPrefixes).toEqual(['10.0.2.0/24', '10.0.0.0/16', '0.0.0.0/0']);

    // Step 6: Final delivery at Server D has rewritten Subnet B MACs, TTL = 63, and intact end-to-end IPs
    const finalState = historyA[6]!.state;
    expect(finalState.headerRewrittenByRouter).toBe(true);
    expect(finalState.previousHopFrame).toEqual({
      srcMAC: TOPOLOGY_CONSTANTS.hostA.mac,
      dstMAC: TOPOLOGY_CONSTANTS.routerEth0.mac,
      link: 'Subnet A (10.0.1.0/24)',
    });
    expect(finalState.frame.srcMAC).toBe(TOPOLOGY_CONSTANTS.routerEth1.mac);
    expect(finalState.frame.dstMAC).toBe(TOPOLOGY_CONSTANTS.serverD.mac);
    expect(finalState.packet.srcIP).toBe(TOPOLOGY_CONSTANTS.hostA.ip);
    expect(finalState.packet.dstIP).toBe(TOPOLOGY_CONSTANTS.serverD.ip);
    expect(finalState.packet.ttl).toBe(63);
    expect(finalState.arpExchangeCount).toBe(2);
    expect(finalState.deliveryStatus).toBe('delivered');
  });

  it('passes all SimulationLab validationRules on healthy cross-subnet delivery and fails on non-routed or dropped runs', () => {
    const simLab = routersConceptContent.labs['net-sim-arp-packet-forwarding']!.content as SimulationLab;
    expect(simLab.validationRules.length).toBeGreaterThanOrEqual(2);

    const sameLanFinal = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'same-lan-host',
      arpCacheWarm: false,
      defaultGatewayConfigured: true,
      initialTtl: 64,
    })[5]!.state;
    expect(simLab.validationRules.every((rule) => rule.check(sameLanFinal))).toBe(false);

    const ttlDropFinal = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'remote-subnet-host',
      arpCacheWarm: false,
      defaultGatewayConfigured: true,
      initialTtl: 1,
    })[5]!.state;
    expect(simLab.validationRules.every((rule) => rule.check(ttlDropFinal))).toBe(false);

    const crossSubnetDelivered = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'remote-subnet-host',
      arpCacheWarm: true,
      defaultGatewayConfigured: true,
      initialTtl: 64,
    })[6]!.state;
    expect(simLab.validationRules.every((rule) => rule.check(crossSubnetDelivered))).toBe(true);
  });

  it('sets router-originated L3 header fields on ICMP Time Exceeded and preserves TTL=1 on same-LAN switched hops', () => {
    const ttlExpiredHistory = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'remote-subnet-host',
      arpCacheWarm: false,
      defaultGatewayConfigured: true,
      initialTtl: 1,
    });
    const droppedStep = ttlExpiredHistory[4]!.state;
    expect(droppedStep.packet.ttl).toBe(0);
    expect(droppedStep.packet.dstIP).toBe('10.0.2.50');

    const icmpStep = ttlExpiredHistory[5]!.state;
    expect(icmpStep.packet.srcIP).toBe('10.0.1.1');
    expect(icmpStep.packet.dstIP).toBe('10.0.1.10');
    expect(icmpStep.packet.ttl).toBe(64);
    expect(icmpStep.packet.protocol).toContain('ICMP Time Exceeded');

    const sameLanTtl1 = computeHistory(arpPacketForwardingSimulation, {
      destinationTarget: 'same-lan-host',
      arpCacheWarm: true,
      defaultGatewayConfigured: false,
      initialTtl: 1,
    })[5]!.state;
    expect(sameLanTtl1.deliveryStatus).toBe('delivered');
    expect(sameLanTtl1.packet.ttl).toBe(1);
  });
});
