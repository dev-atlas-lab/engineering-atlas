import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import {
  httpRequestLifecycleSimulation,
  isFailureAccuratelyAttributed,
  isHealthyEncryptedResponse,
} from './http-request-lifecycle-simulation';
import { renderHttpRequestLifecycleState } from './http-request-lifecycle-view';

describe('httpRequestLifecycleSimulation (net-sim-http-request-lifecycle)', () => {
  it('exposes the expected simulation id and 3 user-controllable parameters', () => {
    expect(httpRequestLifecycleSimulation.id).toBe('net-sim-http-request-lifecycle');
    expect(httpRequestLifecycleSimulation.parameters.map((p) => p.key)).toEqual([
      'protocolScheme',
      'failureInjection',
      'arpAndDnsWarm',
    ]);
  });

  it('completes a full 8-stage HTTPS request deterministically without mutating prior snapshots', () => {
    const params = {
      protocolScheme: 'https',
      failureInjection: 'none',
      arpAndDnsWarm: false,
    };

    const historyA = computeHistory(httpRequestLifecycleSimulation, params);
    const historyB = computeHistory(httpRequestLifecycleSimulation, params);

    expect(historyA).toEqual(historyB);
    // Initial + 8 chronological steps = 9 history snapshots
    expect(historyA).toHaveLength(9);

    // Immutability check: TCP stage (index 3) still has tlsState === 'PENDING' and httpStatus === null
    expect(historyA[3]!.state.stage).toBe('tcp-handshake');
    expect(historyA[3]!.state.tcpState).toBe('ESTABLISHED');
    expect(historyA[3]!.state.tlsState).toBe('PENDING');
    expect(historyA[3]!.state.httpStatus).toBeNull();

    // ARP stage resolves gateway MAC (00:1c:73:aa:bb:01), not server MAC
    expect(historyA[2]!.state.resolvedGatewayMac).toBe('00:1c:73:aa:bb:01');

    const finalState = historyA[8]!.state;
    expect(finalState.completedHealthy200).toBe(true);
    expect(finalState.httpStatus).toBe(200);
    expect(finalState.tlsState).toBe('ESTABLISHED_TLS13');
    // 2 DNS + 2 ARP + 3 TCP + 3 TLS + 1 Req + 2 Resp = 13 wire packets
    expect(finalState.wirePacketsEmitted).toBe(13);
    expect(isHealthyEncryptedResponse(finalState)).toBe(true);
    expect(isFailureAccuratelyAttributed(finalState)).toBe(true);
  });

  it('skips wire packets for DNS and ARP when arpAndDnsWarm is enabled', () => {
    const warmHistory = computeHistory(httpRequestLifecycleSimulation, {
      protocolScheme: 'https',
      failureInjection: 'none',
      arpAndDnsWarm: true,
    });

    expect(warmHistory[1]!.state.resolvedServerIp).toBe('198.51.100.42');
    expect(warmHistory[1]!.state.wirePacketsEmitted).toBe(0);
    expect(warmHistory[2]!.state.resolvedGatewayMac).toBe('00:1c:73:aa:bb:01');
    expect(warmHistory[2]!.state.wirePacketsEmitted).toBe(0);
    // Saves 4 packets (2 DNS + 2 ARP) -> 9 wire packets total
    expect(warmHistory[8]!.state.wirePacketsEmitted).toBe(9);
  });

  it('bypasses TLS handshake on plaintext HTTP and fails the encrypted-transport validation check', () => {
    const httpHistory = computeHistory(httpRequestLifecycleSimulation, {
      protocolScheme: 'http',
      failureInjection: 'none',
      arpAndDnsWarm: false,
    });

    const finalState = httpHistory[8]!.state;
    expect(finalState.completedHealthy200).toBe(true);
    expect(finalState.tlsState).toBe('NOT_APPLICABLE');
    expect(isHealthyEncryptedResponse(finalState)).toBe(false);
    expect(isFailureAccuratelyAttributed(finalState)).toBe(true);
  });

  it('halts downstream TCP, TLS, and HTTP stages when dns-timeout is injected', () => {
    const dnsFailHistory = computeHistory(httpRequestLifecycleSimulation, {
      protocolScheme: 'https',
      failureInjection: 'dns-timeout',
      arpAndDnsWarm: false,
    });

    const finalState = dnsFailHistory[8]!.state;
    expect(finalState.resolvedServerIp).toBeNull();
    expect(finalState.tcpState).toBe('CLOSED');
    expect(finalState.httpStatus).toBeNull();
    expect(finalState.completedHealthy200).toBe(false);
    expect(finalState.failure?.code).toBe('dns-timeout');
    expect(isHealthyEncryptedResponse(finalState)).toBe(false);
    expect(isFailureAccuratelyAttributed(finalState)).toBe(true);
  });

  it('completes TCP handshake then aborts before sending HTTP headers on tls-cert-expired', () => {
    const tlsFailHistory = computeHistory(httpRequestLifecycleSimulation, {
      protocolScheme: 'https',
      failureInjection: 'tls-cert-expired',
      arpAndDnsWarm: true,
    });

    expect(tlsFailHistory[3]!.state.tcpState).toBe('ESTABLISHED');
    expect(tlsFailHistory[4]!.state.tlsState).toBe('ALERT_CERT_EXPIRED');
    expect(tlsFailHistory[4]!.state.tcpState).toBe('CLOSED_ABORTED');

    const finalState = tlsFailHistory[8]!.state;
    expect(finalState.httpStatus).toBeNull();
    expect(finalState.completedHealthy200).toBe(false);
    expect(finalState.failure?.code).toBe('tls-cert-expired');
    expect(isFailureAccuratelyAttributed(finalState)).toBe(true);
  });

  it('delivers an HTTP 502 response over healthy TCP and TLS when http-502-upstream is injected', () => {
    const upstreamFailHistory = computeHistory(httpRequestLifecycleSimulation, {
      protocolScheme: 'https',
      failureInjection: 'http-502-upstream',
      arpAndDnsWarm: true,
    });

    const finalState = upstreamFailHistory[8]!.state;
    expect(finalState.tcpState).toBe('ESTABLISHED');
    expect(finalState.tlsState).toBe('ESTABLISHED_TLS13');
    expect(finalState.httpStatus).toBe(502);
    expect(finalState.completedHealthy200).toBe(false);
    expect(finalState.failure?.code).toBe('http-502-upstream');
    expect(isHealthyEncryptedResponse(finalState)).toBe(false);
    expect(isFailureAccuratelyAttributed(finalState)).toBe(true);
  });

  it('uses relative Seq=1 on plaintext HTTP, ignores tls-cert-expired on HTTP, aligns TTL=62 on return, and styles passed stages before a failure', () => {
    const httpsReq = computeHistory(httpRequestLifecycleSimulation, {
      protocolScheme: 'https',
      failureInjection: 'none',
      arpAndDnsWarm: false,
    });
    expect(httpsReq[5]!.state.currentExchange.l4Summary).toContain('Seq=184');
    expect(httpsReq[8]!.state.currentExchange.l3Summary).toContain('TTL=62');

    const httpWithTlsFault = computeHistory(httpRequestLifecycleSimulation, {
      protocolScheme: 'http',
      failureInjection: 'tls-cert-expired',
      arpAndDnsWarm: false,
    });
    expect(httpWithTlsFault[5]!.state.currentExchange.l4Summary).toContain('Seq=1 ');
    const finalHttp = httpWithTlsFault[8]!.state;
    expect(finalHttp.completedHealthy200).toBe(true);
    expect(isFailureAccuratelyAttributed(finalHttp)).toBe(true);

    const tlsFailFinal = computeHistory(httpRequestLifecycleSimulation, {
      protocolScheme: 'https',
      failureInjection: 'tls-cert-expired',
      arpAndDnsWarm: true,
    })[8]!.state;
    render(renderHttpRequestLifecycleState(tlsFailFinal));
    expect(screen.getByText('1. DNS').className).toContain('border-success/40');
    expect(screen.getByText('3. TCP').className).toContain('border-success/40');
    expect(screen.getByText('4. TLS').className).toContain('border-error');
  });
});
