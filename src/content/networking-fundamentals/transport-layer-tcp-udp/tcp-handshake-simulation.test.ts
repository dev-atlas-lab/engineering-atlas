import { describe, expect, it } from 'vitest';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import {
  hasCompletedGracefulTeardown,
  hasEstablishedTcpConnection,
  hasVerifiedReliablePayloadDelivery,
  tcpHandshakeSimulation,
} from './tcp-handshake-simulation';

describe('tcpHandshakeSimulation (net-sim-tcp-handshake)', () => {
  it('exposes id net-sim-tcp-handshake and expected parameters', () => {
    expect(tcpHandshakeSimulation.id).toBe('net-sim-tcp-handshake');
    expect(tcpHandshakeSimulation.parameters.map((p) => p.key)).toEqual([
      'scenario',
      'receiveWindowSegments',
    ]);
  });

  it('completes clean 3-way handshake, single-flight 1500B transfer, and graceful FIN/TIME_WAIT deterministically', () => {
    const params = { scenario: 'clean-transfer', receiveWindowSegments: 3 };
    const historyA = computeHistory(tcpHandshakeSimulation, params);
    const historyB = computeHistory(tcpHandshakeSimulation, params);

    expect(historyA).toEqual(historyB);
    // Initial + 5 steps = 6 snapshots
    expect(historyA).toHaveLength(6);

    // Immutability check: Step 1 (SYN_SENT) is not mutated by later steps
    expect(historyA[1]!.state.clientState).toBe('SYN_SENT');
    expect(historyA[1]!.state.handshakeCompleted).toBe(false);
    expect(historyA[1]!.state.segments).toHaveLength(1);

    // Step 3: ESTABLISHED with seq=1001, serverExpectedSeq=1001
    expect(historyA[3]!.state.clientState).toBe('ESTABLISHED');
    expect(historyA[3]!.state.serverState).toBe('ESTABLISHED');
    expect(historyA[3]!.state.clientNextSeq).toBe(1001);

    // Step 4: Data transfer pipelined in 1 flight with rwnd=3
    expect(historyA[4]!.state.bytesAckedByServer).toBe(1500);
    expect(historyA[4]!.state.maxInFlightSegmentsUsed).toBe(3);
    expect(historyA[4]!.state.windowConstrainedFlights).toBe(1);
    expect(historyA[4]!.state.clientNextSeq).toBe(2501);

    // Step 5: FIN teardown -> client TIME_WAIT (2502), server CLOSED (5002)
    const finalState = historyA[5]!.state;
    expect(finalState.clientState).toBe('TIME_WAIT');
    expect(finalState.serverState).toBe('CLOSED');
    expect(finalState.clientNextSeq).toBe(2502);
    expect(finalState.serverNextSeq).toBe(5002);
    expect(finalState.outcome).toBe('completed-cleanly');
    expect(hasEstablishedTcpConnection(finalState)).toBe(true);
    expect(hasVerifiedReliablePayloadDelivery(finalState)).toBe(true);
    expect(hasCompletedGracefulTeardown(finalState)).toBe(true);
  });

  it('throttles unacknowledged in-flight segments across multiple flights when receiveWindowSegments is reduced', () => {
    const win1History = computeHistory(tcpHandshakeSimulation, {
      scenario: 'clean-transfer',
      receiveWindowSegments: 1,
    });
    const step4 = win1History[4]!.state;
    expect(step4.receiveWindowBytes).toBe(500);
    expect(step4.maxInFlightSegmentsUsed).toBe(1);
    expect(step4.windowConstrainedFlights).toBe(3);
    expect(step4.bytesAckedByServer).toBe(1500);
  });

  it('recovers from lost Segment #1 via Duplicate ACKs and retransmission on data-segment-lost', () => {
    const lossHistory = computeHistory(tcpHandshakeSimulation, {
      scenario: 'data-segment-lost',
      receiveWindowSegments: 3,
    });

    // Step 2: Segment #1 dropped, serverExpectedSeq stays stuck at 1001 with 0 acked bytes
    const lossState = lossHistory[2]!.state;
    expect(lossState.serverExpectedSeq).toBe(1001);
    expect(lossState.bytesAckedByServer).toBe(0);
    expect(
      lossState.segments.some((s) => s.verdict === 'dropped' && s.seq === 1001),
    ).toBe(true);
    expect(
      lossState.segments.filter((s) => s.direction === 'server-to-client' && s.ack === 1001)
        .length,
    ).toBeGreaterThanOrEqual(3); // SYN-ACK (ack=1001) + 2 Duplicate ACKs (ack=1001)

    // Step 3: Retransmits seq=1001 and jumps cumulative ACK to 2501
    const recoveredState = lossHistory[3]!.state;
    expect(recoveredState.retransmissions).toBe(1);
    expect(recoveredState.bytesAckedByServer).toBe(1500);
    expect(recoveredState.serverExpectedSeq).toBe(2501);

    // Step 4: Graceful close after recovery passes all validation rules
    const finalState = lossHistory[4]!.state;
    expect(finalState.outcome).toBe('recovered-via-retransmission');
    expect(hasEstablishedTcpConnection(finalState)).toBe(true);
    expect(hasVerifiedReliablePayloadDelivery(finalState)).toBe(true);
    expect(hasCompletedGracefulTeardown(finalState)).toBe(true);
  });

  it('models exponential SYN retries and ETIMEDOUT on syn-dropped without establishing a connection', () => {
    const synDropHistory = computeHistory(tcpHandshakeSimulation, {
      scenario: 'syn-dropped',
      receiveWindowSegments: 3,
    });

    const finalState = synDropHistory.at(-1)!.state;
    expect(finalState.outcome).toBe('connection-timeout');
    expect(finalState.clientState).toBe('CLOSED');
    expect(finalState.serverState).toBe('LISTEN');
    expect(finalState.retransmissions).toBe(2);
    expect(finalState.rtoMs).toBe(4000);
    expect(hasEstablishedTcpConnection(finalState)).toBe(false);
    expect(hasVerifiedReliablePayloadDelivery(finalState)).toBe(false);
    expect(hasCompletedGracefulTeardown(finalState)).toBe(false);
  });

  it('models immediate 1-RTT TCP RST (ECONNREFUSED) with zero retries on port-closed-rst', () => {
    const rstHistory = computeHistory(tcpHandshakeSimulation, {
      scenario: 'port-closed-rst',
      receiveWindowSegments: 3,
    });

    expect(rstHistory[0]!.state.serverState).toBe('CLOSED');
    const finalState = rstHistory.at(-1)!.state;
    expect(finalState.outcome).toBe('refused-rst');
    expect(finalState.retransmissions).toBe(0);
    expect(finalState.segments).toHaveLength(2);
    expect(finalState.segments[1]!.flags).toBe('RST, ACK');
    expect(finalState.segments[1]!.ack).toBe(1001);
    expect(hasEstablishedTcpConnection(finalState)).toBe(false);
    expect(hasCompletedGracefulTeardown(finalState)).toBe(false);
  });

  it('clamps out-of-range parameters safely', () => {
    const clamped = computeHistory(tcpHandshakeSimulation, {
      scenario: 'unknown-mode',
      receiveWindowSegments: 99,
    });
    expect(clamped[0]!.state.scenario).toBe('clean-transfer');
    expect(clamped[0]!.state.receiveWindowSegments).toBe(4);
    expect(clamped[0]!.state.receiveWindowBytes).toBe(2000);
  });

  it('handles data-segment-lost under rwnd=1 (RTO, zero dup-ACKs) and rwnd=2 (ACK 2001 frees window before Seg #3)', () => {
    const win1Loss = computeHistory(tcpHandshakeSimulation, {
      scenario: 'data-segment-lost',
      receiveWindowSegments: 1,
    });
    // Step 2: only SYN-ACK had ack=1001; no duplicate ACKs generated when rwnd=1
    const dupAcksWin1 = win1Loss[2]!.state.segments.filter(
      (s) => s.direction === 'server-to-client' && s.ack === 1001,
    );
    expect(dupAcksWin1).toHaveLength(1);
    expect(win1Loss[3]!.state.rtoMs).toBe(2000);
    expect(win1Loss[3]!.state.bytesAckedByServer).toBe(1500);

    const win2Loss = computeHistory(tcpHandshakeSimulation, {
      scenario: 'data-segment-lost',
      receiveWindowSegments: 2,
    });
    const segs = win2Loss[3]!.state.segments;
    const ack2001 = segs.find((s) => s.direction === 'server-to-client' && s.ack === 2001);
    const seg3 = segs.find((s) => s.direction === 'client-to-server' && s.seq === 2001);
    expect(ack2001).toBeDefined();
    expect(seg3).toBeDefined();
    expect(ack2001!.index).toBeLessThan(seg3!.index);
  });
});
