import type { ConceptMeta } from '../../types';

export const portsSocketsAndUdp: ConceptMeta = {
  id: 'ports-sockets-and-udp',
  title: 'Ports, Sockets, and UDP Fundamentals',
  description:
    'How Layer 4 demultiplexes host IP traffic to application processes using 16-bit port numbers and 5-tuple sockets, how a single port 443 serves thousands of concurrent clients, and how UDP delivers low-overhead 8-byte datagrams for DNS, QUIC/HTTP/3, and real-time media.',
  status: 'available',
  learningObjectives: [
    'Explain why IP addresses alone stop at the host boundary and how 16-bit port numbers (well-known 0–1023, registered 1024–49151, ephemeral 49152–65535) route traffic to processes',
    'Distinguish a listening socket from an established 5-tuple connection socket ({protocol, srcIP, srcPort, dstIP, dstPort}) and explain how one server port (:443) handles 10,000+ simultaneous clients',
    'Dissect the 8-byte UDP header and explain why stateless, connectionless datagram delivery avoids handshake and head-of-line blocking latency',
    'Evaluate when applications choose UDP (DNS, DHCP, live media/WebRTC, QUIC/HTTP/3) versus reliable byte-stream TCP',
  ],
  prerequisites: ['osi-seven-layers-deep-dive'],
  relatedConcepts: ['tcp-connections-and-reliability', 'dns-and-dhcp-fundamentals'],
  estimatedMinutes: 30,
  lessons: [
    {
      id: 'net-ports-sockets-and-udp',
      title: 'Ports, 5-Tuple Sockets, and Process Demultiplexing',
      kind: 'concept',
    },
    {
      id: 'net-udp-datagrams-and-use-cases',
      title: 'UDP Datagrams, Statelessness, and Real-World Use Cases',
      kind: 'concept',
    },
  ],
  labs: [
    {
      id: 'net-lab-ports-and-tcp',
      title: 'Lab 2: Inspect Listening Ports, Sockets, and Test TCP Connectivity',
      type: 'hands-on',
    },
  ],
};

export const tcpConnectionsAndReliability: ConceptMeta = {
  id: 'tcp-connections-and-reliability',
  title: 'TCP Connections, Reliability, and Transport Failure Modes',
  description:
    'How TCP builds a reliable, ordered, flow-controlled byte stream on top of best-effort IP packets — covering the 3-way handshake, sequence and acknowledgment numbers, retransmission, receive windows, congestion control, FIN/RST teardown, Connection Refused vs. Timeout, and why a kernel TCP ACK never proves application-level processing.',
  status: 'available',
  learningObjectives: [
    'Trace the TCP 3-way handshake (SYN, SYN-ACK, ACK), Initial Sequence Numbers (ISNs), byte-offset sequence/acknowledgment tracking, graceful FIN/ACK teardown (including TIME_WAIT), and abrupt RST resets',
    'Explain how retransmission timers/fast retransmit recover lost segments and distinguish receiver-driven flow control (rwnd) from network-driven congestion control (cwnd)',
    'Diagnose immediate TCP RST ("Connection refused") versus silent packet drops ("Operation timed out") across firewalls, security groups, and crashed processes',
    'Explain the kernel-to-application boundary: why receiving a TCP ACK only confirms bytes reached the remote OS receive buffer, not that the application parsed, committed, or responded to the request',
  ],
  prerequisites: ['ports-sockets-and-udp', 'encapsulation-and-decapsulation'],
  relatedConcepts: ['http-https-tls-and-websockets', 'firewalls-stateful-filtering-and-nacls'],
  estimatedMinutes: 45,
  lessons: [
    {
      id: 'net-tcp-connections-and-reliability',
      title: 'TCP 3-Way Handshake, Sequence Numbers, and Connection Teardown',
      kind: 'concept',
    },
    {
      id: 'net-tcp-reliability-flow-and-congestion-control',
      title: 'Retransmission, Receive-Window Flow Control, and Congestion Control',
      kind: 'concept',
    },
    {
      id: 'net-tcp-failure-modes-and-app-boundaries',
      title: 'TCP vs. UDP, Resets vs. Timeouts, and Why TCP ACK Is Not an App Commit',
      kind: 'troubleshooting',
    },
  ],
  labs: [
    {
      id: 'net-sim-tcp-handshake',
      title: 'TCP Handshake, Retransmission & Teardown Simulator',
      type: 'simulation',
    },
  ],
};
