import type { ConceptContentModule, LabBody, LessonBody, ValidationRule } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import {
  hasCompletedGracefulTeardown,
  hasEstablishedTcpConnection,
  hasVerifiedReliablePayloadDelivery,
  tcpHandshakeSimulation,
} from './tcp-handshake-simulation';
import { renderTcpHandshakeState } from './tcp-handshake-view';

const tcpHandshakeAndTeardownScene: SceneDefinition = {
  id: 'net-scene-tcp-handshake-and-teardown',
  type: 'sequence',
  title: 'TCP 3-Way Handshake (SYN / SYN-ACK / ACK) and Graceful FIN/ACK Teardown',
  description:
    'Client and server synchronize Initial Sequence Numbers via a 3-way handshake before exchanging data, then close both half-streams via FIN/ACK into client TIME_WAIT.',
  nodes: [
    {
      id: 'tcp-client',
      type: 'client',
      label: 'Client Socket (:52104)',
      position: { x: 0, y: 0 },
      data: { ISN: 1000, State: 'CLOSED' },
    },
    {
      id: 'tcp-server',
      type: 'server',
      label: 'Server Socket (:443)',
      position: { x: 0, y: 0 },
      data: { ISN: 5000, State: 'LISTEN' },
    },
  ],
  edges: [
    {
      id: 'h1',
      source: 'tcp-client',
      target: 'tcp-server',
      edgeType: 'request',
      label: '1. SYN (seq=1000)',
      flow: 'allow',
    },
    {
      id: 'h2',
      source: 'tcp-server',
      target: 'tcp-client',
      edgeType: 'response',
      label: '2. SYN, ACK (seq=5000, ack=1001)',
      flow: 'allow',
    },
    {
      id: 'h3',
      source: 'tcp-client',
      target: 'tcp-server',
      edgeType: 'request',
      label: '3. ACK (seq=1001, ack=5001) → ESTABLISHED',
      flow: 'allow',
    },
    {
      id: 't1',
      source: 'tcp-client',
      target: 'tcp-server',
      edgeType: 'data',
      label: '4. FIN, ACK (seq=2501, ack=5001) — client half-close',
      flow: 'allow',
    },
    {
      id: 't2',
      source: 'tcp-server',
      target: 'tcp-client',
      edgeType: 'response',
      label: '5. FIN, ACK (seq=5001, ack=2502) — server close',
      flow: 'allow',
    },
    {
      id: 't3',
      source: 'tcp-client',
      target: 'tcp-server',
      edgeType: 'request',
      label: '6. ACK (seq=2502, ack=5002) → Client TIME_WAIT',
      flow: 'allow',
    },
  ],
  // Sequence invariant: states.length (7) === edges.length (6) + 1
  states: [
    {
      id: 'hs-init',
      label: 'Initial state — Client CLOSED, Server LISTEN',
      description:
        'The server passively listens on :443 while the client prepares an active open with a cryptographically randomized Initial Sequence Number (ISN = 1000).',
    },
    {
      id: 'hs-1',
      label: '1. Client sends SYN (seq = 1000)',
      description:
        'Client transitions to SYN_SENT and advertises MSS, Window Scale, and SACK support. The SYN flag consumes 1 logical sequence offset (1000 → 1001).',
      nodeOverrides: {
        'tcp-client': { status: 'active', data: { ISN: 1000, State: 'SYN_SENT' } },
      },
      edgeOverrides: { h1: { animated: true, flow: 'allow' } },
    },
    {
      id: 'hs-2',
      label: '2. Server replies SYN-ACK (seq = 5000, ack = 1001)',
      description:
        'Server selects its own randomized ISN (5000), acknowledges receipt of client SYN with ack = 1001, and enters SYN_RECEIVED (or issues a stateless SYN cookie under flood).',
      nodeOverrides: {
        'tcp-client': { status: 'active', data: { ISN: 1000, State: 'SYN_SENT' } },
        'tcp-server': { status: 'active', data: { ISN: 5000, State: 'SYN_RECEIVED' } },
      },
      edgeOverrides: { h2: { animated: true, flow: 'allow' } },
    },
    {
      id: 'hs-3',
      label: '3. Client sends ACK (seq = 1001, ack = 5001) → ESTABLISHED',
      description:
        'Both directions have now verified reachability and synchronized sequence numbers. Both sockets transition to ESTABLISHED and carry 1,500B of payload (seq 1001..2500).',
      nodeOverrides: {
        'tcp-client': { status: 'active', data: { ISN: 1000, State: 'ESTABLISHED' } },
        'tcp-server': { status: 'active', data: { ISN: 5000, State: 'ESTABLISHED' } },
      },
      edgeOverrides: { h3: { animated: true, flow: 'allow' } },
    },
    {
      id: 'td-4',
      label: '4. Client initiates close: FIN, ACK (seq = 2501)',
      description:
        'Client calls close(), sending FIN (which consumes 1 sequence offset: 2501 → 2502) and entering FIN_WAIT_1. Server enters CLOSE_WAIT upon acknowledging it.',
      nodeOverrides: {
        'tcp-client': { status: 'active', data: { ISN: 1000, State: 'FIN_WAIT_1' } },
        'tcp-server': { status: 'active', data: { ISN: 5000, State: 'CLOSE_WAIT' } },
      },
      edgeOverrides: { t1: { animated: true, flow: 'allow' } },
    },
    {
      id: 'td-5',
      label: '5. Server closes its stream: coalesced FIN+ACK (seq = 5001, ack = 2502)',
      description:
        'With delayed ACK / combined close, the server coalesces its ACK (2502) and FIN (seq = 5001) into one FIN+ACK segment and enters LAST_ACK. (When the server waits to finish flushing app responses before calling close(), it sends an immediate ACK first so the client passes through FIN_WAIT_2 before this FIN.)',
      nodeOverrides: {
        'tcp-client': { status: 'active', data: { ISN: 1000, State: 'FIN_WAIT_1 → TIME_WAIT' } },
        'tcp-server': { status: 'active', data: { ISN: 5000, State: 'LAST_ACK' } },
      },
      edgeOverrides: { t2: { animated: true, flow: 'allow' } },
    },
    {
      id: 'td-6',
      label: '6. Final ACK (ack = 5002) → Client TIME_WAIT, Server CLOSED',
      description:
        'Server closes immediately upon receiving ack = 5002, while the active closer (client) holds the 5-tuple in TIME_WAIT (~60s) to handle lost final ACKs and reject wandering duplicates.',
      nodeOverrides: {
        'tcp-client': { status: 'inactive', data: { ISN: 1000, State: 'TIME_WAIT' } },
        'tcp-server': { status: 'inactive', data: { ISN: 5000, State: 'CLOSED' } },
      },
      edgeOverrides: { t3: { animated: true, flow: 'allow' } },
    },
  ],
};

const tcpDataAndRetransmissionScene: SceneDefinition = {
  id: 'net-scene-tcp-data-and-retransmission',
  type: 'sequence',
  title: 'TCP Sliding-Window Data Transfer, Duplicate ACK Detection, and Retransmission',
  description:
    'When Segment #1 drops in transit while Segment #2 arrives, the receiver emits a Duplicate ACK (ack=1001) with SACK metadata so modern Early Retransmit / RACK-TLP triggers targeted retransmission without waiting for full RTO (whereas classic TCP Reno needed 3 Dup ACKs).',
  nodes: [
    {
      id: 'sender',
      type: 'client',
      label: 'TCP Sender (cwnd / Send-Q)',
      position: { x: 0, y: 0 },
      data: { NextSeq: 1001, Unacked: '0 B' },
    },
    {
      id: 'receiver',
      type: 'server',
      label: 'TCP Receiver (rwnd = 2000B)',
      position: { x: 0, y: 0 },
      data: { ExpectSeq: 1001, SACK: 'Empty' },
    },
  ],
  edges: [
    {
      id: 'd1',
      source: 'sender',
      target: 'receiver',
      edgeType: 'data',
      label: '1. Seg #1 [seq=1001, len=500] DROPPED in router queue',
      flow: 'blocked',
    },
    {
      id: 'd2',
      source: 'sender',
      target: 'receiver',
      edgeType: 'data',
      label: '2. Seg #2 [seq=1501, len=500] arrives out of order',
      flow: 'allow',
    },
    {
      id: 'd3',
      source: 'receiver',
      target: 'sender',
      edgeType: 'response',
      label: '3. Dup ACK (ack=1001, SACK=1501..2001, win=1500)',
      flow: 'pending',
    },
    {
      id: 'd4',
      source: 'sender',
      target: 'receiver',
      edgeType: 'data',
      label: '4. Early Retransmit Seg #1 [seq=1001, len=500]',
      flow: 'allow',
    },
    {
      id: 'd5',
      source: 'receiver',
      target: 'sender',
      edgeType: 'response',
      label: '5. Cumulative ACK (ack=2001, win=2000) → 1,000B delivered in order',
      flow: 'allow',
    },
  ],
  // Sequence invariant: states.length (6) === edges.length (5) + 1
  states: [
    {
      id: 'dr-init',
      label: 'Overview — Sliding window & byte-offset tracking',
      description:
        'In ESTABLISHED state, TCP numbers every payload byte sequentially and allows up to min(cwnd, rwnd) unacknowledged bytes in flight simultaneously.',
    },
    {
      id: 'dr-1',
      label: '1. Segment #1 [1001..1500] lost in transit',
      description:
        'Sender pipelines Segment #1 (bytes 1001..1500) and keeps a copy in its kernel retransmission queue (Send-Q), but a congested router drops the packet.',
      nodeOverrides: {
        sender: { status: 'active', data: { NextSeq: 1501, Unacked: '500 B' } },
      },
      edgeOverrides: { d1: { animated: true, flow: 'blocked' } },
    },
    {
      id: 'dr-2',
      label: '2. Segment #2 [1501..2000] arrives out of order',
      description:
        'Receiver sees seq=1501 while expecting 1001. Rather than discarding it, modern SACK-capable TCP stashes [1501..2000] in its out-of-order queue while withholding it from read().',
      nodeOverrides: {
        sender: { status: 'active', data: { NextSeq: 2001, Unacked: '1000 B' } },
        receiver: { status: 'active', data: { ExpectSeq: 1001, SACK: '1501..2001' } },
      },
      edgeOverrides: { d2: { animated: true, flow: 'allow' } },
    },
    {
      id: 'dr-3',
      label: '3. Receiver emits Duplicate ACK (ack = 1001 + SACK)',
      description:
        'Because cumulative ACKs always report the lowest missing byte, the receiver immediately sends ack=1001 with SACK block 1501..2001, pinpointing the exact 500-byte hole.',
      nodeOverrides: {
        receiver: { status: 'error', data: { ExpectSeq: 1001, SACK: '1501..2001' } },
      },
      edgeOverrides: { d3: { animated: true, flow: 'pending' } },
    },
    {
      id: 'dr-4',
      label: '4. Sender retransmits missing [1001..1500] & reduces cwnd',
      description:
        'With only 1 segment left in flight, TCP Early Retransmit / RACK-TLP (unlike classic 3-Dup-ACK fast retransmit, which needs ≥4 segments in flight) retransmits ONLY missing bytes 1001..1500 and reduces cwnd.',
      nodeOverrides: {
        sender: { status: 'active', data: { NextSeq: 2001, Unacked: '1000 B (Retrans)' } },
      },
      edgeOverrides: { d4: { animated: true, flow: 'allow' } },
    },
    {
      id: 'dr-5',
      label: '5. Gap filled → Cumulative ACK jumps to 2001',
      description:
        'Arriving [1001..1500] merges with buffered [1501..2000]. The receiver advances ExpectSeq to 2001, releases all 1,000 contiguous bytes to the app socket, and sends ack=2001.',
      nodeOverrides: {
        sender: { status: 'active', data: { NextSeq: 2001, Unacked: '0 B' } },
        receiver: { status: 'active', data: { ExpectSeq: 2001, SACK: 'Empty' } },
      },
      edgeOverrides: { d5: { animated: true, flow: 'allow' } },
    },
  ],
};

const tcpFailureAndAppBoundaryScene: SceneDefinition = {
  id: 'net-scene-tcp-vs-udp-and-app-boundary',
  type: 'topology',
  title: 'TCP Failure Modes (Timeout vs. RST) and Why Kernel TCP ACK ≠ Application Commit',
  description:
    'Contrasts silent firewall drops (timeout) against closed-port TCP RST (refused), and illustrates the strict boundary between the OS kernel TCP Recv-Q (where TCP ACK is sent) and user-space application processing.',
  nodes: [
    {
      id: 'api-client',
      type: 'client',
      label: 'Payment Client',
      position: { x: 50, y: 180 },
      data: { Request: 'POST /charge ($50)', Timeout: '5000 ms' },
      status: 'active',
    },
    {
      id: 'cloud-fw',
      type: 'firewall',
      label: 'Stateful Security Group',
      position: { x: 240, y: 180 },
      data: { Rule443: 'ALLOW TCP/443', UnmatchedAction: 'SILENT DROP' },
      status: 'active',
    },
    {
      id: 'server-kernel',
      type: 'network',
      label: 'Server OS Kernel TCP (Recv-Q)',
      position: { x: 440, y: 180 },
      data: { Port443: 'ESTABLISHED', Emits: 'TCP ACK (Kernel Only!)' },
      status: 'active',
    },
    {
      id: 'app-worker',
      type: 'server',
      label: 'User-Space App Process',
      position: { x: 640, y: 100 },
      data: { Syscall: 'read() → HTTP Handler', Proof: 'HTTP 200 OK' },
      status: 'active',
    },
    {
      id: 'orders-db',
      type: 'database',
      label: 'Ledger PostgreSQL',
      position: { x: 640, y: 260 },
      data: { Durability: 'WAL Commit' },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'cli-fw',
      source: 'api-client',
      target: 'cloud-fw',
      edgeType: 'request',
      label: 'TCP Segment',
      flow: 'allow',
    },
    {
      id: 'fw-kern',
      source: 'cloud-fw',
      target: 'server-kernel',
      edgeType: 'network',
      label: 'Allowed :443 vs. Silent Drop',
      flow: 'allow',
    },
    {
      id: 'kern-cli-ack',
      source: 'server-kernel',
      target: 'api-client',
      edgeType: 'response',
      label: 'Kernel TCP ACK / RST',
      flow: 'allow',
    },
    {
      id: 'kern-app',
      source: 'server-kernel',
      target: 'app-worker',
      edgeType: 'data',
      label: 'recv() drains Recv-Q',
      flow: 'allow',
    },
    {
      id: 'app-db',
      source: 'app-worker',
      target: 'orders-db',
      edgeType: 'dependency',
      label: 'SQL COMMIT → HTTP 200',
      flow: 'allow',
    },
  ],
  boundaries: [
    {
      id: 'kernel-user-boundary',
      label: 'Server Host: Kernel Space vs. User-Space Process Boundary',
      kind: 'trust',
      nodeIds: ['server-kernel', 'app-worker', 'orders-db'],
    },
  ],
  states: [
    {
      id: 'healthy-e2e',
      label: '1. Healthy End-to-End: TCP ACK + App HTTP 200 OK',
      description:
        'Firewall allows TCP/443, kernel buffers payload and sends TCP ACK, app worker reads Recv-Q, commits to PostgreSQL, and sends an explicit Layer 7 HTTP 200 OK.',
      edgeOverrides: {
        'cli-fw': { animated: true, flow: 'allow' },
        'fw-kern': { animated: true, flow: 'allow' },
        'kern-cli-ack': { animated: true, flow: 'allow', label: 'TCP ACK + TLS/HTTP 200 OK' },
        'kern-app': { animated: true, flow: 'allow' },
        'app-db': { animated: true, flow: 'allow' },
      },
    },
    {
      id: 'silent-drop-timeout',
      label: '2. Silent Firewall Drop → Multi-Second Timeout (ETIMEDOUT)',
      description:
        'Security Group lacks an inbound rule for :8443 and silently discards SYN packets. No RST returns; the client retransmits SYN with exponential backoff until timing out.',
      nodeOverrides: {
        'cloud-fw': { status: 'error' },
        'server-kernel': { status: 'inactive' },
        'app-worker': { status: 'inactive' },
        'orders-db': { status: 'inactive' },
      },
      edgeOverrides: {
        'cli-fw': { animated: true, flow: 'allow', label: 'SYN + Backoff Retries' },
        'fw-kern': { flow: 'blocked', label: 'SILENT DROP (0 feedback)' },
        'kern-cli-ack': { flow: 'pending', label: 'No reply → ETIMEDOUT' },
      },
    },
    {
      id: 'closed-port-rst',
      label: '3. Crashed Process / Closed Port → Instant TCP RST (ECONNREFUSED)',
      description:
        'Security Group ALLOWS :443, so SYN reaches the server OS kernel — where the crashed app has no LISTEN socket. Kernel immediately sends TCP RST (< 1 RTT, zero retries).',
      nodeOverrides: {
        'cloud-fw': { status: 'active' },
        'server-kernel': { status: 'error', data: { Port443: 'NO LISTENER', Emits: 'TCP RST, ACK' } },
        'app-worker': { status: 'error', data: { Syscall: 'Process Crashed (OOM)', Proof: 'None' } },
        'orders-db': { status: 'inactive' },
      },
      edgeOverrides: {
        'cli-fw': { animated: true, flow: 'allow', label: 'SYN to :443' },
        'fw-kern': { animated: true, flow: 'allow', label: 'Firewall ALLOWS SYN' },
        'kern-cli-ack': { animated: true, flow: 'deny', label: 'Immediate TCP RST → Connection refused' },
        'kern-app': { flow: 'blocked' },
      },
    },
    {
      id: 'ack-without-app-commit',
      label: '4. Kernel Sends TCP ACK, Then App OOM-Crashes Before DB Commit!',
      description:
        'The OS kernel TCP stack ACKs POST /charge the instant bytes enter Recv-Q — BEFORE user-space calls read() or touches PostgreSQL! If the worker crashes next millisecond, the data is lost despite TCP ACK.',
      nodeOverrides: {
        'server-kernel': { status: 'active', data: { Port443: 'ESTABLISHED', Emits: 'TCP ACK Sent!' } },
        'app-worker': { status: 'error', data: { Syscall: 'SIGKILL Before read()/Commit!', Proof: 'EOF / Reset' } },
        'orders-db': { status: 'inactive', data: { Durability: '0 Rows Written!' } },
      },
      edgeOverrides: {
        'cli-fw': { animated: true, flow: 'allow' },
        'fw-kern': { animated: true, flow: 'allow' },
        'kern-cli-ack': { animated: true, flow: 'allow', label: 'Kernel TCP ACK (Bytes in Recv-Q only!)' },
        'kern-app': { animated: true, flow: 'blocked', label: 'Crashed before processing!' },
        'app-db': { flow: 'blocked', label: 'Never committed' },
      },
    },
  ],
};

const handshakeAndTeardownLesson: LessonBody = {
  learningObjectives: [
    'Describe the byte-stream service model TCP provides on top of unordered, best-effort IP packets',
    'Walk step-by-step through the TCP 3-way handshake (SYN, SYN-ACK, ACK), Initial Sequence Numbers (ISNs), and byte-offset sequence/acknowledgment math',
    'Explain why TCP requires 3 packets (not 2) to establish bidirectional state and resist stale duplicate SYNs',
    'Contrast graceful 4-way FIN/ACK connection teardown (including CLOSE_WAIT and TIME_WAIT) with immediate TCP RST termination',
  ],
  analogy:
    'IP packets are individual numbered postcards dropped into different mailbags that may take different flights, arrive out of order, or vanish. TCP is the synchronized ledger kept by two clerks at each end: before mailing work pages, they exchange starting page numbers ("Starting at byte 1,000" / "Got 1,000, I’m starting at byte 5,000"), reassemble pages into exact numeric order before handing the binder to the executive, and formally sign off when both sides have nothing left to send.',
  visualization: tcpHandshakeAndTeardownScene,
  sections: [
    {
      heading: 'What Problem TCP Solves Over Best-Effort IP',
      blocks: [
        {
          type: 'paragraph',
          text: 'Layer 3 (IP) deliberately makes zero promises: IP packets can be dropped by congested router queues, duplicated, corrupted, fragmented, or reordered across Equal-Cost Multi-Path (ECMP) links. Writing HTTP, TLS, SSH, or PostgreSQL wire protocols directly over raw unreliable packets would force every application developer to re-invent sequence tracking, timers, and congestion backoff from scratch.',
        },
        {
          type: 'paragraph',
          text: '**Transmission Control Protocol (TCP, RFC 9293)** sits at Layer 4 (`IP Protocol 6`) and turns unreliable packets into a **connection-oriented, full-duplex, reliable, in-order, flow-controlled byte stream** between two sockets:',
        },
        {
          type: 'list',
          items: [
            '**Byte Stream (Not Message Stream):** TCP has no concept of "messages" or "records". If an app calls `write()` three times with 100 bytes each, the receiver’s single `read()` might return all 300 bytes at once — or two `read()` calls of 200 and 100 bytes. Protocols running over TCP must frame their own messages (`Content-Length`, `\r\n\r\n`, length-prefixed TLS/gRPC frames).',
            '**Full-Duplex:** Once established, Client → Server and Server → Client carry independent byte streams simultaneously, each with its own 32-bit sequence counter and receive window.',
            '**20-Byte Base Header (+ Options up to 60B):** Carries 16-bit `SrcPort`/`DstPort`, 32-bit `Sequence Number`, 32-bit `Acknowledgment Number`, Control Flags (`SYN`, `ACK`, `PSH`, `RST`, `FIN`, `URG`), 16-bit `Window Size`, `Checksum`, and options (`MSS`, `Window Scale`, `SACK`, `Timestamps`).',
          ],
        },
      ],
    },
    {
      heading: 'The TCP 3-Way Handshake & Initial Sequence Numbers (ISNs)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Before a single byte of HTTP or TLS leaves the client, both OS kernels must allocate socket buffers, agree on TCP options (such as Maximum Segment Size `MSS`, typically `1460` bytes on Ethernet), and synchronize starting 32-bit **Initial Sequence Numbers (ISNs)**:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'Exact sequence & acknowledgment arithmetic across the 3-way handshake',
          code: `Client (:52104)                                         Server (:443 LISTEN)
   |                                                            |
   |--- 1. [SYN]      seq = 1000 (Client ISN), MSS=1460 ------->|  (Server enters SYN_RECEIVED)
   |    (Client enters SYN_SENT; SYN consumes 1 logical byte)   |
   |                                                            |
   |<-- 2. [SYN, ACK] seq = 5000 (Server ISN), ack = 1001 ------|
   |                                                            |
   |--- 3. [ACK]      seq = 1001, ack = 5001 ------------------>|  (Server enters ESTABLISHED)
   |    (Client enters ESTABLISHED — first data byte is 1001!)  |`,
        },
        {
          type: 'list',
          items: [
            '**Why ISNs Never Start at `0` on the Wire:** Packet analyzers like Wireshark display *relative* sequence numbers (`0`, `1`, …) for readability, but real kernels generate cryptographically randomized 32-bit ISNs (for example `seq = 2948105721` via SipHash of the 5-tuple + secret + clock). Randomized ISNs prevent blind off-path attackers from guessing sequence numbers to inject forged segments and prevent delayed packets from an old connection from matching a reincarnated 5-tuple.',
            '**Why `ack = X + 1`:** TCP acknowledgments are **cumulative next-byte expectations**: sending `ack = 1001` means *"I have cleanly received everything through byte `1000`; send me byte `1001` next."* Both `SYN` and `FIN` flags consume **1 phantom sequence number** even when payload length is `0`, ensuring control flags themselves are reliably acknowledged!',
            '**Why 3 Packets Instead of 2?** A 2-way handshake breaks in two ways: (1) the server could never confirm whether the client actually received the server’s `ISN` (`5000`) for Server → Client data, and (2) if an old delayed `SYN` wandered across the internet and arrived late, a 2-way server would open a half-dead ghost connection with no third step allowing the client to reject it with `RST`.',
          ],
        },
      ],
    },
    {
      heading: 'Graceful 4-Way Termination (`FIN`/`ACK`, `CLOSE_WAIT`, `TIME_WAIT`) vs. `RST`',
      blocks: [
        {
          type: 'paragraph',
          text: 'Because TCP is full-duplex, closing one direction (`FIN` = *"I have no more bytes to send"*) only closes **half** the connection — the peer can technically keep sending remaining response bytes until it also calls `close()`. Full graceful teardown therefore uses four logical steps (often coalesced into **3 packets** when the passive closer immediately combines `FIN + ACK`):',
        },
        {
          type: 'list',
          items: [
            '**Active Closer (`FIN_WAIT_1` → `FIN_WAIT_2` → `TIME_WAIT`):** Whichever side calls `close()` first sends `FIN`, waits for the peer’s `ACK` and `FIN`, sends the final `ACK`, and holds the 5-tuple in **`TIME_WAIT`** (typically `60 seconds` on Linux). `TIME_WAIT` serves two vital jobs: retransmitting the final `ACK` if it dropped so the peer doesn’t hang in `LAST_ACK`, and letting stray in-flight segments expire before the 5-tuple can be reused.',
            '**Passive Closer (`CLOSE_WAIT` → `LAST_ACK` → `CLOSED`):** When the peer’s `FIN` arrives, the kernel sends `ACK` and puts the socket into **`CLOSE_WAIT`** — which literally means *"waiting for our local user-space application to call `close()`!"*',
            '**Abrupt Reset (`RST`):** Setting the `RST` flag tears down the connection **immediately** with zero `FIN` handshake and zero `TIME_WAIT`, discarding buffered unread data (`ECONNRESET`: *"Connection reset by peer"*).',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: Seeing thousands of sockets stuck in `TIME_WAIT` on a busy client/proxy is normal TCP hygiene, whereas seeing thousands of sockets stuck in **`CLOSE_WAIT`** for hours is **100% an application code bug** (a leaked socket/response body where the peer already closed, and your process forgot to call `.close()` / `.destroy()`, eventually exhausting file descriptors!).',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-tcp-connections-and-reliability-1',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective: 'Calculate exact TCP sequence and acknowledgment numbers across handshake and payload segments',
      prompt:
        'During a TCP handshake, the client sends `SYN` with `seq = 4000`, and the server replies `SYN, ACK` with `seq = 9000, ack = 4001`. After sending the handshake `ACK`, the client immediately writes a `600`-byte HTTP GET request in a single TCP segment. What `seq` and `ack` numbers appear in that `600`-byte data segment, and what `ack` number will the server return upon receiving it?',
      options: [
        {
          id: 'opt-syn-uncounted',
          label: 'Client sends `seq = 4000, ack = 9000` (`len = 600`); server replies with `ack = 4600`',
          correct: false,
          explanation:
            'Both `SYN` flags already consumed sequence numbers `4000` and `9000` during the handshake.',
        },
        {
          id: 'opt-correct-seq-math',
          label: 'Client sends `seq = 4001, ack = 9001` (`len = 600`); server replies with `ack = 4601`',
          correct: true,
          explanation:
            'Client `SYN` consumed sequence `4000`, so payload bytes occupy `4001..4600` (`600` bytes total). Server’s cumulative `ACK` names the next expected byte: `4001 + 600 = 4601`.',
        },
        {
          id: 'opt-packet-count',
          label: 'Client sends `seq = 2, ack = 1` because TCP counts packet numbers rather than byte offsets',
          correct: false,
          explanation:
            'TCP sequence numbers count **bytes** (plus 1 logical offset for `SYN` and `FIN`), never packet ordinals.',
        },
        {
          id: 'opt-swapped',
          label: 'Client sends `seq = 9001, ack = 4001`; server replies with `ack = 9601`',
          correct: false,
          explanation:
            'Each endpoint uses its own ISN stream for `seq`: `4001` belongs to the client’s send stream while `9001` acknowledges the server’s ISN.',
        },
      ],
    },
    {
      id: 'net-kc-tcp-connections-and-reliability-2',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Diagnose CLOSE_WAIT socket leaks versus TIME_WAIT accumulation',
      prompt:
        'A Node.js API gateway runs out of open file descriptors (`EMFILE: too many open files`). Running `ss -tan` reveals 31,000 sockets stuck in `CLOSE_WAIT` toward an upstream microservice. What does `CLOSE_WAIT` prove?',
      options: [
        {
          id: 'opt-firewall-dropped-fin',
          label: 'A stateful firewall between the gateway and upstream microservice is silently blocking inbound TCP `FIN` shutdown packets',
          correct: false,
          explanation:
            'Entering `CLOSE_WAIT` proves the gateway **already received** the upstream peer’s `FIN` and sent a kernel `ACK` for it!',
        },
        {
          id: 'opt-linux-2msl',
          label: 'Linux kernels hold every passively closed socket in `CLOSE_WAIT` for 60 seconds (2×MSL) by strict RFC 9293 specification',
          correct: false,
          explanation:
            'The 2×MSL timer applies to `TIME_WAIT` on the active closer, not `CLOSE_WAIT`.',
        },
        {
          id: 'opt-syn-flood',
          label: 'An external attacker is flooding listening port `:443` with spoofed `SYN` probes before finishing the 3-way handshake',
          correct: false,
          explanation:
            'Half-open handshake floods populate `SYN_RECV` (`SYN_RECEIVED`), never `CLOSE_WAIT`.',
        },
        {
          id: 'opt-app-leak',
          label: 'Upstream already sent `FIN`, and the local Node.js gateway process has a socket leak failing to call `close()`',
          correct: true,
          explanation:
            'A socket remains in `CLOSE_WAIT` indefinitely until the local user-space process drains/closes the socket so the kernel can emit its own `FIN` and move to `LAST_ACK` → `CLOSED`.',
        },
      ],
    },
  ],
};

const reliabilityFlowAndCongestionLesson: LessonBody = {
  learningObjectives: [
    'Compare timer-based retransmission (RTO + exponential backoff) with Fast Retransmit (duplicate ACKs) and Selective Acknowledgment (SACK)',
    'Distinguish Receive-Window Flow Control (rwnd — protecting the receiver’s RAM buffer) from Congestion Control (cwnd — protecting intermediate routers)',
    'Explain how the sliding window formula `maxBytesInFlight = min(cwnd, rwnd)` governs real-world throughput alongside Bandwidth-Delay Product (BDP)',
  ],
  visualization: tcpDataAndRetransmissionScene,
  sections: [
    {
      heading: 'How TCP Detects and Repairs Lost Segments',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every time the sender’s OS kernel transmits payload bytes, it retains a copy of those bytes in its socket send buffer (`Send-Q`) until a cumulative `ACK` arrives past their highest sequence number. Because routers never send "sorry, I dropped your packet" notifications under normal queue congestion, TCP detects loss via two complementary mechanisms:',
        },
        {
          type: 'list',
          items: [
            '**1. Retransmission Timeout (RTO) + Exponential Backoff:** The kernel continuously measures smoothed Round-Trip Time (`SRTT`) and variance to maintain a dynamic timer (`RTO`, minimum `200 ms` on Linux for established flows, `1000 ms` for initial `SYN`). If the timer expires with zero ACKs (for example, the tail segment of a burst dropped or the entire link went dark), TCP retransmits the oldest unacknowledged segment and **doubles `RTO`** on consecutive failures (`1s → 2s → 4s → 8s …`).',
            '**2. Duplicate ACKs, Fast Retransmit, and SACK (`Selective Acknowledgment`):** Cumulative ACKs cannot skip gaps! When segment `[1001..1500]` drops while `[1501..2000]`, `[2001..2500]`, and `[2501..3000]` arrive intact, each arriving segment triggers an immediate **Duplicate `ACK` (`ack = 1001`)**. Receiving **3 Duplicate ACKs** (or RACK time-based loss detection in modern Linux) triggers **Fast Retransmit** in ~1 RTT without waiting for the slower RTO timer! With the **SACK** TCP option negotiated during `SYN`, the receiver explicitly tags `SACK = 1501..3001` so the sender retransmits *only* the missing 500 bytes.',
          ],
        },
      ],
    },
    {
      heading: 'Flow Control (`rwnd`) vs. Congestion Control (`cwnd`)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Engineers regularly conflate **flow control** and **congestion control** in interviews and outage postmortems, yet they protect two completely different bottlenecks using two separate variables:',
        },
        {
          type: 'comparisonTable',
          headers: ['Dimension', 'Flow Control (`rwnd` — Receive Window)', 'Congestion Control (`cwnd` — Congestion Window)'],
          rows: [
            [
              'What bottleneck does it protect?',
              'The **destination host’s socket receive buffer** (when a slow app stops calling `read()`)',
              'Intermediate **routers, switches, and WAN links** shared by thousands of flows',
            ],
            [
              'Who computes and advertises it?',
              'Explicitly advertised **by the receiver** in every TCP header’s `Window` field (+ `Window Scale` shift)',
              'Maintained **privately inside the sender’s kernel** based on ACKs, RTT growth, and packet loss',
            ],
            [
              'What happens when saturated?',
              'Receiver advertises **`ZeroWindow` (`win = 0`)** → sender pauses data and sends periodic 1-byte Window Probes until app drains `Recv-Q`',
              'Router buffers fill (bufferbloat / tail-drop / ECN mark) → sender cuts `cwnd` (CUBIC) or paces to bottleneck bandwidth (BBR)',
            ],
          ],
        },
        {
          type: 'code',
          language: 'text',
          caption: 'The fundamental TCP sliding-window throughput governor',
          code: `Max Unacknowledged Bytes In Flight = min(cwnd, rwnd)

Max Achievable Throughput          = min(cwnd, rwnd) / RTT`,
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Over a cross-continent link (`RTT = 100 ms` = `0.1 s`), the original 16-bit TCP Window field (`65,535` bytes without Window Scaling) caps a single TCP connection to `65,535 B / 0.1 s ≈ 5.2 Mbps` — even on a 100 Gbps fiber link! That is **Bandwidth-Delay Product (BDP)** physics, and it is why TCP `Window Scale` (negotiated ONLY in `SYN`/`SYN-ACK`!) shifts the window up to `1 GiB`. If a broken middlebox strips TCP options on `SYN`, cross-region backups crawl at 5 Mbps.',
        },
      ],
    },
    {
      heading: 'Congestion Control Phases: Slow Start, Congestion Avoidance, CUBIC & BBR',
      blocks: [
        {
          type: 'list',
          items: [
            '**Slow Start (Exponential Ramp):** A brand-new connection does not know whether it sits on a 1 Mbps satellite link or a 25 Gbps datacenter fabric. Linux starts at an Initial Congestion Window (`initcwnd = 10 × MSS ≈ 14.6 KB`) and **doubles `cwnd` every RTT** as ACKs return until hitting the slow-start threshold (`ssthresh`) or loss.',
            '**Congestion Avoidance & Loss Recovery (CUBIC):** Past `ssthresh`, traditional loss-based algorithms like **CUBIC** (the default in Linux, Windows, and macOS) probe cautiously for extra capacity and cut `cwnd` by ~30% upon duplicate-ACK loss (or reset `cwnd = 1 MSS` on severe RTO timeout).',
            '**Model-Based Pacing (BBR):** Loss-based CUBIC struggles on long-distance lossy Wi-Fi/WAN links because a single random non-congestive bit-error drop slashes `cwnd`. Google’s **BBR** continuously estimates actual bottleneck bandwidth and minimum propagation RTT, pacing packets smoothly without intentionally filling router queues to the brim.',
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Developer Perspective: Because every new TCP connection starts with `initcwnd ≈ 14.6 KB` in Slow Start (plus 1 RTT for TCP handshake + 1 RTT for TLS 1.3), opening a fresh HTTPS connection per API request destroys latency! Enabling **HTTP Keep-Alive / HTTP/2 connection reuse** skips repeated handshake RTTs and avoids cold Slow Start on back-to-back requests (though note Linux `net.ipv4.tcp_slow_start_after_idle` resets `cwnd` toward `initcwnd` after prolonged idle gaps unless disabled).',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-tcp-connections-and-reliability-3',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective: 'Distinguish TCP flow control (rwnd / ZeroWindow) from congestion control (cwnd)',
      prompt:
        'In a Wireshark capture of a slow file upload, you see `[TCP ZeroWindow]` packets coming from the server followed by periodic 1-byte `[TCP Window Probe]` packets from the client, with **zero** dropped packets on the network. What is happening?',
      options: [
        {
          id: 'opt-receiver-app-stalled',
          label: 'Flow control (`rwnd = 0`): user-space app drains `Recv-Q` too slowly (disk I/O or GC stall), filling buffer',
          correct: true,
          explanation:
            'Receive-window flow control (`rwnd`) advertises free space remaining in the receiver’s kernel socket buffer. When the user-space app stalls and `Recv-Q` fills up, the server advertises `win = 0` to pause the sender cleanly without dropping packets.',
        },
        {
          id: 'opt-router-congested',
          label: 'An intermediate WAN router exhausted queue buffers and rewrote the TCP receive Window field inside the header to `0`',
          correct: false,
          explanation:
            'Routers operate at Layer 3 (or mark 2-bit IP ECN); they do not rewrite end-to-end TCP receive window advertisements.',
        },
        {
          id: 'opt-cubic-slow-start',
          label: 'TCP CUBIC Slow Start resets advertised `ZeroWindow` to `0` during initial startup RTTs while probing path bottleneck',
          correct: false,
          explanation:
            'Slow Start governs sender `cwnd` (starting around `10 × MSS`), not advertised `ZeroWindow`.',
        },
        {
          id: 'opt-port-closed',
          label: 'The server already terminated its listener with `FIN` and emits periodic `ZeroWindow` notifications before `RESET`',
          correct: false,
          explanation:
            'Once the slow server application drains `Recv-Q`, the server sends a `[TCP Window Update]` (`win > 0`) and transfer resumes seamlessly.',
        },
      ],
    },
    {
      id: 'net-kc-tcp-connections-and-reliability-4',
      type: 'single-choice',
      difficulty: 'advanced',
      learningObjective: 'Apply `min(cwnd, rwnd) / RTT` to diagnose cross-region TCP throughput ceilings',
      prompt:
        'Two cloud VMs sit in `us-east` and `eu-central` (`RTT = 100 ms`) over a `10 Gbps` uncongested backbone (`0%` packet loss). Yet a single-stream `scp` transfer plateaus at ~`5.2 Mbps`. Packet capture shows `SYN` lacked the `Window Scale` option, capping advertised `rwnd` at `64 KB` (`65,535 B`). Will switching TCP congestion control from CUBIC to BBR on the sender fix the `5.2 Mbps` cap?',
      options: [
        {
          id: 'opt-bbr-fixes',
          label: 'Yes — BBR measures bottleneck bandwidth instead of packet loss and safely exceeds the receiver’s advertised `rwnd` cap',
          correct: false,
          explanation:
            'Every compliant TCP congestion control algorithm strictly obeys `bytesInFlight <= min(cwnd, rwnd)` so it never overflows the receiver’s buffer.',
        },
        {
          id: 'opt-switch-to-jumbo',
          label: 'Yes — enabling BBR negotiates 64 KB Jumbo Frames end-to-end across public WAN routers without changing socket buffer sizes',
          correct: false,
          explanation:
            'Congestion control does not alter link-layer Ethernet MTUs across public/WAN routers.',
        },
        {
          id: 'opt-no-rwnd-bdp-cap',
          label: 'No — `min(cwnd, rwnd) = 65,535 B` caps flight size (`≈ 5.2 Mbps`) until Window Scaling (`rfc1323`) is enabled',
          correct: true,
          explanation:
            'Even if `cwnd` wants to grow to megabytes, `rwnd = 65,535 B` across a `100 ms` RTT mathematically caps throughput to `65,535 B / 0.1 s ≈ 5.24 Mbps` until TCP Window Scaling (`net.ipv4.tcp_window_scaling=1`) and socket buffer maximums are fixed.',
        },
        {
          id: 'opt-disable-checksums',
          label: 'No — throughput plateaus until NIC TCP checksum offload is disabled so routers stop serializing large segments',
          correct: false,
          explanation:
            'Checksums are computed in NIC hardware (checksum offload) and have nothing to do with the BDP window limit.',
        },
      ],
    },
  ],
};

const tcpFailuresAndBoundariesLesson: LessonBody = {
  learningObjectives: [
    'Compare TCP and UDP across connection state, header overhead, ordering, flow/congestion control, head-of-line blocking, and ideal workloads',
    'Differentiate `Connection refused` (immediate TCP RST) from `Connection timed out` (silent drop + exponential backoff) during live outage triage',
    'Explain why a kernel TCP ACK NEVER guarantees application-level processing or database commit, and how resilient protocols close that gap',
  ],
  visualization: tcpFailureAndAppBoundaryScene,
  sections: [
    {
      heading: 'TCP vs. UDP: Architectural Comparison',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Property', 'TCP (`IP Protocol 6`)', 'UDP (`IP Protocol 17`)'],
          rows: [
            ['Abstraction', 'Connection-oriented **byte stream** (`SOCK_STREAM`)', 'Connectionless **discrete datagrams** (`SOCK_DGRAM`)'],
            ['Setup Latency', '**1 RTT** (`SYN` → `SYN-ACK` → `ACK`) before first app byte', '**0 RTT** — payload rides in the very first packet'],
            ['Header Size', '**20–60 bytes** (typically 32B with timestamps)', '**Fixed 8 bytes**'],
            ['Reliability & Ordering', 'Kernel retransmits lost bytes & enforces strict in-order delivery', 'Best-effort; lost or reordered packets handled by app (if needed)'],
            ['Head-of-Line Blocking', '**Yes** — 1 lost segment stalls delivery of all later bytes on that socket', '**No** at OS kernel layer (enabling per-stream QUIC over UDP)'],
            ['Flow & Congestion Control', 'Built-in (`rwnd` + `cwnd` CUBIC/BBR)', 'None in kernel (must be implemented by app, e.g. QUIC/WebRTC)'],
            ['Broadcast / Multicast', '**Impossible** — strictly 1-to-1 unicast 5-tuple', '**Supported** (used by DHCP, mDNS, VXLAN multicast)'],
            ['Primary Workloads', 'HTTP/1.1, HTTP/2, TLS, SSH, PostgreSQL/MySQL, Redis, Kafka, SMTP', 'DNS (`UDP/53` + `TCP/53`), DHCP, QUIC/HTTP/3, WebRTC, WireGuard, NTP'],
          ],
        },
      ],
    },
    {
      heading: 'Outage Triage: `Connection Refused` (`RST`) vs. `Connection Timed Out` (Silent Drop)',
      blocks: [
        {
          type: 'paragraph',
          text: 'When `curl`, `psql`, or an application client fails to connect, beginners often treat `"Connection refused"` and `"Connection timed out"` as interchangeable synonyms for *"the network is broken."* To a systems engineer, they tell **opposite stories** about how far your `SYN` packet traveled:',
        },
        {
          type: 'comparisonTable',
          headers: ['Failure Symptom', 'Speed to Fail', 'What Happened on the Wire', 'Top Root Causes to Check First'],
          rows: [
            [
              '`Connection refused` (`ECONNREFUSED`)',
              '**Instant** (`~1 RTT`, e.g. `0.5–30 ms`, **0 retries**)',
              'Your `SYN` **reached the target host** (or an active rejector), and its kernel immediately replied with **`TCP RST, ACK`** because no socket was `LISTEN`ing on `{dstIP, dstPort}`.',
              '1. Target service crashed or hasn’t finished booting\n2. Service bound `127.0.0.1` instead of `0.0.0.0`\n3. Wrong port number in client config (`:5433` vs `:5432`)\n4. Host firewall rule explicitly set to `REJECT --reject-with tcp-reset`',
            ],
            [
              '`Connection timed out` (`ETIMEDOUT`)',
              '**Slow hang** (`5s – 130s`, multiple `SYN` backoff retries)',
              'Your `SYN` (or the returning `SYN-ACK`) vanished into thin air — **zero response** came back, forcing exponential RTO retries until timeout.',
              '1. **Cloud Security Group** missing inbound rule (AWS SGs & Azure NSGs silently DROP!)\n2. **Stateless NACL** blocking ephemeral return ports (`1024–65535`)\n3. Missing route / blackhole NAT / wrong target IP on powered-off host',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Memorize this 10-second AWS/Azure triage shortcut: if `curl` hangs for 10+ seconds and times out, inspect **Security Groups, NSGs, NACLs, and Route Tables** first. If `curl` fails in 12 milliseconds with `Connection refused`, stop editing Security Groups — your packet **already passed the Security Group**! SSH/SSM onto the target host and run `ss -tulnp`.',
        },
      ],
    },
    {
      heading: 'Critical Distinction: Why TCP `ACK` Does NOT Guarantee Application Processing!',
      blocks: [
        {
          type: 'paragraph',
          text: 'Because textbooks call TCP a **"reliable transport protocol,"** many engineers fall into a dangerous distributed-systems trap: assuming that once `send()`/`write()` succeeds — or even once Wireshark shows the server returned a **`TCP ACK`** for every byte of a request — the server application has processed and saved the message.',
        },
        {
          type: 'paragraph',
          text: '**That assumption is completely false, and believing it causes silent data loss in payment, messaging, and database systems.** Trace where the OS kernel boundary actually sits:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'Where TCP reliability ends vs. where application durability begins',
          code: `[Client App]
    |  write("POST /transfer $500")
    v
[Client OS Kernel TCP] ====================(Network)===================> [Server OS Kernel TCP]
    ^                                                                        |  1. Places bytes in socket Recv-Q
    |                                                                        |  2. IMMEDIATELY sends TCP ACK!
    +=====================[ TCP ACK (ack = 2501) ]===========================+
                                                                             |
                            --- KERNEL / USER-SPACE CHASM ---                |  (App can OOM, SIGKILL, deadlock,
                                                                             v   or fail DB commit RIGHT HERE!)
                                                                       [Server User-Space App]
                                                                             |  3. recv() drains Recv-Q
                                                                             |  4. Validates auth & commits SQL WAL
                                                                             |  5. Writes "HTTP/1.1 200 OK" -> Send-Q`,
        },
        {
          type: 'list',
          items: [
            '**What `write()` returning `> 0` on the client actually means:** Your bytes were copied into **your own local client kernel’s `Send-Q` RAM**! Not a single bit may have left your NIC yet.',
            '**What receiving a remote `TCP ACK` actually means:** The bytes arrived intact at the **remote machine’s OS kernel `Recv-Q` RAM buffer**. The user-space server process (Node.js, Go, Java, Python, Postgres) may not even have called `read()` yet!',
            '**What happens if the server pod is `OOMKilled` (`SIGKILL`), crashes, or loses power 2 ms after kernel `ACK`:** Every byte sitting unread in `Recv-Q` (or half-parsed in user-space heap before database `COMMIT`) evaporates. The kernel tears down sockets with `RST` or `FIN`, leaving the client with `ECONNRESET` / `Empty reply from server`.',
            '**How Engineers Build True End-to-End Reliability ( the End-to-End Argument):** Treat TCP as a byte-pipe optimization, never a business-transaction ledger. Require an explicit **Layer 7 acknowledgment** (`HTTP 200/201`, Kafka `ProduceResponse` after `acks=all` replication, PostgreSQL `CommandComplete` after WAL flush) paired with **idempotency keys** so ambiguous timeouts/resets can be safely retried without double-charging.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Developer Perspective: Whenever an HTTP client fails with `"socket hang up"`, `"EOF"`, or `"Connection reset by peer"` **after** sending a `POST` request, the transaction outcome is **indeterminate (unknown)** — the server might have crashed in `Recv-Q` before running a line of handler code, OR crashed 1 ms *after* committing to Postgres while serializing the `200 OK` JSON! Always attach an `Idempotency-Key` header on mutating APIs before retrying.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-tcp-connections-and-reliability-5',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Distinguish Connection Refused (TCP RST) from Connection Timed Out (silent drop) in cloud environments',
      prompt:
        'You deploy a Go API on an AWS EC2 instance (`10.0.4.25:8080`). From a peer subnet, `curl http://10.0.4.25:8080/health` fails in **2 milliseconds** with `curl: (7) Failed to connect to 10.0.4.25 port 8080: Connection refused`. Which investigation step targets the real root cause?',
      options: [
        {
          id: 'opt-edit-sg',
          label: 'Add an inbound TCP `8080` rule to the EC2 Security Group because AWS Security Groups reply with `RST` on blocked port probes',
          correct: false,
          explanation:
            'AWS Security Groups are stateful packet filters that **silently drop** unmatched packets, causing multi-second `Connection timed out` hangs — never a 2 ms `Connection refused`!',
        },
        {
          id: 'opt-check-socket-and-process',
          label: 'Inspect `ss -tulnp` on `10.0.4.25`: the Security Group passed `SYN`, and the kernel sent `RST` with no matching bind',
          correct: true,
          explanation:
            'A 2 ms `Connection refused` proves routing and Security Groups allowed the `SYN` all the way to `10.0.4.25`, whose OS kernel immediately replied `RST, ACK` because no listening socket matched `10.0.4.25:8080` (for example, Go bound `127.0.0.1:8080` or crashed).',
        },
        {
          id: 'opt-increase-curl-timeout',
          label: 'Pass `--connect-timeout 60` to `curl` so TCP Slow Start congestion control finishes completing the remote Go worker pool',
          correct: false,
          explanation:
            'The connection did not time out — it was actively rejected by a `TCP RST` packet in 2 ms.',
        },
        {
          id: 'opt-vpc-subnet-nacl-reject',
          label: 'Inspect outbound stateless VPC NACL rules because NACLs reject blocked health checks with instant `TCP RST` reset packets',
          correct: false,
          explanation:
            'AWS Network ACLs silently drop unmatched traffic (producing timeouts), whereas an immediate `TCP RST` comes from the host kernel or an explicit host firewall `REJECT` rule.',
        },
      ],
    },
    {
      id: 'net-kc-tcp-connections-and-reliability-6',
      type: 'scenario',
      difficulty: 'advanced',
      learningObjective: 'Explain why a kernel TCP ACK does not guarantee application-level processing or commit',
      prompt:
        'A payment service sends a 400-byte `POST /v1/payouts` over TCP/TLS to a partner server. Packet capture on the client confirms the partner server returned a valid `TCP ACK` covering all 400 bytes, followed 50 ms later by a `TCP RST` with no HTTP response. Did the partner server execute the payout?',
      options: [
        {
          id: 'opt-guaranteed-yes',
          label: 'Yes — TCP kernels delay transmitting `ACK` until the user-space HTTP handler commits PostgreSQL rows and returns response bytes',
          correct: false,
          explanation:
            'The OS kernel TCP stack sends `ACK` as soon as bytes land in the kernel `Recv-Q` buffer — completely independent of user-space code execution or database transactions.',
        },
        {
          id: 'opt-guaranteed-no',
          label: 'No — receiving `TCP RST` automatically rolls back uncommitted or recently committed PostgreSQL transactions across the peer host',
          correct: false,
          explanation:
            'If the application already committed the SQL transaction and then crashed while formatting the HTTP response, the database commit remains durable despite the socket `RST`.',
        },
        {
          id: 'opt-tcp-retransmits-to-new-pod',
          label: 'TCP automatically replays unacknowledged application POST payloads onto another healthy backend replica pod using `SO_REUSEPORT`',
          correct: false,
          explanation:
            'A TCP 5-tuple state machine lives inside a single endpoint’s kernel; once reset with `RST`, TCP never transparently replays application requests onto another server.',
        },
        {
          id: 'opt-indeterminate',
          label: 'Unknown — kernel `ACK` proves only `Recv-Q` delivery; the worker could have crashed before committing or before sending `HTTP 200`',
          correct: true,
          explanation:
            'Because TCP `ACK` occurs at the OS kernel buffer boundary rather than the application transaction boundary, the client must require L7 confirmations (`HTTP 200`) and retry safely with an `Idempotency-Key`.',
        },
      ],
    },
  ],
};

const tcpHandshakeValidationRules: ValidationRule[] = [
  {
    id: 'rule-tcp-handshake-established',
    label: 'Synchronize sequence numbers via the 3-way handshake (SYN → SYN-ACK → ACK) to reach ESTABLISHED',
    check: hasEstablishedTcpConnection,
  },
  {
    id: 'rule-tcp-reliable-payload-acked',
    label: 'Deliver and cumulatively acknowledge all 1,500 payload bytes (cleanly or via TCP retransmission recovery)',
    check: hasVerifiedReliablePayloadDelivery,
  },
  {
    id: 'rule-tcp-graceful-teardown',
    label: 'Complete graceful coalesced 3-packet / 4-way FIN/ACK teardown into client TIME_WAIT and server CLOSED',
    check: hasCompletedGracefulTeardown,
  },
];

const tcpHandshakeLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '20–25 minutes',
  description:
    'Step through TCP’s state machine deterministically — inspecting ISNs, sequence and cumulative acknowledgment math, receive-window (`rwnd`) flow control, duplicate-ACK retransmission recovery, graceful `FIN`/`TIME_WAIT` teardown, and `RST` vs. `ETIMEDOUT` failure signatures.',
  learningObjectives: [
    'Verify exact sequence (`seq`) and cumulative acknowledgment (`ack`) transitions across `SYN`, `SYN-ACK`, `ACK`, payload segments, and `FIN` teardown',
    'Observe how shrinking `receiveWindowSegments` (`rwnd`) throttles unacknowledged segments in flight and changes loss recovery behavior',
    'Contrast `Data Segment Lost` (retransmission recovery), `Silent Firewall Drop` (SYN backoff → `ETIMEDOUT`), and `Closed Server Port` (1-RTT `TCP RST` → `ECONNREFUSED`)',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'ports-sockets-and-udp',
      label: 'Ports, Sockets, and UDP Fundamentals',
      description: 'Understand `LISTEN` vs. `ESTABLISHED` sockets and 5-tuple connection identification.',
    },
  ],
  content: {
    simulationId: 'net-sim-tcp-handshake',
    parameters: [],
    instructions: [
      {
        id: 'instr-1-clean-handshake-and-fin',
        label: '1. Walk Clean Transfer (rwnd = 3 segments) from CLOSED to TIME_WAIT',
        description:
          'Step from 1 to 5 in Clean Transfer mode. Verify why client SYN (seq=1000) produces server ack=1001, how all 3 × 500B segments pipeline in 1 flight up to ack=2501, and why FIN advances ack from 2501 to 2502 as the client enters TIME_WAIT.',
      },
      {
        id: 'instr-2-flow-control-rwnd',
        label: '2. Shrink Server Receive Window (`rwnd`) to 1 segment (500B)',
        description:
          'Change Server Receive Window from 3 down to 1 and step to Step 4. Observe how flow control caps unacknowledged in-flight data to 1 segment per flight (requiring 3 sequential flights instead of 1 pipelined burst).',
      },
      {
        id: 'instr-3-loss-recovery',
        label: '3. Inject Data Segment Lost (`rwnd = 3` vs. `rwnd = 1`)',
        description:
          'Select Data Segment Lost with rwnd = 3: watch out-of-order Segments #2 and #3 trigger Duplicate ACKs stuck at ack=1001 with SACK blocks until Segment #1 is retransmitted, jumping cumulative ACK straight to 2501 — satisfying all 3 validation rules!',
      },
      {
        id: 'instr-4-timeout-vs-rst',
        label: '4. Contrast Silent Firewall Drop (`ETIMEDOUT`) vs. Closed Port (`RST`)',
        description:
          'Switch between Silent Firewall Drop (exponential SYN backoff retries ending in timeout) and Closed Server Port (instant 1-RTT `RST, ACK` with zero retries), then return to Clean Transfer or Data Segment Lost through final teardown to pass all checks.',
      },
    ],
    validationRules: tcpHandshakeValidationRules,
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-tcp-connections-and-reliability': handshakeAndTeardownLesson,
    'net-tcp-reliability-flow-and-congestion-control': reliabilityFlowAndCongestionLesson,
    'net-tcp-failure-modes-and-app-boundaries': tcpFailuresAndBoundariesLesson,
  },
  labs: {
    'net-sim-tcp-handshake': tcpHandshakeLab,
  },
  simulations: {
    'net-sim-tcp-handshake': bindSimulation(tcpHandshakeSimulation, renderTcpHandshakeState),
  },
};
