import type { Category } from '../../types';
import { portsSocketsAndUdp, tcpConnectionsAndReliability } from './meta';

export const transportLayerTcpUdp: Category = {
  id: 'transport-layer-tcp-udp',
  title: 'Transport Layer: TCP and UDP',
  description:
    'Process-to-process transport multiplexing with ports and 5-tuple sockets, stateless 8-byte UDP datagrams, stateful TCP connections (3-way handshake, sequence/acknowledgment tracking, retransmission, flow and congestion control, FIN/RST teardown), and real-world transport failure diagnostics.',
  concepts: [portsSocketsAndUdp, tcpConnectionsAndReliability],
};
