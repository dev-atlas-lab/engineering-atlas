import type {
  SimulationDefinition,
  SimulationParams,
  SimulationStep,
} from '../../../engines/simulation/types';

export type TcpScenarioId =
  | 'clean-transfer'
  | 'syn-dropped'
  | 'data-segment-lost'
  | 'port-closed-rst';

export type TcpEndpointState =
  | 'CLOSED'
  | 'LISTEN'
  | 'SYN_SENT'
  | 'SYN_RECEIVED'
  | 'ESTABLISHED'
  | 'FIN_WAIT_1'
  | 'FIN_WAIT_2'
  | 'CLOSE_WAIT'
  | 'LAST_ACK'
  | 'TIME_WAIT';

export type SegmentVerdict = 'delivered' | 'dropped' | 'retransmitted' | 'rst-rejected';

export interface TcpWireSegment {
  readonly index: number;
  readonly direction: 'client-to-server' | 'server-to-client';
  readonly flags: string;
  readonly seq: number;
  readonly ack: number | null;
  readonly lengthBytes: number;
  readonly advertisedWindowBytes: number;
  readonly verdict: SegmentVerdict;
  readonly summary: string;
}

export type TcpSimulationOutcome =
  | 'in-progress'
  | 'completed-cleanly'
  | 'recovered-via-retransmission'
  | 'connection-timeout'
  | 'refused-rst';

export interface TcpHandshakeState {
  readonly scenario: TcpScenarioId;
  readonly receiveWindowSegments: number;
  readonly receiveWindowBytes: number;
  readonly mssBytes: number;
  readonly clientIsn: number;
  readonly serverIsn: number | null;
  readonly clientState: TcpEndpointState;
  readonly serverState: TcpEndpointState;
  readonly clientNextSeq: number;
  readonly serverNextSeq: number | null;
  readonly serverExpectedSeq: number | null;
  readonly bytesAckedByServer: number;
  readonly totalPayloadBytes: number;
  readonly maxInFlightSegmentsUsed: number;
  readonly windowConstrainedFlights: number;
  readonly retransmissions: number;
  readonly rtoMs: number;
  readonly handshakeCompleted: boolean;
  readonly gracefulTeardownCompleted: boolean;
  readonly segments: readonly TcpWireSegment[];
  readonly kernelVsAppNote: string;
  readonly diagnosticNote: string;
  readonly outcome: TcpSimulationOutcome;
}

const CLIENT_ISN = 1000;
const SERVER_ISN = 5000;
const SEGMENT_BYTES = 500;
const TOTAL_PAYLOAD_BYTES = 1500; // 3 segments of 500 bytes

const VALID_SCENARIOS: readonly TcpScenarioId[] = [
  'clean-transfer',
  'syn-dropped',
  'data-segment-lost',
  'port-closed-rst',
];

export function readTcpSimConfig(params: SimulationParams): {
  scenario: TcpScenarioId;
  receiveWindowSegments: number;
} {
  const rawScenario = String(params.scenario ?? 'clean-transfer');
  const scenario: TcpScenarioId = (VALID_SCENARIOS as readonly string[]).includes(rawScenario)
    ? (rawScenario as TcpScenarioId)
    : 'clean-transfer';

  const rawWin = Number(params.receiveWindowSegments ?? 3);
  const clampedWin = Number.isFinite(rawWin)
    ? Math.max(1, Math.min(4, Math.round(rawWin)))
    : 3;

  return { scenario, receiveWindowSegments: clampedWin };
}

function appendSegments(
  state: TcpHandshakeState,
  additions: Omit<TcpWireSegment, 'index'>[],
  patch: Partial<TcpHandshakeState>,
): TcpHandshakeState {
  const startIdx = state.segments.length + 1;
  const numbered: TcpWireSegment[] = additions.map((seg, offset) => ({
    ...seg,
    index: startIdx + offset,
  }));
  return {
    ...state,
    ...patch,
    segments: [...state.segments, ...numbered],
  };
}

function buildCleanTransferSteps(rwndSegs: number, rwndBytes: number): SimulationStep<TcpHandshakeState>[] {
  const flightsNeeded = Math.ceil(3 / rwndSegs);
  const maxInFlight = Math.min(3, rwndSegs);

  return [
    {
      id: 'step-syn',
      label: '1. Client sends SYN (ISN = 1000)',
      description:
        'Client picks a randomized Initial Sequence Number (seq = 1000), sets the SYN flag (consuming 1 logical sequence number), and transitions CLOSED → SYN_SENT.',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'client-to-server',
              flags: 'SYN',
              seq: CLIENT_ISN,
              ack: null,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'Active open to :443 — proposes client ISN 1000 and MSS 500B',
            },
          ],
          {
            clientState: 'SYN_SENT',
            clientNextSeq: CLIENT_ISN + 1,
            diagnosticNote:
              'SYN consumes 1 phantom sequence offset (1000 → 1001) so the SYN control flag itself can be reliably acknowledged.',
          },
        ),
    },
    {
      id: 'step-syn-ack',
      label: '2. Server replies SYN-ACK (ISN = 5000, ack = 1001)',
      description:
        'Listening server accepts the SYN, picks its own ISN (seq = 5000), acknowledges client SYN via ack = 1001, advertises receive window rwnd, and enters SYN_RECEIVED.',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'server-to-client',
              flags: 'SYN, ACK',
              seq: SERVER_ISN,
              ack: CLIENT_ISN + 1,
              lengthBytes: 0,
              advertisedWindowBytes: rwndBytes,
              verdict: 'delivered',
              summary: `Acknowledges client SYN (ack=1001), proposes server ISN 5000, advertises rwnd=${rwndBytes}B (${rwndSegs} segs)`,
            },
          ],
          {
            serverIsn: SERVER_ISN,
            serverState: 'SYN_RECEIVED',
            serverNextSeq: SERVER_ISN + 1,
            serverExpectedSeq: CLIENT_ISN + 1,
            diagnosticNote: `Server advertises receive window rwnd = ${rwndBytes} bytes (${rwndSegs} × 500B segments).`,
          },
        ),
    },
    {
      id: 'step-ack-established',
      label: '3. Client sends ACK (seq = 1001, ack = 5001) → ESTABLISHED',
      description:
        'Client acknowledges server ISN (ack = 5001). Both endpoints enter ESTABLISHED with synchronized full-duplex sequence counters.',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'client-to-server',
              flags: 'ACK',
              seq: CLIENT_ISN + 1,
              ack: SERVER_ISN + 1,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'Completes 3-way handshake; server moves socket to accept() queue',
            },
          ],
          {
            clientState: 'ESTABLISHED',
            serverState: 'ESTABLISHED',
            handshakeCompleted: true,
            diagnosticNote:
              '1 full RTT elapsed before any application payload byte left the client — the baseline setup cost of TCP.',
          },
        ),
    },
    {
      id: 'step-data-transfer',
      label: `4. Data transfer (1,500B across ${flightsNeeded} window-bounded flight${flightsNeeded > 1 ? 's' : ''}) & cumulative ACK`,
      description:
        rwndSegs >= 3
          ? `Because rwnd = ${rwndBytes}B (${rwndSegs} segments), the client pipelines all 3 × 500B segments (seq 1001..2500) in one flight and receives cumulative ack = 2501.`
          : `Because rwnd = ${rwndBytes}B (${rwndSegs} segment${rwndSegs === 1 ? '' : 's'}), flow control caps unacknowledged bytes in flight to ${rwndBytes}B across ${flightsNeeded} flights until server ACKs free receive-buffer space.`,
      apply: (state) => {
        const segs: Omit<TcpWireSegment, 'index'>[] = [];
        let cursor = CLIENT_ISN + 1; // 1001
        let remainingSegs = 3;
        while (remainingSegs > 0) {
          const batch = Math.min(remainingSegs, rwndSegs);
          for (let i = 0; i < batch; i++) {
            segs.push({
              direction: 'client-to-server',
              flags: 'PSH, ACK',
              seq: cursor,
              ack: SERVER_ISN + 1,
              lengthBytes: SEGMENT_BYTES,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: `Payload bytes [${cursor}..${cursor + SEGMENT_BYTES - 1}] (in-flight cap: ${rwndSegs} seg)`,
            });
            cursor += SEGMENT_BYTES;
          }
          remainingSegs -= batch;
          segs.push({
            direction: 'server-to-client',
            flags: 'ACK',
            seq: SERVER_ISN + 1,
            ack: cursor,
            lengthBytes: 0,
            advertisedWindowBytes: rwndBytes,
            verdict: 'delivered',
            summary: `Cumulative ACK ack=${cursor} — kernel Recv-Q buffered up to byte ${cursor - 1}; rwnd replenished to ${rwndBytes}B`,
          });
        }

        return appendSegments(state, segs, {
          clientNextSeq: cursor,
          serverExpectedSeq: cursor,
          bytesAckedByServer: TOTAL_PAYLOAD_BYTES,
          maxInFlightSegmentsUsed: maxInFlight,
          windowConstrainedFlights: flightsNeeded,
          kernelVsAppNote:
            'CRITICAL BOUNDARY: Server kernel sending ack=2501 ONLY proves those 1,500 bytes entered the OS kernel socket receive buffer (Recv-Q). If the server process deadlocks before read() or crashes before committing to Postgres, TCP ACK was already sent — only an Layer 7 HTTP 200/201 response proves application-level completion!',
          diagnosticNote:
            rwndSegs >= 3
              ? 'Full 3-segment burst fit inside rwnd in 1 RTT without flow-control stalls.'
              : `Small receive window (rwnd=${rwndBytes}B) throttled sender to ${maxInFlight} segment(s) per RTT (${flightsNeeded} flights total).`,
        });
      },
    },
    {
      id: 'step-graceful-fin-teardown',
      label: '5. Graceful FIN/ACK teardown (coalesced 3-packet) & TIME_WAIT',
      description:
        'Client initiates close with FIN (seq = 2501), server coalesces its ACK (2502) and FIN (seq = 5001) into a single FIN+ACK (yielding a 3-packet exchange instead of a 4-way half-close), and client enters TIME_WAIT (2×MSL) after sending final ACK (5002).',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'client-to-server',
              flags: 'FIN, ACK',
              seq: 2501,
              ack: 5001,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'Client close() → FIN consumes 1 sequence offset (2501 → 2502)',
            },
            {
              direction: 'server-to-client',
              flags: 'FIN, ACK',
              seq: 5001,
              ack: 2502,
              lengthBytes: 0,
              advertisedWindowBytes: rwndBytes,
              verdict: 'delivered',
              summary: 'Server acknowledges client FIN (ack=2502) and closes its half-stream (seq=5001)',
            },
            {
              direction: 'client-to-server',
              flags: 'ACK',
              seq: 2502,
              ack: 5002,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'Final ACK (ack=5002); client holds 5-tuple in TIME_WAIT to absorb stray duplicates',
            },
          ],
          {
            clientState: 'TIME_WAIT',
            serverState: 'CLOSED',
            clientNextSeq: 2502,
            serverNextSeq: 5002,
            gracefulTeardownCompleted: true,
            outcome: 'completed-cleanly',
            diagnosticNote:
              'Active closer (client) enters TIME_WAIT for ~60s (Linux) so delayed segments from this 5-tuple cannot corrupt a future connection reusing the same ephemeral port.',
          },
        ),
    },
  ];
}

function buildSynDroppedSteps(rwndBytes: number): SimulationStep<TcpHandshakeState>[] {
  return [
    {
      id: 'step-syn-attempt-1',
      label: '1. Client sends initial SYN (seq = 1000) → silently dropped',
      description:
        'Client transmits SYN to :443 and enters SYN_SENT, but an upstream security group or routing blackhole silently drops the packet without sending RST or ICMP.',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'client-to-server',
              flags: 'SYN',
              seq: CLIENT_ISN,
              ack: null,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'dropped',
              summary: 'Silent firewall/SG DROP — server never sees SYN; zero feedback returned to client',
            },
          ],
          {
            clientState: 'SYN_SENT',
            serverState: 'LISTEN',
            clientNextSeq: CLIENT_ISN + 1,
            diagnosticNote:
              'Because nothing returned on the wire, the client kernel must wait out its initial Retransmission Timeout (RTO = 1000 ms).',
          },
        ),
    },
    {
      id: 'step-syn-retransmit-backoff',
      label: '2. RTO expires (1,000 ms → 2,000 ms): exponential backoff SYN retries',
      description:
        'Client kernel retransmits SYN (seq = 1000) after 1.0s and again after 2.0s (doubling RTO each attempt per Linux tcp_syn_retries), all silently dropped.',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'client-to-server',
              flags: 'SYN',
              seq: CLIENT_ISN,
              ack: null,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'retransmitted',
              summary: 'SYN Retry #1 after 1,000 ms RTO — still silently dropped by firewall',
            },
            {
              direction: 'client-to-server',
              flags: 'SYN',
              seq: CLIENT_ISN,
              ack: null,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'retransmitted',
              summary: 'SYN Retry #2 after 2,000 ms backoff RTO — still silently dropped',
            },
          ],
          {
            retransmissions: 2,
            rtoMs: 4000,
            diagnosticNote: `Server socket remains idle in LISTEN (rwnd ${rwndBytes}B unused) because packets are filtered upstream.`,
          },
        ),
    },
    {
      id: 'step-syn-timeout-abort',
      label: '3. Retry budget exhausted → ETIMEDOUT (Connection timed out)',
      description:
        'After exhausting SYN retries across multi-second exponential backoff, the client kernel aborts SYN_SENT → CLOSED and surfaces ETIMEDOUT to the application.',
      apply: (state) => ({
        ...state,
        clientState: 'CLOSED',
        outcome: 'connection-timeout',
        diagnosticNote:
          'TRIAGE RULE: Multi-second hang ending in Connection timed out = silent packet drop (Cloud Security Group missing inbound rule, NACL drop, or blackhole route), NOT a closed application port!',
      }),
    },
  ];
}

function buildDataSegmentLostSteps(
  rwndSegs: number,
  rwndBytes: number,
): SimulationStep<TcpHandshakeState>[] {
  const canSendOutOfOrderSegs = rwndSegs >= 2;

  return [
    {
      id: 'step-loss-handshake',
      label: '1. Complete 3-way handshake (SYN → SYN-ACK → ACK)',
      description:
        'Client (ISN 1000) and server (ISN 5000) complete the 3-way handshake cleanly into ESTABLISHED (clientNextSeq = 1001, serverNextSeq = 5001).',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'client-to-server',
              flags: 'SYN',
              seq: 1000,
              ack: null,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'Client SYN (seq=1000)',
            },
            {
              direction: 'server-to-client',
              flags: 'SYN, ACK',
              seq: 5000,
              ack: 1001,
              lengthBytes: 0,
              advertisedWindowBytes: rwndBytes,
              verdict: 'delivered',
              summary: `Server SYN-ACK (seq=5000, ack=1001, rwnd=${rwndBytes}B)`,
            },
            {
              direction: 'client-to-server',
              flags: 'ACK',
              seq: 1001,
              ack: 5001,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'Client ACK (seq=1001, ack=5001) → ESTABLISHED',
            },
          ],
          {
            serverIsn: SERVER_ISN,
            clientState: 'ESTABLISHED',
            serverState: 'ESTABLISHED',
            clientNextSeq: 1001,
            serverNextSeq: 5001,
            serverExpectedSeq: 1001,
            handshakeCompleted: true,
            diagnosticNote: 'Connection ESTABLISHED; ready to transmit 1,500B payload (3 × 500B segments).',
          },
        ),
    },
    {
      id: 'step-loss-seg1-dropped',
      label: '2. Segment #1 (seq 1001..1500) dropped in transit!',
      description: canSendOutOfOrderSegs
        ? `Segment #1 (seq=1001) drops on a congested router queue, while subsequent in-window segment(s) arrive out of order — prompting the server to emit Duplicate ACK(s) stuck at ack = 1001!`
        : 'With rwnd = 1 segment (500B), only Segment #1 (seq=1001) is in flight when it drops — no subsequent segments can trigger duplicate ACKs, forcing the sender to rely on its RTO timer.',
      apply: (state) => {
        const segs: Omit<TcpWireSegment, 'index'>[] = [
          {
            direction: 'client-to-server',
            flags: 'PSH, ACK',
            seq: 1001,
            ack: 5001,
            lengthBytes: 500,
            advertisedWindowBytes: 65535,
            verdict: 'dropped',
            summary: 'Segment #1 [1001..1500] DROPPED due to transient router queue tail-drop',
          },
        ];

        if (rwndSegs >= 2) {
          segs.push({
            direction: 'client-to-server',
            flags: 'PSH, ACK',
            seq: 1501,
            ack: 5001,
            lengthBytes: 500,
            advertisedWindowBytes: 65535,
            verdict: 'delivered',
            summary: 'Segment #2 [1501..2000] arrives out-of-order; buffered in kernel SACK queue (withheld from app!)',
          });
          segs.push({
            direction: 'server-to-client',
            flags: 'ACK',
            seq: 5001,
            ack: 1001,
            lengthBytes: 0,
            advertisedWindowBytes: rwndBytes,
            verdict: 'delivered',
            summary: 'Duplicate ACK (ack=1001, SACK=1501..2001): "I am STILL waiting for byte 1001!"',
          });
        }
        if (rwndSegs >= 3) {
          segs.push({
            direction: 'client-to-server',
            flags: 'PSH, ACK',
            seq: 2001,
            ack: 5001,
            lengthBytes: 500,
            advertisedWindowBytes: 65535,
            verdict: 'delivered',
            summary: 'Segment #3 [2001..2500] arrives out-of-order; buffered in kernel SACK queue',
          });
          segs.push({
            direction: 'server-to-client',
            flags: 'ACK',
            seq: 5001,
            ack: 1001,
            lengthBytes: 0,
            advertisedWindowBytes: rwndBytes,
            verdict: 'delivered',
            summary: 'Duplicate ACK #2 (ack=1001, SACK=1501..2501) signaling gap [1001..1500]',
          });
        }

        const inFlight = Math.min(3, rwndSegs);
        return appendSegments(state, segs, {
          clientNextSeq: 1001 + inFlight * 500,
          serverExpectedSeq: 1001,
          bytesAckedByServer: 0,
          maxInFlightSegmentsUsed: inFlight,
          windowConstrainedFlights: Math.ceil(3 / rwndSegs),
          diagnosticNote: canSendOutOfOrderSegs
            ? 'Head-of-line blocking in action: bytes 1501+ are already on the server NIC, but the kernel refuses to hand them to read() until missing gap 1001..1500 arrives.'
            : 'Single-segment window prevented pipelining, so zero duplicate ACKs arrived — sender waits for RTO expiration (1,000 ms).',
        });
      },
    },
    {
      id: 'step-loss-retransmit-recovery',
      label: '3. Retransmit missing seq 1001..1500 & complete cumulative ACK 2501',
      description:
        'Client retransmits lost Segment #1 (seq = 1001), triggers congestion window reduction (cwnd cut), and delivers any remaining segments so the server cumulatively acknowledges ack = 2501.',
      apply: (state) => {
        const segs: Omit<TcpWireSegment, 'index'>[] = [
          {
            direction: 'client-to-server',
            flags: 'PSH, ACK',
            seq: 1001,
            ack: 5001,
            lengthBytes: 500,
            advertisedWindowBytes: 65535,
            verdict: 'retransmitted',
            summary: canSendOutOfOrderSegs
              ? 'Early Retransmit / RACK-TLP Selective Retransmission of missing Segment #1 [1001..1500]; cwnd reduced by congestion control'
              : 'RTO Timer Retransmission of Segment #1 [1001..1500]; cwnd reset to 1 MSS',
          },
        ];

        if (rwndSegs === 1) {
          segs.push(
            {
              direction: 'server-to-client',
              flags: 'ACK',
              seq: 5001,
              ack: 1501,
              lengthBytes: 0,
              advertisedWindowBytes: rwndBytes,
              verdict: 'delivered',
              summary: 'Server ACKs recovered Segment #1 (ack=1501)',
            },
            {
              direction: 'client-to-server',
              flags: 'PSH, ACK',
              seq: 1501,
              ack: 5001,
              lengthBytes: 500,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'Segment #2 [1501..2000] transmitted after window freed',
            },
            {
              direction: 'server-to-client',
              flags: 'ACK',
              seq: 5001,
              ack: 2001,
              lengthBytes: 0,
              advertisedWindowBytes: rwndBytes,
              verdict: 'delivered',
              summary: 'Server ACKs Segment #2 (ack=2001)',
            },
          );
        } else if (rwndSegs === 2) {
          segs.push({
            direction: 'server-to-client',
            flags: 'ACK',
            seq: 5001,
            ack: 2001,
            lengthBytes: 0,
            advertisedWindowBytes: rwndBytes,
            verdict: 'delivered',
            summary:
              'Cumulative ACK (ack=2001): recovered Segment #1 + SACKed Segment #2 released; rwnd=1000B freed for Segment #3',
          });
        }

        if (rwndSegs <= 2) {
          segs.push({
            direction: 'client-to-server',
            flags: 'PSH, ACK',
            seq: 2001,
            ack: 5001,
            lengthBytes: 500,
            advertisedWindowBytes: 65535,
            verdict: 'delivered',
            summary: 'Segment #3 [2001..2500] transmitted cleanly',
          });
        }

        segs.push({
          direction: 'server-to-client',
          flags: 'ACK',
          seq: 5001,
          ack: 2501,
          lengthBytes: 0,
          advertisedWindowBytes: rwndBytes,
          verdict: 'delivered',
          summary:
            'Cumulative ACK (ack=2501): gap filled! Contiguous stream [1001..2500] released in exact order to server socket Recv-Q',
        });

        return appendSegments(state, segs, {
          clientNextSeq: 2501,
          serverExpectedSeq: 2501,
          bytesAckedByServer: TOTAL_PAYLOAD_BYTES,
          retransmissions: 1,
          rtoMs: canSendOutOfOrderSegs ? 1000 : 2000,
          kernelVsAppNote:
            'Application code saw a seamless 1,500-byte stream with zero corruption or reordering — only a latency bump while TCP recovered [1001..1500]. Yet ack=2501 still only confirms kernel buffer delivery, not application DB commit!',
          diagnosticNote:
            'Cumulative ACK jumped straight to 2501 once missing gap [1001..1500] joined the already-buffered SACK segments.',
        });
      },
    },
    {
      id: 'step-loss-graceful-teardown',
      label: '4. Graceful FIN/ACK teardown (coalesced 3-packet) → TIME_WAIT',
      description:
        'After reliable payload recovery, client sends FIN (seq = 2501), server coalesces ACK (2502) + FIN (5001), and client sends final ACK (5002) into TIME_WAIT while server closes.',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'client-to-server',
              flags: 'FIN, ACK',
              seq: 2501,
              ack: 5001,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'Client FIN (seq=2501)',
            },
            {
              direction: 'server-to-client',
              flags: 'FIN, ACK',
              seq: 5001,
              ack: 2502,
              lengthBytes: 0,
              advertisedWindowBytes: rwndBytes,
              verdict: 'delivered',
              summary: 'Server FIN-ACK (seq=5001, ack=2502)',
            },
            {
              direction: 'client-to-server',
              flags: 'ACK',
              seq: 2502,
              ack: 5002,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'Client final ACK (ack=5002) → TIME_WAIT',
            },
          ],
          {
            clientState: 'TIME_WAIT',
            serverState: 'CLOSED',
            clientNextSeq: 2502,
            serverNextSeq: 5002,
            gracefulTeardownCompleted: true,
            outcome: 'recovered-via-retransmission',
            diagnosticNote: 'Connection closed cleanly after recovering 1 lost data segment via TCP retransmission.',
          },
        ),
    },
  ];
}

function buildPortClosedRstSteps(): SimulationStep<TcpHandshakeState>[] {
  return [
    {
      id: 'step-rst-syn',
      label: '1. Client sends SYN (seq = 1000) to host with crashed/closed listener',
      description:
        'The network path and firewall allow the packet through to the server host IP, where no process has a LISTEN socket bound on the target port (serverState = CLOSED).',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'client-to-server',
              flags: 'SYN',
              seq: CLIENT_ISN,
              ack: null,
              lengthBytes: 0,
              advertisedWindowBytes: 65535,
              verdict: 'delivered',
              summary: 'SYN arrives at target host NIC, but kernel socket lookup finds NO listener on target port',
            },
          ],
          {
            clientState: 'SYN_SENT',
            serverState: 'CLOSED',
            clientNextSeq: CLIENT_ISN + 1,
            diagnosticNote:
              'Unlike syn-dropped, the IP route and firewall succeeded — the packet reached the destination OS kernel!',
          },
        ),
    },
    {
      id: 'step-rst-reply',
      label: '2. Server kernel immediately returns RST, ACK → ECONNREFUSED',
      description:
        'Within 1 RTT and with zero retransmissions, the server kernel emits TCP RST (ack = 1001). The client immediately transitions SYN_SENT → CLOSED with Connection refused.',
      apply: (state) =>
        appendSegments(
          state,
          [
            {
              direction: 'server-to-client',
              flags: 'RST, ACK',
              seq: 0,
              ack: CLIENT_ISN + 1,
              lengthBytes: 0,
              advertisedWindowBytes: 0,
              verdict: 'rst-rejected',
              summary: 'Immediate TCP Reset (RST) — host is reachable, port has no listening socket!',
            },
          ],
          {
            clientState: 'CLOSED',
            serverState: 'CLOSED',
            retransmissions: 0,
            outcome: 'refused-rst',
            diagnosticNote:
              'TRIAGE RULE: Instant "Connection refused" (ECONNREFUSED) proves L3 routing + firewalls ALLOWED the packet! Check `ss -tuln` on the server: the service crashed, bound 127.0.0.1 instead of 0.0.0.0, or is listening on a different port.',
          },
        ),
    },
  ];
}

export function hasEstablishedTcpConnection(rawState: unknown): boolean {
  const state = rawState as TcpHandshakeState | undefined;
  return Boolean(state && state.handshakeCompleted);
}

export function hasVerifiedReliablePayloadDelivery(rawState: unknown): boolean {
  const state = rawState as TcpHandshakeState | undefined;
  if (!state) return false;
  return state.bytesAckedByServer === TOTAL_PAYLOAD_BYTES;
}

export function hasCompletedGracefulTeardown(rawState: unknown): boolean {
  const state = rawState as TcpHandshakeState | undefined;
  if (!state) return false;
  return (
    state.gracefulTeardownCompleted &&
    state.clientState === 'TIME_WAIT' &&
    state.serverState === 'CLOSED'
  );
}

export const tcpHandshakeSimulation: SimulationDefinition<TcpHandshakeState> = {
  id: 'net-sim-tcp-handshake',
  title: 'TCP Handshake, Retransmission & Teardown Simulator',
  description:
    'Step deterministically through TCP connection setup (SYN, SYN-ACK, ACK), byte-offset sequence/acknowledgment tracking, receive-window flow control, packet-loss retransmission, FIN/TIME_WAIT teardown, and RST vs. Timeout failures.',
  parameters: [
    {
      key: 'scenario',
      label: 'Transport Scenario',
      type: 'select',
      default: 'clean-transfer',
      options: [
        { label: 'Clean Handshake, Windowed Transfer & FIN Teardown', value: 'clean-transfer' },
        { label: 'Data Segment Lost (Duplicate ACK & Retransmission Recovery)', value: 'data-segment-lost' },
        { label: 'Silent Firewall Drop (SYN Retries → Connection Timeout)', value: 'syn-dropped' },
        { label: 'Closed Server Port (Immediate TCP RST → Connection Refused)', value: 'port-closed-rst' },
      ],
      description:
        'Select a healthy lifecycle, mid-stream packet loss recovery, silent firewall SYN drop, or closed-port RST rejection.',
    },
    {
      key: 'receiveWindowSegments',
      label: 'Server Receive Window (Segments of 500B)',
      type: 'number',
      default: 3,
      min: 1,
      max: 4,
      description:
        'Controls advertised server rwnd (1–4 × 500B segments) to observe sliding-window pipelining vs. flow-control throttling and SACK duplicate ACKs.',
    },
  ],
  createInitialState: (params: SimulationParams): TcpHandshakeState => {
    const { scenario, receiveWindowSegments } = readTcpSimConfig(params);
    const receiveWindowBytes = receiveWindowSegments * SEGMENT_BYTES;
    const isPortClosed = scenario === 'port-closed-rst';

    return {
      scenario,
      receiveWindowSegments,
      receiveWindowBytes,
      mssBytes: SEGMENT_BYTES,
      clientIsn: CLIENT_ISN,
      serverIsn: null,
      clientState: 'CLOSED',
      serverState: isPortClosed ? 'CLOSED' : 'LISTEN',
      clientNextSeq: CLIENT_ISN,
      serverNextSeq: null,
      serverExpectedSeq: null,
      bytesAckedByServer: 0,
      totalPayloadBytes: TOTAL_PAYLOAD_BYTES,
      maxInFlightSegmentsUsed: 0,
      windowConstrainedFlights: 0,
      retransmissions: 0,
      rtoMs: 1000,
      handshakeCompleted: false,
      gracefulTeardownCompleted: false,
      segments: [],
      kernelVsAppNote:
        'TCP state lives in the OS kernel socket table. Step forward to observe how sequence and acknowledgment numbers track kernel byte buffers.',
      diagnosticNote: isPortClosed
        ? 'Client socket is CLOSED; server target port has NO listening process (CLOSED).'
        : `Client socket is CLOSED; server is passive-open in LISTEN (configured rwnd = ${receiveWindowBytes}B).`,
      outcome: 'in-progress',
    };
  },
  steps: (params: SimulationParams): SimulationStep<TcpHandshakeState>[] => {
    const { scenario, receiveWindowSegments } = readTcpSimConfig(params);
    const receiveWindowBytes = receiveWindowSegments * SEGMENT_BYTES;

    switch (scenario) {
      case 'clean-transfer':
        return buildCleanTransferSteps(receiveWindowSegments, receiveWindowBytes);
      case 'syn-dropped':
        return buildSynDroppedSteps(receiveWindowBytes);
      case 'data-segment-lost':
        return buildDataSegmentLostSteps(receiveWindowSegments, receiveWindowBytes);
      case 'port-closed-rst':
        return buildPortClosedRstSteps();
    }
  },
};
