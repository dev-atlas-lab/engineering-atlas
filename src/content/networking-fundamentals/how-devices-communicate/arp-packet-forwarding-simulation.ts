import type { SimulationDefinition, SimulationParams } from '../../../engines/simulation/types';

export type DestinationTarget = 'same-lan-host' | 'remote-subnet-host';

export type DeliveryStatus =
  | 'pending'
  | 'in-transit'
  | 'delivered'
  | 'dropped-no-gateway'
  | 'dropped-ttl-exceeded';

export interface ArpCacheEntry {
  ip: string;
  mac: string;
  interface: string;
  state: 'REACHABLE' | 'STATIC-WARM';
}

export interface SwitchMacEntry {
  mac: string;
  port: string;
  vlan: number;
  learnedHow: 'dynamic-ingress' | 'warm-cache';
}

export interface RouteEntry {
  prefix: string;
  prefixLength: number;
  routeType: 'connected' | 'static' | 'default';
  nextHop: string;
  interface: string;
  matched?: boolean;
  selectedByLpm?: boolean;
}

export interface FrameHeaderSnapshot {
  srcMAC: string | null;
  dstMAC: string | null;
  etherType: string;
  fcsStatus: 'pending' | 'valid-crc32' | 'stripped-at-router' | 'stripped-at-destination' | 'none';
}

export interface PacketHeaderSnapshot {
  srcIP: string;
  dstIP: string;
  ttl: number;
  protocol: string;
}

export interface ArpPacketForwardingState {
  stage: number;
  destinationTarget: DestinationTarget;
  arpCacheWarm: boolean;
  defaultGatewayConfigured: boolean;
  initialTtl: number;
  sameSubnet: boolean | null;
  subnetCalculation: string | null;
  currentLocation: string;
  nextHop: string | null;
  frame: FrameHeaderSnapshot;
  packet: PacketHeaderSnapshot;
  previousHopFrame: { srcMAC: string; dstMAC: string; link: string } | null;
  hostAArpCache: ArpCacheEntry[];
  routerR1ArpCache: ArpCacheEntry[];
  sw1MacTable: SwitchMacEntry[];
  sw2MacTable: SwitchMacEntry[];
  routerRoutingTable: RouteEntry[];
  lpmSelectedPrefix: string | null;
  headerRewrittenByRouter: boolean;
  arpExchangeCount: number;
  lastArpNote: string | null;
  deliveryStatus: DeliveryStatus;
  failureReason: string | null;
  icmpErrorGenerated: string | null;
}

export const TOPOLOGY_CONSTANTS = {
  hostA: { ip: '10.0.1.10', mask: '255.255.255.0', cidr: '10.0.1.0/24', mac: 'AA:AA:AA:00:00:0A', swPort: 'Gi0/1' },
  hostB: { ip: '10.0.1.20', mask: '255.255.255.0', cidr: '10.0.1.0/24', mac: 'BB:BB:BB:00:00:0B', swPort: 'Gi0/2' },
  hostC: { ip: '10.0.1.30', mask: '255.255.255.0', cidr: '10.0.1.0/24', mac: 'CC:CC:CC:00:00:0C', swPort: 'Gi0/3' },
  routerEth0: { ip: '10.0.1.1', cidr: '10.0.1.0/24', mac: '00:11:22:AA:AA:01', swPort: 'Gi0/4' },
  routerEth1: { ip: '10.0.2.1', cidr: '10.0.2.0/24', mac: '00:11:22:BB:BB:02', swPort: 'Gi0/1' },
  serverD: { ip: '10.0.2.50', mask: '255.255.255.0', cidr: '10.0.2.0/24', mac: 'DD:DD:DD:00:00:50', swPort: 'Gi0/2' },
  broadcastMac: 'FF:FF:FF:FF:FF:FF',
} as const;

interface SimConfig {
  destinationTarget: DestinationTarget;
  arpCacheWarm: boolean;
  defaultGatewayConfigured: boolean;
  initialTtl: number;
}

function readConfig(params: SimulationParams): SimConfig {
  const rawTarget = params.destinationTarget;
  const destinationTarget: DestinationTarget =
    rawTarget === 'same-lan-host' ? 'same-lan-host' : 'remote-subnet-host';
  const arpCacheWarm = Boolean(params.arpCacheWarm ?? false);
  const defaultGatewayConfigured =
    params.defaultGatewayConfigured === undefined ? true : Boolean(params.defaultGatewayConfigured);
  const parsedTtl = Number(params.initialTtl ?? 64);
  const initialTtl = Number.isFinite(parsedTtl) ? Math.max(1, Math.min(64, Math.round(parsedTtl))) : 64;

  return {
    destinationTarget,
    arpCacheWarm,
    defaultGatewayConfigured,
    initialTtl,
  };
}

function baseRouterRoutes(): RouteEntry[] {
  return [
    {
      prefix: '10.0.1.0/24',
      prefixLength: 24,
      routeType: 'connected',
      nextHop: 'directly connected',
      interface: 'eth0',
    },
    {
      prefix: '10.0.2.0/24',
      prefixLength: 24,
      routeType: 'connected',
      nextHop: 'directly connected',
      interface: 'eth1',
    },
    {
      prefix: '10.0.0.0/16',
      prefixLength: 16,
      routeType: 'static',
      nextHop: '10.0.99.2',
      interface: 'eth2',
    },
    {
      prefix: '0.0.0.0/0',
      prefixLength: 0,
      routeType: 'default',
      nextHop: '203.0.113.1',
      interface: 'wan0',
    },
  ];
}

function upsertMac(table: readonly SwitchMacEntry[], entry: SwitchMacEntry): SwitchMacEntry[] {
  const filtered = table.filter((item) => !(item.mac === entry.mac && item.vlan === entry.vlan));
  return [...filtered, entry];
}

function upsertArp(cache: readonly ArpCacheEntry[], entry: ArpCacheEntry): ArpCacheEntry[] {
  const filtered = cache.filter((item) => item.ip !== entry.ip);
  return [...filtered, entry];
}

export const arpPacketForwardingSimulation: SimulationDefinition<ArpPacketForwardingState> = {
  id: 'net-sim-arp-packet-forwarding',
  title: 'ARP, Switch & Router Packet Forwarding Simulator',
  description:
    'Traces every header field (srcMAC, dstMAC, srcIP, dstIP, TTL, nextHop), ARP neighbor caches, switch MAC tables, and router Longest-Prefix Match across same-subnet and cross-subnet paths.',
  parameters: [
    {
      key: 'destinationTarget',
      label: 'Destination target',
      type: 'select',
      default: 'remote-subnet-host',
      options: [
        { label: 'Remote-Subnet Server D (10.0.2.50/24)', value: 'remote-subnet-host' },
        { label: 'Same-LAN Host B (10.0.1.20/24)', value: 'same-lan-host' },
      ],
      description:
        'Choose whether Host A (10.0.1.10/24) sends an IPv4 packet to Host B on the local /24 VLAN or to Server D across Router R1 on 10.0.2.0/24.',
    },
    {
      key: 'arpCacheWarm',
      label: 'Warm ARP & switch MAC caches',
      type: 'boolean',
      default: false,
      description:
        'When false (cold start), hosts run broadcast ARP Request / unicast ARP Reply and switches learn MACs dynamically. When true, caches start pre-populated.',
    },
    {
      key: 'defaultGatewayConfigured',
      label: 'Default gateway configured on Host A',
      type: 'boolean',
      default: true,
      description:
        'Controls whether Host A has default route 0.0.0.0/0 → 10.0.1.1 configured. Try turning this off for both same-LAN and remote-subnet targets.',
    },
    {
      key: 'initialTtl',
      label: 'Initial IPv4 TTL',
      type: 'number',
      default: 64,
      min: 1,
      max: 64,
      description:
        'Initial Time-To-Live (1–64) stamped by Host A. Router R1 decrements TTL by 1; if TTL hits 0, R1 drops the packet and returns ICMP Time Exceeded.',
    },
  ],
  createInitialState: (params): ArpPacketForwardingState => {
    const config = readConfig(params);
    const dstIP =
      config.destinationTarget === 'same-lan-host' ? TOPOLOGY_CONSTANTS.hostB.ip : TOPOLOGY_CONSTANTS.serverD.ip;

    const hostAArpCache: ArpCacheEntry[] = config.arpCacheWarm
      ? [
          {
            ip: TOPOLOGY_CONSTANTS.hostB.ip,
            mac: TOPOLOGY_CONSTANTS.hostB.mac,
            interface: 'eth0',
            state: 'STATIC-WARM',
          },
          {
            ip: TOPOLOGY_CONSTANTS.routerEth0.ip,
            mac: TOPOLOGY_CONSTANTS.routerEth0.mac,
            interface: 'eth0',
            state: 'STATIC-WARM',
          },
        ]
      : [];

    const routerR1ArpCache: ArpCacheEntry[] = config.arpCacheWarm
      ? [
          {
            ip: TOPOLOGY_CONSTANTS.hostA.ip,
            mac: TOPOLOGY_CONSTANTS.hostA.mac,
            interface: 'eth0',
            state: 'STATIC-WARM',
          },
          {
            ip: TOPOLOGY_CONSTANTS.serverD.ip,
            mac: TOPOLOGY_CONSTANTS.serverD.mac,
            interface: 'eth1',
            state: 'STATIC-WARM',
          },
        ]
      : [];

    const sw1MacTable: SwitchMacEntry[] = config.arpCacheWarm
      ? [
          { mac: TOPOLOGY_CONSTANTS.hostA.mac, port: 'Gi0/1', vlan: 10, learnedHow: 'warm-cache' },
          { mac: TOPOLOGY_CONSTANTS.hostB.mac, port: 'Gi0/2', vlan: 10, learnedHow: 'warm-cache' },
          { mac: TOPOLOGY_CONSTANTS.routerEth0.mac, port: 'Gi0/4', vlan: 10, learnedHow: 'warm-cache' },
        ]
      : [];

    const sw2MacTable: SwitchMacEntry[] = config.arpCacheWarm
      ? [
          { mac: TOPOLOGY_CONSTANTS.routerEth1.mac, port: 'Gi0/1', vlan: 20, learnedHow: 'warm-cache' },
          { mac: TOPOLOGY_CONSTANTS.serverD.mac, port: 'Gi0/2', vlan: 20, learnedHow: 'warm-cache' },
        ]
      : [];

    return {
      stage: 0,
      destinationTarget: config.destinationTarget,
      arpCacheWarm: config.arpCacheWarm,
      defaultGatewayConfigured: config.defaultGatewayConfigured,
      initialTtl: config.initialTtl,
      sameSubnet: null,
      subnetCalculation: null,
      currentLocation: 'Host A (10.0.1.10) — Kernel IP Stack',
      nextHop: null,
      frame: {
        srcMAC: null,
        dstMAC: null,
        etherType: '0x0800 (IPv4)',
        fcsStatus: 'pending',
      },
      packet: {
        srcIP: TOPOLOGY_CONSTANTS.hostA.ip,
        dstIP,
        ttl: config.initialTtl,
        protocol: 'ICMP Echo Request',
      },
      previousHopFrame: null,
      hostAArpCache,
      routerR1ArpCache,
      sw1MacTable,
      sw2MacTable,
      routerRoutingTable: baseRouterRoutes(),
      lpmSelectedPrefix: null,
      headerRewrittenByRouter: false,
      arpExchangeCount: 0,
      lastArpNote: config.arpCacheWarm
        ? 'ARP caches and switch CAM tables are pre-warmed.'
        : 'Cold start: ARP caches and switch CAM tables are empty.',
      deliveryStatus: 'pending',
      failureReason: null,
      icmpErrorGenerated: null,
    };
  },
  steps: (params) => {
    const config = readConfig(params);

    // =========================================================================
    // PATH 1: SAME-SUBNET DELIVERY (Host A 10.0.1.10 -> Host B 10.0.1.20)
    // =========================================================================
    if (config.destinationTarget === 'same-lan-host') {
      return [
        {
          id: 'subnet-check',
          label: '1. Host A bitwise subnet check',
          description:
            'Host A masks both IPs with 255.255.255.0 (/24): 10.0.1.10 & 255.255.255.0 = 10.0.1.0 and 10.0.1.20 & 255.255.255.0 = 10.0.1.0. Because both belong to 10.0.1.0/24, Host A selects direct Layer 2 delivery (nextHop = 10.0.1.20) — Router R1 is not needed even if no default gateway is configured.',
          apply: (state) => ({
            ...state,
            stage: 1,
            sameSubnet: true,
            subnetCalculation: '10.0.1.10/24 → 10.0.1.0 == 10.0.1.20/24 → 10.0.1.0 (Same /24 LAN)',
            nextHop: TOPOLOGY_CONSTANTS.hostB.ip,
            deliveryStatus: 'in-transit',
          }),
        },
        {
          id: 'lan-arp-resolution',
          label: '2. ARP lookup for target 10.0.1.20',
          description: config.arpCacheWarm
            ? 'Host A finds 10.0.1.20 → BB:BB:BB:00:00:0B already in its ARP cache. Zero broadcast ARP frames are sent on the wire.'
            : 'ARP cache miss! Host A broadcasts ARP Request (dstMAC FF:FF:FF:FF:FF:FF, EtherType 0x0806: “Who has 10.0.1.20? Tell 10.0.1.10”). SW1 learns AA:AA:AA:00:00:0A → Gi0/1 and floods VLAN 10. Host C and R1 ignore the request; Host B replies unicast (BB:BB:BB:00:00:0B → AA:AA:AA:00:00:0A), teaching SW1 BB:BB:BB:00:00:0B → Gi0/2.',
          apply: (state) => {
            if (config.arpCacheWarm) {
              return {
                ...state,
                stage: 2,
                currentLocation: 'Host A (10.0.1.10) — ARP Cache Hit',
                lastArpNote: 'ARP cache hit on Host A: 10.0.1.20 → BB:BB:BB:00:00:0B (no broadcast sent).',
              };
            }
            const sw1AfterArp = upsertMac(
              upsertMac(state.sw1MacTable, {
                mac: TOPOLOGY_CONSTANTS.hostA.mac,
                port: 'Gi0/1',
                vlan: 10,
                learnedHow: 'dynamic-ingress',
              }),
              {
                mac: TOPOLOGY_CONSTANTS.hostB.mac,
                port: 'Gi0/2',
                vlan: 10,
                learnedHow: 'dynamic-ingress',
              },
            );
            return {
              ...state,
              stage: 2,
              currentLocation: 'Subnet A (10.0.1.0/24) — ARP Broadcast & Unicast Reply',
              hostAArpCache: upsertArp(state.hostAArpCache, {
                ip: TOPOLOGY_CONSTANTS.hostB.ip,
                mac: TOPOLOGY_CONSTANTS.hostB.mac,
                interface: 'eth0',
                state: 'REACHABLE',
              }),
              sw1MacTable: sw1AfterArp,
              arpExchangeCount: state.arpExchangeCount + 1,
              lastArpNote:
                'Broadcast ARP Req (“Who has 10.0.1.20?”) → Unicast ARP Reply (“10.0.1.20 is at BB:BB:BB:00:00:0B”).',
            };
          },
        },
        {
          id: 'host-a-frame-tx',
          label: '3. Host A encapsulates Ethernet II frame',
          description:
            'Host A wraps the IPv4 packet (srcIP 10.0.1.10, dstIP 10.0.1.20) in an Ethernet II header with srcMAC AA:AA:AA:00:00:0A and dstMAC BB:BB:BB:00:00:0B, appends a valid CRC-32 FCS, and transmits onto SW1 Gi0/1.',
          apply: (state) => ({
            ...state,
            stage: 3,
            currentLocation: 'Link Host A → Switch SW1 (Gi0/1)',
            frame: {
              srcMAC: TOPOLOGY_CONSTANTS.hostA.mac,
              dstMAC: TOPOLOGY_CONSTANTS.hostB.mac,
              etherType: '0x0800 (IPv4)',
              fcsStatus: 'valid-crc32',
            },
          }),
        },
        {
          id: 'sw1-mac-forward',
          label: '4. Switch SW1 known-unicast forwarding',
          description:
            'SW1 refreshes AA:AA:AA:00:00:0A → Gi0/1, looks up dstMAC BB:BB:BB:00:00:0B → Gi0/2 in its CAM table, and switches the frame out Gi0/2 only. Because SW1 is a Layer 2 device, srcMAC, dstMAC, and IPv4 TTL remain completely untouched.',
          apply: (state) => ({
            ...state,
            stage: 4,
            currentLocation: 'Switch SW1 (Gi0/1 → Gi0/2 Known Unicast)',
            sw1MacTable: state.arpCacheWarm
              ? state.sw1MacTable
              : upsertMac(state.sw1MacTable, {
                  mac: TOPOLOGY_CONSTANTS.hostA.mac,
                  port: 'Gi0/1',
                  vlan: 10,
                  learnedHow: 'dynamic-ingress',
                }),
          }),
        },
        {
          id: 'host-b-delivery',
          label: '5. Host B NIC filter & final delivery',
          description:
            'Host B’s NIC matches dstMAC BB:BB:BB:00:00:0B, verifies and strips the Ethernet II header/FCS, confirms dstIP 10.0.1.20, and delivers the payload with TTL unchanged (no router crossed).',
          apply: (state) => ({
            ...state,
            stage: 5,
            currentLocation: 'Host B (10.0.1.20) — Delivered',
            frame: {
              ...state.frame,
              fcsStatus: 'stripped-at-destination',
            },
            deliveryStatus: 'delivered',
          }),
        },
      ];
    }

    // =========================================================================
    // PATH 2: REMOTE SUBNET WITHOUT DEFAULT GATEWAY (Host A -> 10.0.2.50 FAILS)
    // =========================================================================
    if (!config.defaultGatewayConfigured) {
      return [
        {
          id: 'subnet-check',
          label: '1. Host A bitwise subnet check (off-link)',
          description:
            'Host A masks both IPs with 255.255.255.0 (/24): 10.0.1.10 → 10.0.1.0, whereas 10.0.2.50 → 10.0.2.0. The network prefixes differ, proving Server D is on a remote subnet reachable only via a Layer 3 router.',
          apply: (state) => ({
            ...state,
            stage: 1,
            sameSubnet: false,
            subnetCalculation: '10.0.1.10/24 → 10.0.1.0 ≠ 10.0.2.50/24 → 10.0.2.0 (Remote Subnet)',
            deliveryStatus: 'in-transit',
          }),
        },
        {
          id: 'host-route-lookup-miss',
          label: '2. Host A local route table lookup fails',
          description:
            'Host A checks its local routing table for 10.0.2.50. Only the directly connected route 10.0.1.0/24 dev eth0 exists — default route 0.0.0.0/0 is missing, so nextHop remains null.',
          apply: (state) => ({
            ...state,
            stage: 2,
            currentLocation: 'Host A (10.0.1.10) — Route Table Miss',
            nextHop: null,
          }),
        },
        {
          id: 'arp-suppressed',
          label: '3. Off-link ARP prevented by protocol rule',
          description:
            'Host A refuses to broadcast an ARP Request for 10.0.2.50. ARP resolves only on-link nextHop IPs inside 10.0.1.0/24; Router R1 blocks Layer 2 broadcasts from crossing onto 10.0.2.0/24 anyway.',
          apply: (state) => ({
            ...state,
            stage: 3,
            currentLocation: 'Host A (10.0.1.10) — Neighbor Subsystem',
            lastArpNote: 'ARP suppressed: 10.0.2.50 is off-link and no on-link gateway IP is configured.',
          }),
        },
        {
          id: 'wire-stays-idle',
          label: '4. Zero Ethernet frames transmitted on wire',
          description:
            'Without a valid nextHop MAC address, Host A’s NIC cannot construct an Ethernet II header. Switch SW1 and Router R1 receive zero frames.',
          apply: (state) => ({
            ...state,
            stage: 4,
            currentLocation: 'Host A NIC eth0 (Idle — No Frame Built)',
            frame: {
              srcMAC: null,
              dstMAC: null,
              etherType: '0x0800 (IPv4)',
              fcsStatus: 'none',
            },
          }),
        },
        {
          id: 'enetunreach-drop',
          label: '5. Packet dropped locally (Network Unreachable)',
          description:
            'Host A discards the packet inside its own kernel stack and immediately returns ENETUNREACH (“Network is unreachable”) to the calling application.',
          apply: (state) => ({
            ...state,
            stage: 5,
            currentLocation: 'Host A Kernel — Dropped (ENETUNREACH)',
            deliveryStatus: 'dropped-no-gateway',
            failureReason:
              'Network is unreachable: Host A has no default gateway (0.0.0.0/0) or static route for remote destination 10.0.2.50.',
          }),
        },
      ];
    }

    // =========================================================================
    // PATH 3: CROSS-SUBNET WITH TTL = 1 (Expires at Router R1 -> ICMP Time Exceeded)
    // =========================================================================
    if (config.initialTtl === 1) {
      return [
        {
          id: 'subnet-check',
          label: '1. Host A subnet check & gateway selection',
          description:
            'Bitwise AND shows 10.0.2.50 is off-link (10.0.1.0 ≠ 10.0.2.0). Host A matches its default route 0.0.0.0/0 → 10.0.1.1, setting nextHop = 10.0.1.1 while keeping dstIP = 10.0.2.50.',
          apply: (state) => ({
            ...state,
            stage: 1,
            sameSubnet: false,
            subnetCalculation: '10.0.1.10/24 → 10.0.1.0 ≠ 10.0.2.50/24 → 10.0.2.0 → Default Gateway 10.0.1.1',
            nextHop: TOPOLOGY_CONSTANTS.routerEth0.ip,
            deliveryStatus: 'in-transit',
          }),
        },
        {
          id: 'gateway-arp-and-hop1-frame',
          label: '2. ARP for Default Gateway (10.0.1.1) & Hop 1 frame',
          description: config.arpCacheWarm
            ? 'Host A uses its warm ARP entry 10.0.1.1 → 00:11:22:AA:AA:01 (Router R1 eth0) and builds the Hop 1 frame with dstMAC = R1 eth0 and dstIP = 10.0.2.50 (TTL = 1).'
            : 'Host A ARPs for its Default Gateway 10.0.1.1 (NOT 10.0.2.50!). R1 eth0 replies 00:11:22:AA:AA:01, SW1 learns AA..0A → Gi0/1 and 00:11..01 → Gi0/4, and Host A sends the Hop 1 frame (dstMAC 00:11:22:AA:AA:01, dstIP 10.0.2.50, TTL = 1).',
          apply: (state) => {
            const nextSw1 = config.arpCacheWarm
              ? state.sw1MacTable
              : upsertMac(
                  upsertMac(state.sw1MacTable, {
                    mac: TOPOLOGY_CONSTANTS.hostA.mac,
                    port: 'Gi0/1',
                    vlan: 10,
                    learnedHow: 'dynamic-ingress',
                  }),
                  {
                    mac: TOPOLOGY_CONSTANTS.routerEth0.mac,
                    port: 'Gi0/4',
                    vlan: 10,
                    learnedHow: 'dynamic-ingress',
                  },
                );
            return {
              ...state,
              stage: 2,
              currentLocation: 'Link Host A → Switch SW1 (Hop 1 Frame)',
              frame: {
                srcMAC: TOPOLOGY_CONSTANTS.hostA.mac,
                dstMAC: TOPOLOGY_CONSTANTS.routerEth0.mac,
                etherType: '0x0800 (IPv4)',
                fcsStatus: 'valid-crc32',
              },
              hostAArpCache: config.arpCacheWarm
                ? state.hostAArpCache
                : upsertArp(state.hostAArpCache, {
                    ip: TOPOLOGY_CONSTANTS.routerEth0.ip,
                    mac: TOPOLOGY_CONSTANTS.routerEth0.mac,
                    interface: 'eth0',
                    state: 'REACHABLE',
                  }),
              routerR1ArpCache: config.arpCacheWarm
                ? state.routerR1ArpCache
                : upsertArp(state.routerR1ArpCache, {
                    ip: TOPOLOGY_CONSTANTS.hostA.ip,
                    mac: TOPOLOGY_CONSTANTS.hostA.mac,
                    interface: 'eth0',
                    state: 'REACHABLE',
                  }),
              sw1MacTable: nextSw1,
              arpExchangeCount: config.arpCacheWarm ? state.arpExchangeCount : state.arpExchangeCount + 1,
              lastArpNote: config.arpCacheWarm
                ? 'Warm cache hit on Host A for gateway 10.0.1.1 → 00:11:22:AA:AA:01.'
                : 'Host A resolved gateway 10.0.1.1 → 00:11:22:AA:AA:01 via broadcast ARP Request / unicast Reply.',
            };
          },
        },
        {
          id: 'sw1-hop1-forward',
          label: '3. Switch SW1 forwards Hop 1 frame to Router R1',
          description:
            'SW1 looks up dstMAC 00:11:22:AA:AA:01 → Gi0/4 and switches the frame to Router R1 eth0. SW1 does not touch IPv4 TTL (still 1).',
          apply: (state) => ({
            ...state,
            stage: 3,
            currentLocation: 'Switch SW1 (Gi0/1 → Gi0/4) → Router R1 eth0',
          }),
        },
        {
          id: 'router-ttl-expired-drop',
          label: '4. Router R1 decapsulates, matches LPM, and drops on TTL = 0',
          description:
            'Router R1 strips the Subnet A Ethernet header, selects 10.0.2.0/24 via Longest-Prefix Match (/24 beats /16 and /0), and decrements TTL from 1 to 0. Because TTL reached 0, R1 must discard the packet instead of forwarding it onto Subnet B.',
          apply: (state) => ({
            ...state,
            stage: 4,
            currentLocation: 'Router R1 Forwarding Engine — Dropped (TTL = 0)',
            previousHopFrame: {
              srcMAC: TOPOLOGY_CONSTANTS.hostA.mac,
              dstMAC: TOPOLOGY_CONSTANTS.routerEth0.mac,
              link: 'Subnet A (10.0.1.0/24)',
            },
            frame: {
              srcMAC: null,
              dstMAC: null,
              etherType: '0x0800 (IPv4)',
              fcsStatus: 'stripped-at-router',
            },
            packet: {
              ...state.packet,
              ttl: 0,
            },
            routerRoutingTable: state.routerRoutingTable.map((route) => {
              const matched =
                route.prefix === '10.0.2.0/24' || route.prefix === '10.0.0.0/16' || route.prefix === '0.0.0.0/0';
              return {
                ...route,
                matched,
                selectedByLpm: route.prefix === '10.0.2.0/24',
              };
            }),
            lpmSelectedPrefix: '10.0.2.0/24',
            deliveryStatus: 'dropped-ttl-exceeded',
            failureReason: 'IPv4 TTL expired in transit at Router R1 (decremented 1 → 0 before egress eth1).',
          }),
        },
        {
          id: 'icmp-time-exceeded-return',
          label: '5. Router R1 returns ICMP Time Exceeded to Host A',
          description:
            'Router R1 originates an ICMP Time Exceeded (Type 11, Code 0) message from 10.0.1.1 back to 10.0.1.10 across SW1 (srcMAC 00:11:22:AA:AA:01 → dstMAC AA:AA:AA:00:00:0A). This exact mechanism is how traceroute discovers every router hop along a path.',
          apply: (state) => ({
            ...state,
            stage: 5,
            currentLocation: 'Host A (10.0.1.10) — Received ICMP Time Exceeded from 10.0.1.1',
            nextHop: TOPOLOGY_CONSTANTS.hostA.ip,
            frame: {
              srcMAC: TOPOLOGY_CONSTANTS.routerEth0.mac,
              dstMAC: TOPOLOGY_CONSTANTS.hostA.mac,
              etherType: '0x0800 (IPv4)',
              fcsStatus: 'valid-crc32',
            },
            packet: {
              srcIP: TOPOLOGY_CONSTANTS.routerEth0.ip,
              dstIP: TOPOLOGY_CONSTANTS.hostA.ip,
              ttl: 64,
              protocol: 'ICMP Time Exceeded (Type 11, Code 0)',
            },
            icmpErrorGenerated: 'ICMP Time Exceeded (Type 11, Code 0) from 10.0.1.1 → 10.0.1.10',
          }),
        },
      ];
    }

    // =========================================================================
    // PATH 4: FULL CROSS-SUBNET HOP-BY-HOP DELIVERY (Host A -> R1 -> Server D)
    // =========================================================================
    return [
      {
        id: 'subnet-check',
        label: '1. Host A subnet check & gateway selection',
        description:
          'Host A masks 10.0.1.10/24 (10.0.1.0) against 10.0.2.50/24 (10.0.2.0): different subnets! Host A consults its local route table, matches 0.0.0.0/0 → 10.0.1.1, and sets nextHop = 10.0.1.1 while preserving end-to-end dstIP = 10.0.2.50.',
        apply: (state) => ({
          ...state,
          stage: 1,
          sameSubnet: false,
          subnetCalculation: '10.0.1.10/24 → 10.0.1.0 ≠ 10.0.2.50/24 → 10.0.2.0 → Default Gateway 10.0.1.1',
          nextHop: TOPOLOGY_CONSTANTS.routerEth0.ip,
          deliveryStatus: 'in-transit',
        }),
      },
      {
        id: 'gateway-arp-and-hop1-frame',
        label: '2. ARP for Default Gateway (10.0.1.1) & Hop 1 encapsulation',
        description: config.arpCacheWarm
          ? 'Host A looks up nextHop 10.0.1.1 in its warm ARP cache (00:11:22:AA:AA:01) and encapsulates Hop 1: srcMAC = Host A (AA..0A), dstMAC = Router R1 eth0 (00:11..01), while srcIP = 10.0.1.10 and dstIP = 10.0.2.50.'
          : 'Host A broadcasts an ARP Request for nextHop 10.0.1.1 (never for remote 10.0.2.50!). Router R1 eth0 replies unicast with 00:11:22:AA:AA:01; SW1 learns AA..0A → Gi0/1 and 00:11..01 → Gi0/4. Host A builds Hop 1 frame with dstMAC = 00:11:22:AA:AA:01 and dstIP = 10.0.2.50.',
        apply: (state) => {
          const nextSw1 = config.arpCacheWarm
            ? state.sw1MacTable
            : upsertMac(
                upsertMac(state.sw1MacTable, {
                  mac: TOPOLOGY_CONSTANTS.hostA.mac,
                  port: 'Gi0/1',
                  vlan: 10,
                  learnedHow: 'dynamic-ingress',
                }),
                {
                  mac: TOPOLOGY_CONSTANTS.routerEth0.mac,
                  port: 'Gi0/4',
                  vlan: 10,
                  learnedHow: 'dynamic-ingress',
                },
              );
          return {
            ...state,
            stage: 2,
            currentLocation: 'Subnet A (10.0.1.0/24) — Hop 1 Frame Built at Host A',
            frame: {
              srcMAC: TOPOLOGY_CONSTANTS.hostA.mac,
              dstMAC: TOPOLOGY_CONSTANTS.routerEth0.mac,
              etherType: '0x0800 (IPv4)',
              fcsStatus: 'valid-crc32',
            },
            hostAArpCache: config.arpCacheWarm
              ? state.hostAArpCache
              : upsertArp(state.hostAArpCache, {
                  ip: TOPOLOGY_CONSTANTS.routerEth0.ip,
                  mac: TOPOLOGY_CONSTANTS.routerEth0.mac,
                  interface: 'eth0',
                  state: 'REACHABLE',
                }),
            routerR1ArpCache: config.arpCacheWarm
              ? state.routerR1ArpCache
              : upsertArp(state.routerR1ArpCache, {
                  ip: TOPOLOGY_CONSTANTS.hostA.ip,
                  mac: TOPOLOGY_CONSTANTS.hostA.mac,
                  interface: 'eth0',
                  state: 'REACHABLE',
                }),
            sw1MacTable: nextSw1,
            arpExchangeCount: config.arpCacheWarm ? state.arpExchangeCount : state.arpExchangeCount + 1,
            lastArpNote: config.arpCacheWarm
              ? 'Host A ARP cache hit: gateway 10.0.1.1 → 00:11:22:AA:AA:01.'
              : 'Subnet A ARP resolved default gateway 10.0.1.1 → 00:11:22:AA:AA:01.',
          };
        },
      },
      {
        id: 'sw1-hop1-forward',
        label: '3. Switch SW1 forwards Hop 1 frame to Router R1 eth0',
        description:
          'SW1 matches dstMAC 00:11:22:AA:AA:01 → Gi0/4 in its MAC table and delivers the Ethernet frame to Router R1 eth0 without touching MAC addresses, IPs, or TTL.',
        apply: (state) => ({
          ...state,
          stage: 3,
          currentLocation: 'Switch SW1 (Gi0/1 → Gi0/4) → Router R1 eth0',
        }),
      },
      {
        id: 'router-decapsulate-lpm-ttl',
        label: '4. Router R1 strips L2 frame, runs LPM, and decrements TTL',
        description: `Router R1 eth0 verifies the FCS and completely strips the Subnet A Ethernet header. Inspecting dstIP 10.0.2.50, three routes match (0.0.0.0/0, 10.0.0.0/16, and 10.0.2.0/24); Longest-Prefix Match selects 10.0.2.0/24 (/24 > /16 > /0) out eth1 with nextHop = 10.0.2.50. R1 decrements TTL (${config.initialTtl} → ${config.initialTtl - 1}) and updates the IPv4 header checksum.`,
        apply: (state) => ({
          ...state,
          stage: 4,
          currentLocation: 'Router R1 — L3 Forwarding Engine (L2 Stripped)',
          previousHopFrame: {
            srcMAC: TOPOLOGY_CONSTANTS.hostA.mac,
            dstMAC: TOPOLOGY_CONSTANTS.routerEth0.mac,
            link: 'Subnet A (10.0.1.0/24)',
          },
          nextHop: TOPOLOGY_CONSTANTS.serverD.ip,
          frame: {
            srcMAC: null,
            dstMAC: null,
            etherType: '0x0800 (IPv4)',
            fcsStatus: 'stripped-at-router',
          },
          packet: {
            ...state.packet,
            ttl: config.initialTtl - 1,
          },
          routerRoutingTable: state.routerRoutingTable.map((route) => {
            const matched =
              route.prefix === '10.0.2.0/24' || route.prefix === '10.0.0.0/16' || route.prefix === '0.0.0.0/0';
            return {
              ...route,
              matched,
              selectedByLpm: route.prefix === '10.0.2.0/24',
            };
          }),
          lpmSelectedPrefix: '10.0.2.0/24',
        }),
      },
      {
        id: 'router-egress-arp-reframe',
        label: '5. Router R1 egress ARP & brand-new Subnet B Ethernet header',
        description: config.arpCacheWarm
          ? 'Using its warm ARP entry 10.0.2.50 → DD:DD:DD:00:00:50 on eth1, Router R1 writes a brand-new Ethernet II header: srcMAC = R1 eth1 (00:11:22:BB:BB:02), dstMAC = Server D (DD:DD:DD:00:00:50), while srcIP (10.0.1.10) and dstIP (10.0.2.50) remain unchanged.'
          : 'On Subnet B (eth1), Router R1 broadcasts ARP Request “Who has 10.0.2.50? Tell 10.0.2.1”. Server D replies unicast DD:DD:DD:00:00:50, teaching SW2 both ports. R1 encapsulates the packet in a brand-new Ethernet II header: srcMAC = 00:11:22:BB:BB:02, dstMAC = DD:DD:DD:00:00:50, while srcIP and dstIP stay unchanged!',
        apply: (state) => {
          const nextSw2 = config.arpCacheWarm
            ? state.sw2MacTable
            : upsertMac(
                upsertMac(state.sw2MacTable, {
                  mac: TOPOLOGY_CONSTANTS.routerEth1.mac,
                  port: 'Gi0/1',
                  vlan: 20,
                  learnedHow: 'dynamic-ingress',
                }),
                {
                  mac: TOPOLOGY_CONSTANTS.serverD.mac,
                  port: 'Gi0/2',
                  vlan: 20,
                  learnedHow: 'dynamic-ingress',
                },
              );
          return {
            ...state,
            stage: 5,
            currentLocation: 'Subnet B (10.0.2.0/24) — Hop 2 Frame Built at Router R1 eth1',
            frame: {
              srcMAC: TOPOLOGY_CONSTANTS.routerEth1.mac,
              dstMAC: TOPOLOGY_CONSTANTS.serverD.mac,
              etherType: '0x0800 (IPv4)',
              fcsStatus: 'valid-crc32',
            },
            routerR1ArpCache: config.arpCacheWarm
              ? state.routerR1ArpCache
              : upsertArp(state.routerR1ArpCache, {
                  ip: TOPOLOGY_CONSTANTS.serverD.ip,
                  mac: TOPOLOGY_CONSTANTS.serverD.mac,
                  interface: 'eth1',
                  state: 'REACHABLE',
                }),
            sw2MacTable: nextSw2,
            headerRewrittenByRouter: true,
            arpExchangeCount: config.arpCacheWarm ? state.arpExchangeCount : state.arpExchangeCount + 1,
            lastArpNote: config.arpCacheWarm
              ? 'Router R1 eth1 ARP cache hit: 10.0.2.50 → DD:DD:DD:00:00:50.'
              : 'Subnet B ARP resolved Server D 10.0.2.50 → DD:DD:DD:00:00:50.',
          };
        },
      },
      {
        id: 'sw2-hop2-delivery',
        label: '6. Switch SW2 forwarding & final delivery at Server D',
        description: `SW2 switches dstMAC DD:DD:DD:00:00:50 out Gi0/2 to Server D. Server D verifies FCS, strips the Subnet B Ethernet header (seeing srcMAC 00:11:22:BB:BB:02 from R1 eth1, NOT Host A’s MAC!), and delivers the IPv4 packet from 10.0.1.10 → 10.0.2.50 with TTL = ${config.initialTtl - 1}.`,
        apply: (state) => ({
          ...state,
          stage: 6,
          currentLocation: 'Server D (10.0.2.50) — Delivered',
          frame: {
            ...state.frame,
            fcsStatus: 'stripped-at-destination',
          },
          deliveryStatus: 'delivered',
        }),
      },
    ];
  },
};
