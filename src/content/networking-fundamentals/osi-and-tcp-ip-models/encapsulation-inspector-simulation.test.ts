import { describe, expect, it } from 'vitest';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import {
  encapsulationInspectorSimulation,
  isEncapsulationDelivered,
  isMtuCheckExplicit,
  isRouterIdentityInvariantMet,
} from './encapsulation-inspector-simulation';

describe('encapsulationInspectorSimulation (net-sim-encapsulation-inspector)', () => {
  it('exposes the expected simulation id and 5 user-controllable parameters', () => {
    expect(encapsulationInspectorSimulation.id).toBe('net-sim-encapsulation-inspector');
    expect(encapsulationInspectorSimulation.parameters.map((p) => p.key)).toEqual([
      'modelView',
      'appProtocol',
      'payloadBytes',
      'linkMtu',
      'dontFragment',
    ]);
  });

  it('produces deterministic step-by-step history and preserves earlier snapshots immutably', () => {
    const params = {
      modelView: 'osi',
      appProtocol: 'https',
      payloadBytes: 512,
      linkMtu: 1500,
      dontFragment: true,
    };

    const historyA = computeHistory(encapsulationInspectorSimulation, params);
    const historyB = computeHistory(encapsulationInspectorSimulation, params);

    expect(historyA).toEqual(historyB);
    // Initial + 7 deterministic steps = 8 history entries
    expect(historyA).toHaveLength(8);

    // Snapshot immutability check: sender-datalink-physical (index 4) still has LAN 1 MACs & TTL=64
    // even after router-hop (index 5) and receiver-application (index 7) run.
    const senderWireState = historyA[4]!.state;
    const routerHopState = historyA[5]!.state;
    const finalState = historyA[7]!.state;

    expect(senderWireState.stage).toBe('sender-datalink-physical');
    expect(senderWireState.totalBytesAtStage).toBe(512 + 22 + 20 + 20 + 18); // 592 B
    expect(senderWireState.routerRewrite).toBeNull();

    expect(routerHopState.stage).toBe('router-hop');
    expect(isRouterIdentityInvariantMet(routerHopState)).toBe(true);
    expect(routerHopState.routerRewrite?.ingressTtl).toBe(64);
    expect(routerHopState.routerRewrite?.egressTtl).toBe(63);
    expect(routerHopState.routerRewrite?.preservedSrcIp).toBe('10.10.1.25');
    expect(routerHopState.routerRewrite?.preservedDstIp).toBe('203.0.113.50');
    expect(routerHopState.routerRewrite?.preservedDstPort).toBe(443);

    expect(finalState.deliveredToApplication).toBe(true);
    expect(finalState.totalBytesAtStage).toBe(512);
    expect(isEncapsulationDelivered(finalState)).toBe(true);
    expect(isMtuCheckExplicit(finalState)).toBe(true);
  });

  it('triggers ICMP Fragmentation Needed drop when L3 packet exceeds linkMtu with DF=1', () => {
    // 1400 payload + 22 TLS + 20 TCP + 20 IP = 1462 B > 1400 B VPN tunnel MTU
    const history = computeHistory(encapsulationInspectorSimulation, {
      modelView: 'tcp-ip',
      appProtocol: 'https',
      payloadBytes: 1400,
      linkMtu: 1400,
      dontFragment: true,
    });

    const routerState = history[5]!.state;
    const finalState = history[7]!.state;

    expect(routerState.mtu.ipPacketBytes).toBe(1462);
    expect(routerState.mtu.exceedsMtu).toBe(true);
    expect(routerState.mtu.droppedByMtu).toBe(true);
    expect(routerState.mtu.icmpError).toContain('Fragmentation Needed');

    expect(finalState.deliveredToApplication).toBe(false);
    expect(isEncapsulationDelivered(finalState)).toBe(false);
    expect(isMtuCheckExplicit(finalState)).toBe(true);
  });

  it('fragments IPv4 packet across the router hop when L3 packet exceeds linkMtu with DF=0', () => {
    // 1480 payload + 20 TCP + 20 IP = 1520 B > 1500 B standard MTU, DF=0 allows fragmentation
    const history = computeHistory(encapsulationInspectorSimulation, {
      modelView: 'osi',
      appProtocol: 'http',
      payloadBytes: 1480,
      linkMtu: 1500,
      dontFragment: false,
    });

    const routerState = history[5]!.state;
    const finalState = history[7]!.state;

    expect(routerState.mtu.ipPacketBytes).toBe(1520);
    expect(routerState.mtu.droppedByMtu).toBe(false);
    expect(routerState.mtu.fragmentedAtRouter).toBe(true);
    expect(routerState.mtu.fragmentCount).toBe(2);
    expect(finalState.deliveredToApplication).toBe(true);
    expect(isMtuCheckExplicit(finalState)).toBe(true);
  });

  it('models 8-byte UDP header for dns-query and clamps out-of-bounds payloadBytes safely', () => {
    const lowHistory = computeHistory(encapsulationInspectorSimulation, {
      modelView: 'tcp-ip',
      appProtocol: 'dns-query',
      payloadBytes: 10, // below min 64 -> clamped to 64
      linkMtu: 9000,
      dontFragment: true,
    });

    const l4State = lowHistory[2]!.state;
    expect(l4State.payloadBytes).toBe(64);
    expect(l4State.currentPdu).toBe('Datagram');
    expect(l4State.totalBytesAtStage).toBe(64 + 8); // 64 B payload + 8 B UDP

    const highHistory = computeHistory(encapsulationInspectorSimulation, {
      modelView: 'osi',
      appProtocol: 'http',
      payloadBytes: 99999, // above max 1480 -> clamped to 1480
      linkMtu: 9000,
      dontFragment: true,
    });
    expect(highHistory[0]!.state.payloadBytes).toBe(1480);
    expect(highHistory[7]!.state.deliveredToApplication).toBe(true);
  });

  it('enforces exact MTU boundaries for HTTP and HTTPS and reports per-fragment Total Length bounds when DF=0', () => {
    // Plaintext HTTP: payload 1460 + 20 TCP + 20 IP = 1500 B (passes 1500 MTU) vs 1461 -> 1501 B (drops)
    const httpExactFit = computeHistory(encapsulationInspectorSimulation, {
      modelView: 'osi',
      appProtocol: 'http',
      payloadBytes: 1460,
      linkMtu: 1500,
      dontFragment: true,
    });
    expect(httpExactFit[5]!.state.mtu.ipPacketBytes).toBe(1500);
    expect(httpExactFit[5]!.state.mtu.exceedsMtu).toBe(false);
    expect(httpExactFit[7]!.state.deliveredToApplication).toBe(true);

    const httpOverBy1 = computeHistory(encapsulationInspectorSimulation, {
      modelView: 'osi',
      appProtocol: 'http',
      payloadBytes: 1461,
      linkMtu: 1500,
      dontFragment: true,
    });
    expect(httpOverBy1[5]!.state.mtu.ipPacketBytes).toBe(1501);
    expect(httpOverBy1[5]!.state.mtu.droppedByMtu).toBe(true);
    expect(httpOverBy1[7]!.state.deliveredToApplication).toBe(false);

    // HTTPS: payload 1438 + 22 TLS + 20 TCP + 20 IP = 1500 B vs 1439 -> 1501 B
    const httpsExactFit = computeHistory(encapsulationInspectorSimulation, {
      modelView: 'osi',
      appProtocol: 'https',
      payloadBytes: 1438,
      linkMtu: 1500,
      dontFragment: true,
    });
    expect(httpsExactFit[5]!.state.mtu.ipPacketBytes).toBe(1500);
    expect(httpsExactFit[7]!.state.deliveredToApplication).toBe(true);

    const httpsOverBy1 = computeHistory(encapsulationInspectorSimulation, {
      modelView: 'osi',
      appProtocol: 'https',
      payloadBytes: 1439,
      linkMtu: 1500,
      dontFragment: true,
    });
    expect(httpsOverBy1[5]!.state.mtu.droppedByMtu).toBe(true);

    // Fragmented DF=0 reports per-fragment bounds <= linkMtu with changedAtRouter: true
    const fragState = computeHistory(encapsulationInspectorSimulation, {
      modelView: 'osi',
      appProtocol: 'http',
      payloadBytes: 1480,
      linkMtu: 1500,
      dontFragment: false,
    })[5]!.state;
    const ipUnit = fragState.unitsOnStack.find((u) => u.id === 'ip-header');
    const totalLenField = ipUnit?.fields.find((f) => f.name === 'Total Length');
    expect(totalLenField?.changedAtRouter).toBe(true);
    expect(totalLenField?.value).toContain('Frag 1: 1500 B, Last: 40 B');
  });
});
