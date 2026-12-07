import { describe, expect, it } from 'vitest';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import {
  dnsResolutionSimulation,
  hasCleanDnsTransportDelivery,
  hasCompletedDnsLookup,
  hasResolvedRoutableIpv4,
} from './dns-resolution-simulation';

describe('dnsResolutionSimulation (net-sim-dns-resolution)', () => {
  it('exposes id net-sim-dns-resolution and all 3 required parameters', () => {
    expect(dnsResolutionSimulation.id).toBe('net-sim-dns-resolution');
    expect(dnsResolutionSimulation.parameters.map((p) => p.key)).toEqual([
      'cacheState',
      'recordChain',
      'responseSize',
    ]);
  });

  it('walks full cold-cache hierarchy (Stub → Recursive → Root → TLD → Authoritative) deterministically', () => {
    const params = {
      cacheState: 'cold-cache',
      recordChain: 'direct-a',
      responseSize: 'standard-udp',
    };

    const historyA = computeHistory(dnsResolutionSimulation, params);
    const historyB = computeHistory(dnsResolutionSimulation, params);
    expect(historyA).toEqual(historyB);
    expect(historyA).toHaveLength(5);

    // Immutability check: Step 2 (Root referral) still has resolvedIp === null
    expect(historyA[2]!.state.resolvedIp).toBeNull();
    expect(historyA[2]!.state.completed).toBe(false);

    const finalState = historyA.at(-1)!.state;
    expect(finalState.rcode).toBe('NOERROR');
    expect(finalState.resolvedIp).toBe('198.51.100.42');
    expect(finalState.effectiveTtlSeconds).toBe(300);
    expect(finalState.tcpFallbackUsed).toBe(false);
    expect(hasCompletedDnsLookup(finalState)).toBe(true);
    expect(hasResolvedRoutableIpv4(finalState)).toBe(true);
    expect(hasCleanDnsTransportDelivery(finalState)).toBe(true);
  });

  it('returns in 0 ms with 0 wire packets when os-cached is selected', () => {
    const history = computeHistory(dnsResolutionSimulation, {
      cacheState: 'os-cached',
      recordChain: 'direct-a',
      responseSize: 'standard-udp',
    });

    expect(history).toHaveLength(2);
    const finalState = history[1]!.state;
    expect(finalState.totalElapsedMs).toBe(0);
    expect(finalState.udpPacketsSent).toBe(0);
    expect(finalState.tcpFallbackUsed).toBe(false);
    expect(finalState.resolvedIp).toBe('198.51.100.42');
  });

  it('chases CNAME target to final A record and honors shortest chain TTL on cname-to-a', () => {
    const history = computeHistory(dnsResolutionSimulation, {
      cacheState: 'cold-cache',
      recordChain: 'cname-to-a',
      responseSize: 'standard-udp',
    });

    const finalState = history.at(-1)!.state;
    expect(finalState.canonicalTarget).toBe('edge.atlas-cdn.net');
    expect(finalState.resolvedIp).toBe('203.0.113.77');
    expect(finalState.effectiveTtlSeconds).toBe(60);
    expect(hasResolvedRoutableIpv4(finalState)).toBe(true);
  });

  it('models TC=1 UDP truncation followed by automatic TCP/53 fallback on large-tcp-fallback', () => {
    const history = computeHistory(dnsResolutionSimulation, {
      cacheState: 'cold-cache',
      recordChain: 'direct-a',
      responseSize: 'large-tcp-fallback',
    });

    // Step 4 receives TC=1 over UDP/53 -> pendingTruncatedRetry = true
    const truncatedStep = history[4]!.state;
    expect(truncatedStep.pendingTruncatedRetry).toBe(true);
    expect(truncatedStep.completed).toBe(false);
    expect(hasCleanDnsTransportDelivery(truncatedStep)).toBe(false);

    // Step 5 completes retry over TCP/53
    const finalState = history[5]!.state;
    expect(finalState.tcpFallbackUsed).toBe(true);
    expect(finalState.pendingTruncatedRetry).toBe(false);
    expect(finalState.resolvedIp).toBe('198.51.100.42');
    expect(finalState.hops.some((h) => h.transport === 'TCP/53')).toBe(true);
    expect(hasCompletedDnsLookup(finalState)).toBe(true);
    expect(hasResolvedRoutableIpv4(finalState)).toBe(true);
    expect(hasCleanDnsTransportDelivery(finalState)).toBe(true);
  });

  it('records negative SOA cache entry and fails routable-IP rule on nxdomain', () => {
    const history = computeHistory(dnsResolutionSimulation, {
      cacheState: 'resolver-cached',
      recordChain: 'nxdomain',
      responseSize: 'standard-udp',
    });

    const finalState = history.at(-1)!.state;
    expect(finalState.rcode).toBe('NXDOMAIN');
    expect(finalState.resolvedIp).toBeNull();
    expect(finalState.effectiveTtlSeconds).toBe(75);
    expect(hasCompletedDnsLookup(finalState)).toBe(true);
    expect(hasResolvedRoutableIpv4(finalState)).toBe(false);
    expect(hasCleanDnsTransportDelivery(finalState)).toBe(true);
  });

  it('tracks exact UDP packet counts and handles CNAME chaining, resolver-cached, and os-cached TCP/53 fallback edge cases', () => {
    const coldDirect = computeHistory(dnsResolutionSimulation, {
      cacheState: 'cold-cache',
      recordChain: 'direct-a',
      responseSize: 'standard-udp',
    }).at(-1)!.state;
    expect(coldDirect.udpPacketsSent).toBe(8);

    const coldCname = computeHistory(dnsResolutionSimulation, {
      cacheState: 'cold-cache',
      recordChain: 'cname-to-a',
      responseSize: 'standard-udp',
    }).at(-1)!.state;
    expect(coldCname.udpPacketsSent).toBe(10);

    const resolverHit = computeHistory(dnsResolutionSimulation, {
      cacheState: 'resolver-cached',
      recordChain: 'direct-a',
      responseSize: 'standard-udp',
    }).at(-1)!.state;
    expect(resolverHit.udpPacketsSent).toBe(2);

    const coldCnameTcpFallback = computeHistory(dnsResolutionSimulation, {
      cacheState: 'cold-cache',
      recordChain: 'cname-to-a',
      responseSize: 'large-tcp-fallback',
    }).at(-1)!.state;
    expect(coldCnameTcpFallback.tcpFallbackUsed).toBe(true);
    expect(coldCnameTcpFallback.resolvedIp).toBe('203.0.113.77');
    expect(coldCnameTcpFallback.hops.some((h) => h.to.includes('ns1.atlas-cdn.net'))).toBe(true);
    expect(coldCnameTcpFallback.hops.some((h) => h.transport === 'TCP/53')).toBe(true);
    expect(hasCleanDnsTransportDelivery(coldCnameTcpFallback)).toBe(true);

    const resolverTcpFallback = computeHistory(dnsResolutionSimulation, {
      cacheState: 'resolver-cached',
      recordChain: 'direct-a',
      responseSize: 'large-tcp-fallback',
    });
    expect(resolverTcpFallback[1]!.state.pendingTruncatedRetry).toBe(true);
    expect(resolverTcpFallback[2]!.state.tcpFallbackUsed).toBe(true);
    expect(hasCleanDnsTransportDelivery(resolverTcpFallback[2]!.state)).toBe(true);

    const osCachedLarge = computeHistory(dnsResolutionSimulation, {
      cacheState: 'os-cached',
      recordChain: 'direct-a',
      responseSize: 'large-tcp-fallback',
    }).at(-1)!.state;
    expect(osCachedLarge.udpPacketsSent).toBe(0);
    expect(osCachedLarge.tcpFallbackUsed).toBe(false);
    expect(hasCleanDnsTransportDelivery(osCachedLarge)).toBe(true);
  });
});
