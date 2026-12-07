import type {
  SimulationDefinition,
  SimulationParams,
  SimulationStep,
} from '../../../engines/simulation/types';

export type ModelViewMode = 'osi' | 'tcp-ip';
export type AppProtocolChoice = 'https' | 'http' | 'dns-query';
export type LinkMtuOption = 1500 | 1400 | 9000;

export type EncapsulationStageId =
  | 'initial'
  | 'sender-application'
  | 'sender-transport'
  | 'sender-network'
  | 'sender-datalink-physical'
  | 'router-hop'
  | 'receiver-decapsulate'
  | 'receiver-application';

export type PacketLocation =
  | 'sender-host'
  | 'sender-lan-wire'
  | 'transit-router'
  | 'server-lan-wire'
  | 'receiver-host';

export interface HeaderFieldSpec {
  readonly name: string;
  readonly value: string;
  readonly bitsOrBytes: string;
  readonly description: string;
  readonly changedAtRouter?: boolean;
}

export interface EncapsulationUnit {
  readonly id:
    | 'eth-header'
    | 'ip-header'
    | 'transport-header'
    | 'tls-record'
    | 'app-payload'
    | 'eth-fcs';
  readonly role: 'header' | 'payload' | 'trailer';
  readonly protocolName: string;
  readonly osiLayer: string;
  readonly tcpIpLayer: 'Link' | 'Internet' | 'Transport' | 'Application';
  readonly bytes: number;
  readonly mutatedAtRouter: boolean;
  readonly fields: readonly HeaderFieldSpec[];
}

export interface RouterRewriteRecord {
  readonly ingressSrcMac: string;
  readonly ingressDstMac: string;
  readonly egressSrcMac: string;
  readonly egressDstMac: string;
  readonly ingressTtl: number;
  readonly egressTtl: number;
  readonly ingressFcs: string;
  readonly egressFcs: string;
  readonly preservedSrcIp: string;
  readonly preservedDstIp: string;
  readonly preservedSrcPort: number;
  readonly preservedDstPort: number;
}

export interface MtuInspection {
  readonly ipPacketBytes: number;
  readonly wireFrameBytes: number;
  readonly linkMtu: LinkMtuOption;
  readonly dontFragment: boolean;
  readonly exceedsMtu: boolean;
  readonly droppedByMtu: boolean;
  readonly fragmentedAtRouter: boolean;
  readonly fragmentCount: number;
  readonly icmpError: string | null;
}

export interface EncapsulationInspectorState {
  readonly modelView: ModelViewMode;
  readonly appProtocol: AppProtocolChoice;
  readonly payloadBytes: number;
  readonly linkMtu: LinkMtuOption;
  readonly dontFragment: boolean;
  readonly stage: EncapsulationStageId;
  readonly location: PacketLocation;
  readonly currentPdu: 'None' | 'Data' | 'Segment' | 'Datagram' | 'Packet' | 'Frame & Bits';
  readonly activeOsiLayers: readonly string[];
  readonly activeTcpIpLayers: readonly ('Application' | 'Transport' | 'Internet' | 'Link')[];
  readonly unitsOnStack: readonly EncapsulationUnit[];
  readonly totalBytesAtStage: number;
  readonly overheadBytesAtStage: number;
  readonly routerRewrite: RouterRewriteRecord | null;
  readonly mtu: MtuInspection;
  readonly deliveredToApplication: boolean;
  readonly eventLog: readonly string[];
}

const CLIENT_IP = '10.10.1.25';
const SERVER_IP = '203.0.113.50';
const CLIENT_MAC = '02:42:ac:10:01:19';
const ROUTER_LAN_MAC = '00:1b:21:9a:40:01';
const ROUTER_WAN_MAC = '00:1b:21:9a:88:02';
const SERVER_MAC = '02:42:cb:00:71:32';

interface NormalizedEncapParams {
  readonly modelView: ModelViewMode;
  readonly appProtocol: AppProtocolChoice;
  readonly payloadBytes: number;
  readonly linkMtu: LinkMtuOption;
  readonly dontFragment: boolean;
}

export function normalizeEncapsulationParams(params: SimulationParams): NormalizedEncapParams {
  const rawView = params.modelView;
  const modelView: ModelViewMode = rawView === 'tcp-ip' ? 'tcp-ip' : 'osi';

  const rawProto = params.appProtocol;
  const appProtocol: AppProtocolChoice =
    rawProto === 'http' || rawProto === 'dns-query' ? rawProto : 'https';

  const rawPayload = Number(params.payloadBytes ?? 512);
  const clampedPayload = Number.isFinite(rawPayload)
    ? Math.max(64, Math.min(1480, Math.round(rawPayload)))
    : 512;

  const rawMtu = Number(params.linkMtu ?? 1500);
  const linkMtu: LinkMtuOption = rawMtu === 1400 ? 1400 : rawMtu === 9000 ? 9000 : 1500;

  const dontFragment = params.dontFragment === undefined ? true : Boolean(params.dontFragment);

  return {
    modelView,
    appProtocol,
    payloadBytes: clampedPayload,
    linkMtu,
    dontFragment,
  };
}

function protocolPortInfo(appProtocol: AppProtocolChoice): {
  srcPort: number;
  dstPort: number;
  isTcp: boolean;
  tlsBytes: number;
  transportBytes: number;
  payloadSummary: string;
} {
  if (appProtocol === 'https') {
    return {
      srcPort: 51842,
      dstPort: 443,
      isTcp: true,
      tlsBytes: 22, // 5B TLS record header + 1B inner type + 16B AEAD tag
      transportBytes: 20,
      payloadSummary: 'GET /api/v1/orders HTTP/1.1 (encrypted inside TLS 1.3 record)',
    };
  }
  if (appProtocol === 'http') {
    return {
      srcPort: 51842,
      dstPort: 80,
      isTcp: true,
      tlsBytes: 0,
      transportBytes: 20,
      payloadSummary: 'GET /api/v1/orders HTTP/1.1 (plaintext ASCII)',
    };
  }
  return {
    srcPort: 54321,
    dstPort: 53,
    isTcp: false,
    tlsBytes: 0,
    transportBytes: 8,
    payloadSummary: 'DNS Standard Query 0x4a2f: A? api.atlas.example',
  };
}

function buildPayloadAndTlsUnits(cfg: NormalizedEncapParams): EncapsulationUnit[] {
  const info = protocolPortInfo(cfg.appProtocol);
  const appUnit: EncapsulationUnit = {
    id: 'app-payload',
    role: 'payload',
    protocolName: cfg.appProtocol === 'dns-query' ? 'DNS Query Message' : 'HTTP/1.1 Request Data',
    osiLayer: 'L7 Application (with L5 Session semantics)',
    tcpIpLayer: 'Application',
    bytes: cfg.payloadBytes,
    mutatedAtRouter: false,
    fields: [
      {
        name: 'Application Payload',
        value: info.payloadSummary,
        bitsOrBytes: `${cfg.payloadBytes} B`,
        description: 'User-space request bytes handed to the socket API.',
      },
    ],
  };

  if (cfg.appProtocol !== 'https') {
    return [appUnit];
  }

  const tlsUnit: EncapsulationUnit = {
    id: 'tls-record',
    role: 'header',
    protocolName: 'TLS 1.3 Application Data Record',
    osiLayer: 'L6 Presentation (Session/Crypto framing)',
    tcpIpLayer: 'Application',
    bytes: info.tlsBytes,
    mutatedAtRouter: false,
    fields: [
      {
        name: 'Opaque ContentType',
        value: '0x17 (Application Data)',
        bitsOrBytes: '1 B',
        description: 'TLS 1.3 outer record type concealing inner content type.',
      },
      {
        name: 'Legacy Record Version',
        value: '0x0303 (TLS 1.2 wire compatibility)',
        bitsOrBytes: '2 B',
        description: 'Fixed compatibility value in TLS 1.3 records.',
      },
      {
        name: 'Record Length + Inner Type + AEAD Tag',
        value: `Len=${cfg.payloadBytes + 17} | AES-128-GCM 16B Auth Tag`,
        bitsOrBytes: '19 B',
        description: 'Length field (2B), encrypted inner record type (1B), and 16B integrity tag.',
      },
    ],
  };

  return [tlsUnit, appUnit];
}

function buildTransportUnit(cfg: NormalizedEncapParams): EncapsulationUnit {
  const info = protocolPortInfo(cfg.appProtocol);
  if (info.isTcp) {
    return {
      id: 'transport-header',
      role: 'header',
      protocolName: 'TCP Header',
      osiLayer: 'L4 Transport',
      tcpIpLayer: 'Transport',
      bytes: 20,
      mutatedAtRouter: false,
      fields: [
        {
          name: 'Source Port',
          value: `${info.srcPort} (ephemeral client socket)`,
          bitsOrBytes: '2 B',
          description: 'Identifies the originating socket in the client OS kernel.',
        },
        {
          name: 'Destination Port',
          value: `${info.dstPort} (${cfg.appProtocol.toUpperCase()})`,
          bitsOrBytes: '2 B',
          description: 'Demultiplexes traffic to the listening server process on arrival.',
        },
        {
          name: 'Sequence / Ack Numbers',
          value: 'Seq=1001, Ack=5001',
          bitsOrBytes: '8 B',
          description: 'Tracks byte-stream ordering and cumulative acknowledgments.',
        },
        {
          name: 'Data Offset, Flags & Window',
          value: 'HeaderLen=20B | Flags=[PSH, ACK] | Win=65535',
          bitsOrBytes: '6 B',
          description: 'Delivers buffered bytes immediately to the receiving application.',
        },
        {
          name: 'TCP Checksum & Urgent Ptr',
          value: 'Checksum=0x9f2a | Urgent=0',
          bitsOrBytes: '4 B',
          description: 'Covers TCP pseudo-header, TCP header, and payload end-to-end.',
        },
      ],
    };
  }

  const udpLength = cfg.payloadBytes + 8;
  return {
    id: 'transport-header',
    role: 'header',
    protocolName: 'UDP Header',
    osiLayer: 'L4 Transport',
    tcpIpLayer: 'Transport',
    bytes: 8,
    mutatedAtRouter: false,
    fields: [
      {
        name: 'Source Port',
        value: `${info.srcPort} (ephemeral UDP socket)`,
        bitsOrBytes: '2 B',
        description: 'Return port for the DNS response datagram.',
      },
      {
        name: 'Destination Port',
        value: '53 (DNS)',
        bitsOrBytes: '2 B',
        description: 'Targets the recursive DNS resolver daemon.',
      },
      {
        name: 'UDP Length',
        value: `${udpLength} B (8B header + ${cfg.payloadBytes}B payload)`,
        bitsOrBytes: '2 B',
        description: 'Total length of the UDP datagram.',
      },
      {
        name: 'UDP Checksum',
        value: '0x7b11',
        bitsOrBytes: '2 B',
        description: 'End-to-end integrity check over UDP pseudo-header and data.',
      },
    ],
  };
}

function buildIpUnit(
  cfg: NormalizedEncapParams,
  ipPacketBytes: number,
  afterRouterHop: boolean,
  fragmented: boolean,
): EncapsulationUnit {
  const info = protocolPortInfo(cfg.appProtocol);
  const ttl = afterRouterHop ? 63 : 64;
  const checksum = afterRouterHop ? '0xb510 (recomputed after TTL-1)' : '0xb410';
  const flagsLabel = cfg.dontFragment
    ? 'DF=1, MF=0 (Don’t Fragment)'
    : fragmented
      ? 'DF=0, MF=1 on initial fragments (Fragmented at router)'
      : 'DF=0, MF=0 (Fragmentation permitted)';

  const totalLengthValue = (() => {
    if (!fragmented) {
      return `${ipPacketBytes} B`;
    }
    const maxFragData = Math.floor((cfg.linkMtu - 20) / 8) * 8;
    const ipPayload = ipPacketBytes - 20;
    const fragCount = Math.max(2, Math.ceil(ipPayload / maxFragData));
    const firstFragTotal = 20 + maxFragData;
    const lastFragTotal = 20 + (ipPayload - (fragCount - 1) * maxFragData);
    return `${ipPacketBytes} B original → ${fragCount} frags (Frag 1: ${firstFragTotal} B, Last: ${lastFragTotal} B ≤ ${cfg.linkMtu} B MTU)`;
  })();

  return {
    id: 'ip-header',
    role: 'header',
    protocolName: 'IPv4 Header',
    osiLayer: 'L3 Network',
    tcpIpLayer: 'Internet',
    bytes: 20,
    mutatedAtRouter: afterRouterHop,
    fields: [
      {
        name: 'Version, IHL & DSCP',
        value: 'IPv4 | IHL=5 (20 B) | DSCP=0',
        bitsOrBytes: '2 B',
        description: 'Standard 20-byte IPv4 header without IP options.',
      },
      {
        name: 'Total Length',
        value: totalLengthValue,
        bitsOrBytes: '2 B',
        description: 'Combined size of IPv4 header + L4 header + upper-layer payload.',
        changedAtRouter: fragmented,
      },
      {
        name: 'Identification & Flags',
        value: `ID=0x3a71 | ${flagsLabel}`,
        bitsOrBytes: '4 B',
        description: 'Controls whether routers may split an oversized packet.',
        changedAtRouter: fragmented,
      },
      {
        name: 'Time To Live (TTL) & Protocol',
        value: `TTL=${ttl} | Proto=${info.isTcp ? '6 (TCP)' : '17 (UDP)'}`,
        bitsOrBytes: '2 B',
        description: 'Routers decrement TTL by 1 every hop to prevent infinite routing loops.',
        changedAtRouter: afterRouterHop,
      },
      {
        name: 'Header Checksum',
        value: checksum,
        bitsOrBytes: '2 B',
        description: 'Covers only the IPv4 header; updated at every router hop.',
        changedAtRouter: afterRouterHop,
      },
      {
        name: 'Source IP → Destination IP',
        value: `${CLIENT_IP} → ${SERVER_IP}`,
        bitsOrBytes: '8 B',
        description: 'End-to-end logical host identities (unchanged across pure routing hops).',
      },
    ],
  };
}

function buildEthernetUnits(secondHop: boolean): {
  header: EncapsulationUnit;
  trailer: EncapsulationUnit;
} {
  const srcMac = secondHop ? ROUTER_WAN_MAC : CLIENT_MAC;
  const dstMac = secondHop ? SERVER_MAC : ROUTER_LAN_MAC;
  const fcs = secondHop ? '0x31a9e742 (recomputed for WAN segment)' : '0x8d4c2109';

  return {
    header: {
      id: 'eth-header',
      role: 'header',
      protocolName: 'Ethernet II Header',
      osiLayer: 'L2 Data Link (Header)',
      tcpIpLayer: 'Link',
      bytes: 14,
      mutatedAtRouter: secondHop,
      fields: [
        {
          name: 'Destination MAC',
          value: secondHop ? `${dstMac} (Server NIC)` : `${dstMac} (Router R1 LAN NIC via ARP)`,
          bitsOrBytes: '6 B',
          description: 'Next-hop hardware address on the current broadcast domain only.',
          changedAtRouter: secondHop,
        },
        {
          name: 'Source MAC',
          value: secondHop ? `${srcMac} (Router R1 WAN NIC)` : `${srcMac} (Client NIC)`,
          bitsOrBytes: '6 B',
          description: 'Transmitting NIC hardware address for the current L2 link.',
          changedAtRouter: secondHop,
        },
        {
          name: 'EtherType',
          value: '0x0800 (IPv4)',
          bitsOrBytes: '2 B',
          description: 'Tells the receiver NIC/driver which L3 protocol sits inside the frame.',
        },
      ],
    },
    trailer: {
      id: 'eth-fcs',
      role: 'trailer',
      protocolName: 'Ethernet FCS Trailer',
      osiLayer: 'L2 Data Link (Trailer)',
      tcpIpLayer: 'Link',
      bytes: 4,
      mutatedAtRouter: secondHop,
      fields: [
        {
          name: 'Frame Check Sequence (CRC-32)',
          value: fcs,
          bitsOrBytes: '4 B',
          description: 'Detects bit corruption across a single physical link; stripped and recomputed per hop.',
          changedAtRouter: secondHop,
        },
      ],
    },
  };
}

function computeMtuBase(cfg: NormalizedEncapParams): {
  ipPacketBytes: number;
  wireFrameBytes: number;
  exceedsMtu: boolean;
  fragmentCount: number;
} {
  const info = protocolPortInfo(cfg.appProtocol);
  const ipPacketBytes = cfg.payloadBytes + info.tlsBytes + info.transportBytes + 20;
  const wireFrameBytes = ipPacketBytes + 18; // 14B Ethernet header + 4B FCS
  const exceedsMtu = ipPacketBytes > cfg.linkMtu;

  if (!exceedsMtu || cfg.dontFragment) {
    return { ipPacketBytes, wireFrameBytes, exceedsMtu, fragmentCount: 1 };
  }

  // IPv4 fragment data size must be a multiple of 8 bytes
  const maxFragData = Math.floor((cfg.linkMtu - 20) / 8) * 8;
  const ipPayload = ipPacketBytes - 20;
  const fragmentCount = Math.max(2, Math.ceil(ipPayload / maxFragData));
  return { ipPacketBytes, wireFrameBytes, exceedsMtu, fragmentCount };
}

function summarizeTotals(
  units: readonly EncapsulationUnit[],
  payloadBytes: number,
): { totalBytesAtStage: number; overheadBytesAtStage: number } {
  const totalBytesAtStage = units.reduce((sum, u) => sum + u.bytes, 0);
  const hasPayload = units.some((u) => u.id === 'app-payload');
  const overheadBytesAtStage = hasPayload ? totalBytesAtStage - payloadBytes : totalBytesAtStage;
  return { totalBytesAtStage, overheadBytesAtStage };
}

function createInitialState(params: SimulationParams): EncapsulationInspectorState {
  const cfg = normalizeEncapsulationParams(params);
  const base = computeMtuBase(cfg);

  return {
    modelView: cfg.modelView,
    appProtocol: cfg.appProtocol,
    payloadBytes: cfg.payloadBytes,
    linkMtu: cfg.linkMtu,
    dontFragment: cfg.dontFragment,
    stage: 'initial',
    location: 'sender-host',
    currentPdu: 'None',
    activeOsiLayers: [],
    activeTcpIpLayers: [],
    unitsOnStack: [],
    totalBytesAtStage: 0,
    overheadBytesAtStage: 0,
    routerRewrite: null,
    mtu: {
      ipPacketBytes: base.ipPacketBytes,
      wireFrameBytes: base.wireFrameBytes,
      linkMtu: cfg.linkMtu,
      dontFragment: cfg.dontFragment,
      exceedsMtu: base.exceedsMtu,
      droppedByMtu: false,
      fragmentedAtRouter: false,
      fragmentCount: 1,
      icmpError: null,
    },
    deliveredToApplication: false,
    eventLog: [
      `Configured ${cfg.appProtocol.toUpperCase()} payload (${cfg.payloadBytes} B) toward ${SERVER_IP} across next-hop MTU ${cfg.linkMtu} B (DF=${cfg.dontFragment ? '1' : '0'}).`,
    ],
  };
}

function buildSteps(params: SimulationParams): SimulationStep<EncapsulationInspectorState>[] {
  const cfg = normalizeEncapsulationParams(params);
  const info = protocolPortInfo(cfg.appProtocol);
  const base = computeMtuBase(cfg);

  return [
    {
      id: 'sender-application',
      label: '1. Sender Application & Presentation (Data)',
      description:
        cfg.appProtocol === 'https'
          ? 'User-space application formats the HTTP request (L7) and TLS 1.3 encrypts it into an authenticated Application Data record (+22 B L6 framing/tag). In TCP/IP, both belong to the Application layer.'
          : 'User-space process constructs the application message and writes the raw bytes into an OS socket buffer. PDU: Data.',
      apply: (state) => {
        const units = buildPayloadAndTlsUnits(cfg);
        const totals = summarizeTotals(units, cfg.payloadBytes);
        return {
          ...state,
          stage: 'sender-application',
          location: 'sender-host',
          currentPdu: 'Data',
          activeOsiLayers: cfg.appProtocol === 'https' ? ['L7', 'L6', 'L5'] : ['L7', 'L5'],
          activeTcpIpLayers: ['Application'],
          unitsOnStack: units,
          ...totals,
          eventLog: [
            ...state.eventLog,
            cfg.appProtocol === 'https'
              ? `L7–L6: Built ${cfg.payloadBytes} B HTTP payload + ${info.tlsBytes} B TLS 1.3 AEAD record (${totals.totalBytesAtStage} B total).`
              : `L7: Built ${cfg.payloadBytes} B ${cfg.appProtocol.toUpperCase()} application payload.`,
          ],
        };
      },
    },
    {
      id: 'sender-transport',
      label: `2. Sender Transport Encapsulation (${info.isTcp ? 'TCP Segment' : 'UDP Datagram'})`,
      description: info.isTcp
        ? `Kernel TCP stack prepends a 20-byte TCP header (${info.srcPort} → ${info.dstPort}, Seq=1001, PSH/ACK) for reliable, ordered byte-stream delivery.`
        : `Kernel UDP stack prepends an 8-byte UDP header (${info.srcPort} → ${info.dstPort}) for stateless datagram delivery.`,
      apply: (state) => {
        const units = [buildTransportUnit(cfg), ...buildPayloadAndTlsUnits(cfg)];
        const totals = summarizeTotals(units, cfg.payloadBytes);
        return {
          ...state,
          stage: 'sender-transport',
          location: 'sender-host',
          currentPdu: info.isTcp ? 'Segment' : 'Datagram',
          activeOsiLayers: ['L4'],
          activeTcpIpLayers: ['Transport'],
          unitsOnStack: units,
          ...totals,
          eventLog: [
            ...state.eventLog,
            `L4: Prepended ${info.transportBytes} B ${info.isTcp ? 'TCP' : 'UDP'} header (${info.srcPort} → ${info.dstPort}); PDU is now a ${info.isTcp ? 'Segment' : 'Datagram'} (${totals.totalBytesAtStage} B).`,
          ],
        };
      },
    },
    {
      id: 'sender-network',
      label: '3. Sender Network Encapsulation (IPv4 Packet)',
      description: `Kernel IP stack prepends a 20-byte IPv4 header (${CLIENT_IP} → ${SERVER_IP}, TTL=64, DF=${cfg.dontFragment ? '1' : '0'}). Total L3 packet length is ${base.ipPacketBytes} B.`,
      apply: (state) => {
        const units = [
          buildIpUnit(cfg, base.ipPacketBytes, false, false),
          buildTransportUnit(cfg),
          ...buildPayloadAndTlsUnits(cfg),
        ];
        const totals = summarizeTotals(units, cfg.payloadBytes);
        return {
          ...state,
          stage: 'sender-network',
          location: 'sender-host',
          currentPdu: 'Packet',
          activeOsiLayers: ['L3'],
          activeTcpIpLayers: ['Internet'],
          unitsOnStack: units,
          ...totals,
          eventLog: [
            ...state.eventLog,
            `L3: Prepended 20 B IPv4 header (${CLIENT_IP} → ${SERVER_IP}, TTL=64, DF=${cfg.dontFragment ? '1' : '0'}); L3 Packet = ${base.ipPacketBytes} B.`,
          ],
        };
      },
    },
    {
      id: 'sender-datalink-physical',
      label: '4. Sender Data Link Framing & L1 Bit Serialization',
      description: `NIC driver wraps the IPv4 packet in a 14-byte Ethernet II header (${CLIENT_MAC} → default gateway ${ROUTER_LAN_MAC}) plus a 4-byte CRC-32 FCS trailer (${base.wireFrameBytes} B on wire) and transmits L1 bits.`,
      apply: (state) => {
        const eth = buildEthernetUnits(false);
        const units = [
          eth.header,
          buildIpUnit(cfg, base.ipPacketBytes, false, false),
          buildTransportUnit(cfg),
          ...buildPayloadAndTlsUnits(cfg),
          eth.trailer,
        ];
        const totals = summarizeTotals(units, cfg.payloadBytes);
        return {
          ...state,
          stage: 'sender-datalink-physical',
          location: 'sender-lan-wire',
          currentPdu: 'Frame & Bits',
          activeOsiLayers: ['L2', 'L1'],
          activeTcpIpLayers: ['Link'],
          unitsOnStack: units,
          ...totals,
          eventLog: [
            ...state.eventLog,
            `L2/L1: Added 14 B Ethernet header (DstMAC=${ROUTER_LAN_MAC}) + 4 B FCS trailer; serialized ${base.wireFrameBytes} B (${base.wireFrameBytes * 8} bits) onto LAN 1.`,
          ],
        };
      },
    },
    {
      id: 'router-hop',
      label: '5. Router Hop: L2 Strip, L3 Route & MTU Check, L2 Rewrite',
      description:
        base.exceedsMtu && cfg.dontFragment
          ? `Router R1 strips L2 and checks egress MTU (${cfg.linkMtu} B). Because L3 Packet (${base.ipPacketBytes} B) > ${cfg.linkMtu} B with DF=1, R1 drops the packet and sends ICMP Type 3 Code 4 (Fragmentation Needed)!`
          : base.exceedsMtu
            ? `Router R1 strips L2, decrements TTL (64 → 63), fragments the ${base.ipPacketBytes} B IPv4 packet into ${base.fragmentCount} fragments to fit ${cfg.linkMtu} B MTU (DF=0), and writes a new Ethernet header (${ROUTER_WAN_MAC} → ${SERVER_MAC}).`
            : `Router R1 strips LAN 1 Ethernet + FCS, decrements IPv4 TTL (64 → 63), keeps SrcIP/DstIP and ${info.isTcp ? 'TCP' : 'UDP'} ports untouched, and writes a new WAN Ethernet header (${ROUTER_WAN_MAC} → ${SERVER_MAC}) + new FCS.`,
      apply: (state) => {
        if (base.exceedsMtu && cfg.dontFragment) {
          const icmpMsg = `ICMP Type 3, Code 4: Destination Unreachable — Fragmentation Needed and DF Set (Packet ${base.ipPacketBytes} B > Next-Hop MTU ${cfg.linkMtu} B)`;
          return {
            ...state,
            stage: 'router-hop',
            location: 'transit-router',
            currentPdu: 'Packet',
            activeOsiLayers: ['L1', 'L2', 'L3'],
            activeTcpIpLayers: ['Link', 'Internet'],
            unitsOnStack: [
              buildIpUnit(cfg, base.ipPacketBytes, false, false),
              buildTransportUnit(cfg),
              ...buildPayloadAndTlsUnits(cfg),
            ],
            totalBytesAtStage: base.ipPacketBytes,
            overheadBytesAtStage: base.ipPacketBytes - cfg.payloadBytes,
            routerRewrite: null,
            mtu: {
              ...state.mtu,
              droppedByMtu: true,
              fragmentedAtRouter: false,
              fragmentCount: 1,
              icmpError: icmpMsg,
            },
            eventLog: [
              ...state.eventLog,
              `L3 MTU DROP at Router R1: ${icmpMsg}.`,
            ],
          };
        }

        const fragmented = base.exceedsMtu && !cfg.dontFragment;
        const eth = buildEthernetUnits(true);
        const units = [
          eth.header,
          buildIpUnit(cfg, base.ipPacketBytes, true, fragmented),
          buildTransportUnit(cfg),
          ...buildPayloadAndTlsUnits(cfg),
          eth.trailer,
        ];
        const totals = summarizeTotals(units, cfg.payloadBytes);
        const rewrite: RouterRewriteRecord = {
          ingressSrcMac: CLIENT_MAC,
          ingressDstMac: ROUTER_LAN_MAC,
          egressSrcMac: ROUTER_WAN_MAC,
          egressDstMac: SERVER_MAC,
          ingressTtl: 64,
          egressTtl: 63,
          ingressFcs: '0x8d4c2109',
          egressFcs: '0x31a9e742',
          preservedSrcIp: CLIENT_IP,
          preservedDstIp: SERVER_IP,
          preservedSrcPort: info.srcPort,
          preservedDstPort: info.dstPort,
        };

        return {
          ...state,
          stage: 'router-hop',
          location: 'server-lan-wire',
          currentPdu: 'Frame & Bits',
          activeOsiLayers: ['L1', 'L2', 'L3'],
          activeTcpIpLayers: ['Link', 'Internet'],
          unitsOnStack: units,
          ...totals,
          routerRewrite: rewrite,
          mtu: {
            ...state.mtu,
            droppedByMtu: false,
            fragmentedAtRouter: fragmented,
            fragmentCount: base.fragmentCount,
            icmpError: null,
          },
          eventLog: [
            ...state.eventLog,
            fragmented
              ? `Router R1: Stripped LAN 1 L2, decremented TTL 64→63, split into ${base.fragmentCount} IPv4 fragments (DF=0, MTU ${cfg.linkMtu} B), and rewrote L2 MACs (${ROUTER_WAN_MAC} → ${SERVER_MAC}).`
              : `Router R1: Stripped LAN 1 L2, decremented TTL 64→63, preserved IP (${CLIENT_IP}→${SERVER_IP}) & L4 ports (${info.srcPort}→${info.dstPort}), and rewrote L2 MACs (${ROUTER_WAN_MAC} → ${SERVER_MAC}).`,
          ],
        };
      },
    },
    {
      id: 'receiver-decapsulate',
      label: '6. Receiver Decapsulation (L1 → L2 → L3 → L4)',
      description:
        base.exceedsMtu && cfg.dontFragment
          ? 'Server never receives the frame because Router R1 dropped it; meanwhile Client OS processes ICMP Fragmentation Needed to lower its Path MTU cache.'
          : `Server NIC verifies FCS and strips Ethernet II (L2), kernel validates IPv4 header${base.exceedsMtu ? ' and reassembles fragments' : ''} (L3), and ${info.isTcp ? 'TCP' : 'UDP'} uses port ${info.dstPort} to queue payload bytes for the listening socket (L4).`,
      apply: (state) => {
        if (state.mtu.droppedByMtu) {
          return {
            ...state,
            stage: 'receiver-decapsulate',
            location: 'sender-host',
            currentPdu: 'None',
            activeOsiLayers: ['L3', 'L4'],
            activeTcpIpLayers: ['Internet', 'Transport'],
            unitsOnStack: [],
            totalBytesAtStage: 0,
            overheadBytesAtStage: 0,
            eventLog: [
              ...state.eventLog,
              `PMTUD feedback: Sender ${CLIENT_IP} receives ICMP Type 3 Code 4 and learns next-hop MTU = ${cfg.linkMtu} B (must lower TCP MSS / payload size or allow fragmentation).`,
            ],
          };
        }

        const units = buildPayloadAndTlsUnits(cfg);
        const totals = summarizeTotals(units, cfg.payloadBytes);
        return {
          ...state,
          stage: 'receiver-decapsulate',
          location: 'receiver-host',
          currentPdu: 'Data',
          activeOsiLayers: ['L1', 'L2', 'L3', 'L4'],
          activeTcpIpLayers: ['Link', 'Internet', 'Transport'],
          unitsOnStack: units,
          ...totals,
          eventLog: [
            ...state.eventLog,
            `Receiver L1→L4: Verified WAN FCS, stripped L2 Ethernet + L3 IPv4 (TTL=63) + L4 ${info.isTcp ? 'TCP' : 'UDP'} header; demultiplexed to socket :${info.dstPort}.`,
          ],
        };
      },
    },
    {
      id: 'receiver-application',
      label: '7. Receiver Application Delivery (L5–L7)',
      description:
        base.exceedsMtu && cfg.dontFragment
          ? 'Application socket on the server remains blocked awaiting retransmission sized within the Path MTU.'
          : cfg.appProtocol === 'https'
            ? `TLS 1.3 verifies the 16-byte AEAD authentication tag, strips record framing, and delivers ${cfg.payloadBytes} B of verified plaintext HTTP request data to the server application.`
            : `Server process reads the exact ${cfg.payloadBytes} B application message sent by the client.`,
      apply: (state) => {
        if (state.mtu.droppedByMtu) {
          return {
            ...state,
            stage: 'receiver-application',
            location: 'sender-host',
            currentPdu: 'None',
            activeOsiLayers: ['L7'],
            activeTcpIpLayers: ['Application'],
            deliveredToApplication: false,
            eventLog: [
              ...state.eventLog,
              `Delivery failed: 0 application bytes delivered until payload ≤ ${cfg.linkMtu - 20 - info.transportBytes - info.tlsBytes} B (or MTU increased / DF cleared).`,
            ],
          };
        }

        const appOnly = buildPayloadAndTlsUnits(cfg).filter((u) => u.id === 'app-payload');
        const totals = summarizeTotals(appOnly, cfg.payloadBytes);
        return {
          ...state,
          stage: 'receiver-application',
          location: 'receiver-host',
          currentPdu: 'Data',
          activeOsiLayers: cfg.appProtocol === 'https' ? ['L5', 'L6', 'L7'] : ['L5', 'L7'],
          activeTcpIpLayers: ['Application'],
          unitsOnStack: appOnly,
          ...totals,
          deliveredToApplication: true,
          eventLog: [
            ...state.eventLog,
            cfg.appProtocol === 'https'
              ? `Receiver L6→L7: Verified TLS 1.3 AEAD tag, decrypted record, and delivered ${cfg.payloadBytes} B plaintext HTTP request to server worker.`
              : `Receiver L7: Delivered ${cfg.payloadBytes} B ${cfg.appProtocol.toUpperCase()} message to server process.`,
          ],
        };
      },
    },
  ];
}

export function isEncapsulationDelivered(state: unknown): boolean {
  const s = state as EncapsulationInspectorState;
  return Boolean(s && s.stage === 'receiver-application' && s.deliveredToApplication);
}

export function isRouterIdentityInvariantMet(state: unknown): boolean {
  const s = state as EncapsulationInspectorState;
  if (!s?.routerRewrite) return false;
  const r = s.routerRewrite;
  return (
    r.ingressDstMac !== r.egressDstMac &&
    r.ingressSrcMac !== r.egressSrcMac &&
    r.egressTtl === r.ingressTtl - 1 &&
    r.preservedSrcIp === CLIENT_IP &&
    r.preservedDstIp === SERVER_IP &&
    r.preservedSrcPort > 0 &&
    r.preservedDstPort > 0
  );
}

export function isMtuCheckExplicit(state: unknown): boolean {
  const s = state as EncapsulationInspectorState;
  if (!s?.mtu) return false;
  if (s.stage === 'initial' || s.stage.startsWith('sender-')) return false;
  if (s.mtu.exceedsMtu && s.mtu.dontFragment) {
    return s.mtu.droppedByMtu && Boolean(s.mtu.icmpError?.includes('Fragmentation Needed'));
  }
  if (s.mtu.exceedsMtu && !s.mtu.dontFragment) {
    return s.mtu.fragmentedAtRouter && s.mtu.fragmentCount >= 2;
  }
  return !s.mtu.droppedByMtu && s.mtu.icmpError === null;
}

export const encapsulationInspectorSimulation: SimulationDefinition<EncapsulationInspectorState> = {
  id: 'net-sim-encapsulation-inspector',
  title: 'OSI & TCP/IP Encapsulation Inspector',
  description:
    'Step down the sender stack, across an L3 router hop, and up the receiver stack while inspecting headers, trailers, MAC/TTL mutations, and Path MTU limits.',
  parameters: [
    {
      key: 'modelView',
      label: 'Layer Model View',
      type: 'select',
      default: 'osi',
      options: [
        { label: 'OSI 7-Layer Reference View', value: 'osi' },
        { label: 'TCP/IP 4-Layer Stack View', value: 'tcp-ip' },
      ],
      description: 'Switch layer labels between the 7-layer OSI model and 4-layer TCP/IP stack.',
    },
    {
      key: 'appProtocol',
      label: 'Application Protocol',
      type: 'select',
      default: 'https',
      options: [
        { label: 'HTTPS (TLS 1.3 over TCP/443)', value: 'https' },
        { label: 'HTTP (Plaintext over TCP/80)', value: 'http' },
        { label: 'DNS Query (UDP/53)', value: 'dns-query' },
      ],
      description: 'Compare TCP + TLS 1.3 overhead against plaintext TCP and 8-byte UDP.',
    },
    {
      key: 'payloadBytes',
      label: 'Application Payload (Bytes)',
      type: 'number',
      default: 512,
      min: 64,
      max: 1480,
      description: 'Application data size before TLS, TCP/UDP, IPv4, and Ethernet headers (64–1480 B).',
    },
    {
      key: 'linkMtu',
      label: 'Router Egress Link MTU',
      type: 'select',
      default: 1500,
      options: [
        { label: '1500 B (Standard Ethernet)', value: 1500 },
        { label: '1400 B (VPN / Overlay Tunnel)', value: 1400 },
        { label: '9000 B (Jumbo Frames)', value: 9000 },
      ],
      description: 'Maximum IPv4 packet size (L3 header + payload) permitted on the transit link.',
    },
    {
      key: 'dontFragment',
      label: 'IPv4 Don’t Fragment (DF=1)',
      type: 'boolean',
      default: true,
      description: 'When enabled, routers drop oversized packets with ICMP Fragmentation Needed instead of fragmenting.',
    },
  ],
  createInitialState,
  steps: buildSteps,
};
