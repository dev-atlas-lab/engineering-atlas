import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

export const ethernetDomainsScene: SceneDefinition = {
  id: 'net-ethernet-domains-scene',
  type: 'topology',
  title: 'Collision domains vs. broadcast domains on a switched Ethernet LAN',
  description:
    'A four-port Layer 2 switch isolates each full-duplex link into its own collision domain while flooding Layer 2 broadcasts across the entire VLAN until stopped by a Layer 3 router.',
  nodes: [
    {
      id: 'hostA',
      type: 'host',
      label: 'Host A · 10.0.1.10',
      position: { x: 40, y: 80 },
      data: {
        MAC: 'AA:AA:AA:00:00:0A',
        Link: 'Full-duplex 1 Gbps (Port Gi0/1)',
        'Collision domain': 'Isolated to link Gi0/1',
      },
      status: 'active',
    },
    {
      id: 'hostB',
      type: 'host',
      label: 'Host B · 10.0.1.20',
      position: { x: 40, y: 280 },
      data: {
        MAC: 'BB:BB:BB:00:00:0B',
        Link: 'Full-duplex 1 Gbps (Port Gi0/2)',
        'NIC filter': 'Accepts BB:BB:BB:00:00:0B and FF:FF:FF:FF:FF:FF',
      },
      status: 'active',
    },
    {
      id: 'sw1',
      type: 'network',
      label: 'L2 Switch · SW1',
      position: { x: 300, y: 180 },
      data: {
        Layer: 'Layer 2 (Data Link)',
        'Collision domains': '4 (one per active switch port)',
        'Broadcast behavior': 'Floods FF:FF:FF:FF:FF:FF out all VLAN ports except ingress',
      },
      status: 'active',
    },
    {
      id: 'r1',
      type: 'gateway',
      label: 'Router R1 · 10.0.1.1',
      position: { x: 560, y: 180 },
      data: {
        Layer: 'Layer 3 (Network)',
        Ingress: 'eth0 · 10.0.1.1/24 (MAC 00:11:22:AA:AA:01)',
        Egress: 'eth1 · 10.0.2.1/24',
        Boundary: 'Terminates Layer 2 broadcast domain',
      },
      status: 'active',
    },
    {
      id: 'serverD',
      type: 'server',
      label: 'Server D · 10.0.2.50',
      position: { x: 800, y: 180 },
      data: {
        Subnet: '10.0.2.0/24 (Separate broadcast domain)',
        MAC: 'DD:DD:DD:00:00:50',
        Isolation: 'Never receives Subnet A Layer 2 broadcasts',
      },
      status: 'active',
    },
  ],
  edges: [
    { id: 'a-sw1', source: 'hostA', target: 'sw1', edgeType: 'network', label: 'Gi0/1' },
    { id: 'sw1-b', source: 'sw1', target: 'hostB', edgeType: 'network', label: 'Gi0/2' },
    { id: 'sw1-r1', source: 'sw1', target: 'r1', edgeType: 'network', label: 'Gi0/4 → eth0' },
    { id: 'r1-d', source: 'r1', target: 'serverD', edgeType: 'network', label: 'eth1 · 10.0.2.0/24' },
  ],
  boundaries: [
    {
      id: 'subnet-a-bcast',
      label: 'Broadcast Domain 1 · 10.0.1.0/24',
      kind: 'network',
      nodeIds: ['hostA', 'hostB', 'sw1', 'r1'],
    },
    {
      id: 'subnet-b-bcast',
      label: 'Broadcast Domain 2 · 10.0.2.0/24',
      kind: 'network',
      nodeIds: ['serverD'],
    },
  ],
  states: [
    {
      id: 'overview',
      label: 'Per-port collision domains, per-subnet broadcast domains',
      description:
        'Each full-duplex switch port forms its own dedicated point-to-point link with separate TX and RX pairs, eliminating wire collisions. However, Host A, Host B, SW1, and R1 eth0 still share one Layer 2 broadcast domain.',
    },
    {
      id: 'unicast-frame',
      label: 'Known unicast stays on two switch ports',
      description:
        'When Host A sends an Ethernet II frame addressed to BB:BB:BB:00:00:0B, SW1 switches it directly from Gi0/1 to Gi0/2. Router R1 and Server D see zero traffic.',
      edgeOverrides: {
        'a-sw1': { animated: true, flow: 'allow', label: 'dstMAC BB..0B' },
        'sw1-b': { animated: true, flow: 'allow', label: 'unicast → Host B' },
      },
    },
    {
      id: 'broadcast-bounded',
      label: 'Layer 2 broadcast stops at Router R1',
      description:
        'When Host A sends a broadcast frame (dstMAC FF:FF:FF:FF:FF:FF), SW1 floods it to Host B and Router R1 eth0. Router R1 processes or drops the broadcast locally and blocks it from crossing onto 10.0.2.0/24.',
      edgeOverrides: {
        'a-sw1': { animated: true, flow: 'allow', label: 'dstMAC FF:FF:FF:FF:FF:FF' },
        'sw1-b': { animated: true, flow: 'allow', label: 'broadcast flood' },
        'sw1-r1': { animated: true, flow: 'allow', label: 'broadcast flood' },
        'r1-d': { animated: false, flow: 'blocked', label: 'L2 broadcast blocked at router' },
      },
    },
  ],
};

export const switchMacForwardingScene: SceneDefinition = {
  id: 'net-switch-mac-forwarding-scene',
  type: 'topology',
  title: 'Layer 2 switch MAC address table learning and forwarding',
  description:
    'Step-by-step view of a switch learning source MAC addresses on ingress ports, flooding unknown unicasts, forwarding known unicasts point-to-point, and flooding broadcasts.',
  nodes: [
    {
      id: 'hostA',
      type: 'host',
      label: 'Host A · 10.0.1.10',
      position: { x: 40, y: 70 },
      data: { MAC: 'AA:AA:AA:00:00:0A', Port: 'SW1 Gi0/1', Role: 'Sender' },
      status: 'active',
    },
    {
      id: 'hostB',
      type: 'host',
      label: 'Host B · 10.0.1.20',
      position: { x: 580, y: 70 },
      data: { MAC: 'BB:BB:BB:00:00:0B', Port: 'SW1 Gi0/2', Role: 'Target host' },
      status: 'active',
    },
    {
      id: 'sw1',
      type: 'network',
      label: 'Switch SW1',
      position: { x: 310, y: 190 },
      data: {
        'MAC Table': '(empty — cold boot)',
        'Aging timer': '300s default',
        Rule: 'Learn from ingress srcMAC; forward by dstMAC',
      },
      status: 'active',
    },
    {
      id: 'hostC',
      type: 'server',
      label: 'Host C · 10.0.1.30',
      position: { x: 40, y: 320 },
      data: { MAC: 'CC:CC:CC:00:00:0C', Port: 'SW1 Gi0/3', 'NIC Filter': 'Drops unrelated unicast frames' },
      status: 'active',
    },
    {
      id: 'r1',
      type: 'gateway',
      label: 'Gateway R1 · 10.0.1.1',
      position: { x: 580, y: 320 },
      data: { MAC: '00:11:22:AA:AA:01', Port: 'SW1 Gi0/4', 'NIC Filter': 'Drops unrelated unicast frames' },
      status: 'active',
    },
  ],
  edges: [
    { id: 'e-a-sw', source: 'hostA', target: 'sw1', edgeType: 'data', label: 'Gi0/1' },
    { id: 'e-sw-b', source: 'sw1', target: 'hostB', edgeType: 'data', label: 'Gi0/2' },
    { id: 'e-sw-c', source: 'sw1', target: 'hostC', edgeType: 'data', label: 'Gi0/3' },
    { id: 'e-sw-r1', source: 'sw1', target: 'r1', edgeType: 'data', label: 'Gi0/4' },
  ],
  boundaries: [
    {
      id: 'vlan10',
      label: 'VLAN 10 · 10.0.1.0/24',
      kind: 'network',
      nodeIds: ['hostA', 'hostB', 'sw1', 'hostC', 'r1'],
    },
  ],
  states: [
    {
      id: 'cold-table',
      label: '1. Cold MAC table after switch boot',
      description:
        'SW1 powers on with an empty Content-Addressable Memory (CAM) table. Until hosts transmit frames, SW1 does not know which MAC address lives on which port.',
    },
    {
      id: 'unknown-unicast',
      label: '2. Ingress learn + unknown-unicast flood',
      description:
        'Host A sends a frame (srcMAC AA..0A → dstMAC BB..0B) into Gi0/1. SW1 records AA..0A → Gi0/1 from the source MAC. Because BB..0B is not in the table yet, SW1 floods the frame out Gi0/2, Gi0/3, and Gi0/4 (never back out Gi0/1). Host C and R1 drop it in NIC hardware.',
      nodeOverrides: {
        sw1: {
          data: {
            'MAC Table': 'AA:AA:AA:00:00:0A → Gi0/1 (300s)',
            Decision: 'Unknown unicast (BB..0B) → flood Gi0/2, Gi0/3, Gi0/4',
          },
        },
        hostC: { data: { 'NIC Filter': 'Dropped in hardware (dstMAC ≠ CC..0C)' } },
        r1: { data: { 'NIC Filter': 'Dropped in hardware (dstMAC ≠ 00:11..01)' } },
      },
      edgeOverrides: {
        'e-a-sw': { animated: true, flow: 'allow', label: 'src AA..0A → dst BB..0B' },
        'e-sw-b': { animated: true, flow: 'allow', label: 'flood (accepted)' },
        'e-sw-c': { animated: true, flow: 'blocked', label: 'flood (NIC drops)' },
        'e-sw-r1': { animated: true, flow: 'blocked', label: 'flood (NIC drops)' },
      },
    },
    {
      id: 'reply-learns-b',
      label: '3. Host B reply teaches Gi0/2 + known-unicast forward',
      description:
        'Host B replies (srcMAC BB..0B → dstMAC AA..0A) on Gi0/2. SW1 learns BB..0B → Gi0/2 from the ingress source MAC, finds AA..0A → Gi0/1 in its CAM table, and forwards the reply exclusively out Gi0/1.',
      nodeOverrides: {
        sw1: {
          data: {
            'MAC Table': 'AA..0A → Gi0/1 | BB..0B → Gi0/2',
            Decision: 'Known unicast (AA..0A) → forward Gi0/1 only',
          },
        },
      },
      edgeOverrides: {
        'e-sw-b': { animated: true, flow: 'allow', label: 'reply src BB..0B' },
        'e-a-sw': { animated: true, flow: 'allow', label: 'unicast → Gi0/1' },
      },
    },
    {
      id: 'steady-state-unicast',
      label: '4. Deterministic point-to-point switching',
      description:
        'Subsequent frames between Host A and Host B match the CAM table in hardware nanosecond lookups, refreshing each entry’s 300-second aging timer while keeping Gi0/3 and Gi0/4 completely quiet.',
      nodeOverrides: {
        sw1: {
          data: {
            'MAC Table': 'AA..0A → Gi0/1 | BB..0B → Gi0/2 (refreshed)',
            Decision: 'Hardware wire-speed unicast Gi0/1 ↔ Gi0/2',
          },
        },
      },
      edgeOverrides: {
        'e-a-sw': { animated: true, flow: 'allow', label: 'known unicast' },
        'e-sw-b': { animated: true, flow: 'allow', label: 'known unicast' },
      },
    },
    {
      id: 'broadcast-flood',
      label: '5. Broadcast frame (FF:FF:FF:FF:FF:FF) always floods',
      description:
        'Even with a warm MAC table, a Layer 2 broadcast (such as an IPv4 ARP Request) targets every station in the VLAN. SW1 floods it out Gi0/2, Gi0/3, and Gi0/4.',
      nodeOverrides: {
        sw1: {
          data: {
            'MAC Table': 'AA..0A → Gi0/1 | BB..0B → Gi0/2',
            Decision: 'Broadcast dstMAC → flood all ports except Gi0/1',
          },
        },
      },
      edgeOverrides: {
        'e-a-sw': { animated: true, flow: 'allow', label: 'dst FF:FF:FF:FF:FF:FF' },
        'e-sw-b': { animated: true, flow: 'allow', label: 'broadcast' },
        'e-sw-c': { animated: true, flow: 'allow', label: 'broadcast' },
        'e-sw-r1': { animated: true, flow: 'allow', label: 'broadcast' },
      },
    },
  ],
};

export const arpResolutionScene: SceneDefinition = {
  id: 'net-arp-resolution-scene',
  type: 'sequence',
  title: 'IPv4 ARP resolution across an Ethernet switch',
  description:
    'Sequence diagram showing Host A broadcasting an ARP Request for 10.0.1.20, Switch SW1 flooding the request, Host C ignoring it, Host B returning a unicast ARP Reply, and Host A transmitting its buffered IPv4 packet.',
  nodes: [
    {
      id: 'hostA',
      type: 'host',
      label: 'Host A (10.0.1.10)',
      position: { x: 0, y: 0 },
      data: { MAC: 'AA:AA:AA:00:00:0A', 'ARP Cache': '(empty)' },
      status: 'active',
    },
    {
      id: 'sw1',
      type: 'network',
      label: 'Switch SW1',
      position: { x: 0, y: 0 },
      data: { 'MAC Table': '(empty)' },
      status: 'active',
    },
    {
      id: 'hostB',
      type: 'server',
      label: 'Host B (10.0.1.20)',
      position: { x: 0, y: 0 },
      data: { MAC: 'BB:BB:BB:00:00:0B', 'ARP Cache': '(empty)' },
      status: 'active',
    },
    {
      id: 'hostC',
      type: 'host',
      label: 'Host C (10.0.1.30)',
      position: { x: 0, y: 0 },
      data: { MAC: 'CC:CC:CC:00:00:0C', Role: 'Bystander on 10.0.1.0/24' },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'arp-1',
      source: 'hostA',
      target: 'sw1',
      label: 'ARP Req · Who has 10.0.1.20? Tell 10.0.1.10 (dst FF:FF:FF:FF:FF:FF)',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'arp-2',
      source: 'sw1',
      target: 'hostC',
      label: 'Broadcast flood → Host C ignores (target IP ≠ 10.0.1.30)',
      edgeType: 'network',
      flow: 'blocked',
    },
    {
      id: 'arp-3',
      source: 'sw1',
      target: 'hostB',
      label: 'Broadcast flood → Host B matches 10.0.1.20',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'arp-4',
      source: 'hostB',
      target: 'sw1',
      label: 'ARP Reply · 10.0.1.20 is at BB:BB:BB:00:00:0B (unicast to AA..0A)',
      edgeType: 'response',
      flow: 'allow',
    },
    {
      id: 'arp-5',
      source: 'sw1',
      target: 'hostA',
      label: 'Known unicast → Gi0/1 delivers ARP Reply to Host A',
      edgeType: 'response',
      flow: 'allow',
    },
    {
      id: 'arp-6',
      source: 'hostA',
      target: 'hostB',
      label: 'IPv4 packet sent in Ethernet frame (dstMAC BB:BB:BB:00:00:0B)',
      edgeType: 'data',
      flow: 'allow',
    },
  ],
  states: [
    {
      id: 's0',
      label: 'ARP cache miss on Host A',
      description:
        'Host A wants to send an IPv4 packet to 10.0.1.20. Bitwise subnet masking confirms 10.0.1.20 is on the local /24 link, but Host A’s ARP cache has no MAC entry for 10.0.1.20, so the OS holds the outbound packet in an INCOMPLETE neighbor queue.',
    },
    {
      id: 's1',
      label: 'Host A broadcasts ARP Request (EtherType 0x0806)',
      description:
        'Host A transmits an ARP Request encapsulated in a broadcast Ethernet frame (srcMAC AA:AA:AA:00:00:0A, dstMAC FF:FF:FF:FF:FF:FF). SW1 immediately learns AA:AA:AA:00:00:0A → Gi0/1.',
      nodeOverrides: {
        hostA: { data: { 'ARP Cache': '10.0.1.20 → INCOMPLETE' } },
        sw1: { data: { 'MAC Table': 'AA:AA:AA:00:00:0A → Gi0/1' } },
      },
    },
    {
      id: 's2',
      label: 'Bystander Host C receives broadcast and discards ARP payload',
      description:
        'Because dstMAC is FF:FF:FF:FF:FF:FF, Host C’s NIC must pass the ARP frame up to its ARP handler. Seeing target IP 10.0.1.20 ≠ 10.0.1.30, Host C silently drops the request without replying.',
    },
    {
      id: 's3',
      label: 'Target Host B matches 10.0.1.20 and caches Host A',
      description:
        'Host B sees its own IP (10.0.1.20) in the ARP target field. Before replying, Host B opportunistically caches 10.0.1.10 → AA:AA:AA:00:00:0A from the sender fields so it will not need a reverse ARP Request.',
      nodeOverrides: {
        hostB: { data: { 'ARP Cache': '10.0.1.10 → AA:AA:AA:00:00:0A (REACHABLE)' } },
      },
    },
    {
      id: 's4',
      label: 'Host B sends unicast ARP Reply',
      description:
        'Host B sends an ARP Reply directly to AA:AA:AA:00:00:0A (unicast, not broadcast!). SW1 learns BB:BB:BB:00:00:0B → Gi0/2 from the reply’s source MAC.',
      nodeOverrides: {
        sw1: { data: { 'MAC Table': 'AA..0A → Gi0/1 | BB..0B → Gi0/2' } },
      },
    },
    {
      id: 's5',
      label: 'SW1 forwards unicast reply and Host A updates ARP cache',
      description:
        'SW1 switches the ARP Reply out Gi0/1 only (Host C never sees the reply). Host A transitions 10.0.1.20 → BB:BB:BB:00:00:0B to REACHABLE.',
      nodeOverrides: {
        hostA: { data: { 'ARP Cache': '10.0.1.20 → BB:BB:BB:00:00:0B (REACHABLE)' } },
      },
    },
    {
      id: 's6',
      label: 'Buffered IPv4 packet dequeued and delivered point-to-point',
      description:
        'Host A wraps the waiting IPv4 packet (EtherType 0x0800) with dstMAC BB:BB:BB:00:00:0B and sends it across SW1 directly to Host B.',
    },
  ],
};

const ethernetFramesAndDomains: LessonBody = {
  learningObjectives: [
    'Identify every field of an Ethernet II frame and explain how EtherType and the FCS CRC-32 trailer work',
    'Explain how a network interface card (NIC) filters MAC addresses in hardware before interrupting the OS kernel',
    'Distinguish collision domains from broadcast domains across hubs, Layer 2 switches, and Layer 3 routers',
  ],
  analogy:
    'Think of an Ethernet II frame as a sealed inter-office courier pouch inside a single building floor: the outside label names the recipient desk’s hardware badge (Destination MAC), the sender’s badge (Source MAC), what protocol document sits inside (EtherType), and a tamper-check seal on the back flap (FCS). That courier never leaves the floor — reaching another building requires handing the inner IP document to a mailroom router.',
  sections: [
    {
      heading: 'Why Layer 2 framing exists on local links',
      blocks: [
        {
          type: 'paragraph',
          text: 'IP packets carry logical end-to-end addresses such as 10.0.1.10 and 10.0.2.50, but raw bits on a copper cable or fiber strand have no built-in notion of where a packet starts, ends, who on the shared local wire should read it, or whether electromagnetic noise flipped a bit in transit. Layer 2 (the Data Link layer, standardized for local area networks by IEEE 802.3 Ethernet) turns a raw physical bitstream into discrete, integrity-checked frames delivered from one network interface card (NIC) to another on the same link.',
        },
      ],
    },
    {
      heading: 'Anatomy of an Ethernet II frame',
      blocks: [
        {
          type: 'paragraph',
          text: 'Modern TCP/IP networks use the Ethernet II (DIX) frame format. Before the frame itself, the physical layer transmits an 8-byte Preamble and Start Frame Delimiter (7 bytes of alternating 10101010 followed by 10101011) so the receiving NIC’s clock locks onto the incoming bit timing. Immediately after the delimiter comes the 14-byte header, the payload, and a 4-byte trailer:',
        },
        {
          type: 'code',
          code: '+--------------------+--------------------+-----------+------------------------+-------------+\n| Destination MAC    | Source MAC         | EtherType | Payload (IP / ARP)     | FCS (CRC32) |\n| 6 bytes (48 bits)  | 6 bytes (48 bits)  | 2 bytes   | 46 – 1500 bytes (MTU)  | 4 bytes     |\n+--------------------+--------------------+-----------+------------------------+-------------+\n  e.g. BB:BB:BB..0B    e.g. AA:AA:AA..0A    0x0800 IPv4\n  (first so NIC ASIC                        0x0806 ARP\n   can filter early!)                       0x86DD IPv6\n                                            0x8100 802.1Q VLAN tag (inserts 4 bytes)',
          caption: 'Ethernet II frame layout on the wire (18 bytes of L2 overhead around a standard 1500-byte MTU payload).',
        },
        {
          type: 'list',
          items: [
            'Destination MAC (6 bytes): Placed first intentionally so cut-through switches and NIC hardware can decide whether to forward or discard the frame within the first 48 bits.',
            'Source MAC (6 bytes): Always the burnt-in or virtual unicast MAC of the transmitting NIC on this link. Switches read this field to learn where devices live.',
            'EtherType (2 bytes): Demultiplexes the payload for the receiver’s OS kernel — 0x0800 hands the payload to the IPv4 stack, 0x0806 to ARP, 0x86DD to IPv6, and 0x8100 indicates an inserted 4-byte IEEE 802.1Q VLAN tag.',
            'Payload (46–1500 bytes standard, up to ~9000 bytes with Jumbo Frames): If an upper-layer packet is shorter than 46 bytes (for example, a 28-byte ARP message), the NIC pads it with zeros to enforce the minimum 64-byte Ethernet frame size.',
            'Frame Check Sequence — FCS (4 bytes): A CRC-32 polynomial checksum computed over the MAC headers, EtherType, and payload. If the receiver’s calculated CRC does not match the FCS trailer, the NIC silently drops the damaged frame in hardware. Ethernet never sends Layer 2 acknowledgments or retransmissions — recovery is left to higher layers like TCP or the application.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer perspective: When you run tcpdump or Wireshark on your laptop, you rarely see the 4-byte FCS trailer — the NIC hardware verifies and strips the FCS before handing valid frames to the OS kernel via DMA.',
        },
      ],
    },
    {
      heading: 'NIC hardware MAC filtering vs. promiscuous mode',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every frame arriving on a NIC port is inspected first by silicon on the network card, not by your CPU. Under normal operation, the NIC accepts a frame and raises an interrupt/poll event for the kernel only when the Destination MAC matches one of three categories: (1) the NIC’s own unicast MAC address, (2) the Layer 2 broadcast address FF:FF:FF:FF:FF:FF, or (3) a multicast MAC address to which the host has explicitly subscribed (such as 01:00:5E:xx:xx:xx for IPv4 multicast or 33:33:xx:xx:xx:xx for IPv6 Neighbor Discovery). All other unicast frames are discarded at zero CPU cost. Enabling promiscuous mode (what packet capture tools or Linux software bridges do) instructs the NIC to bypass that filter and pass every arriving frame to the kernel.',
        },
      ],
    },
    {
      heading: 'Collision domains vs. broadcast domains',
      blocks: [
        {
          type: 'paragraph',
          text: 'Understanding how local networks scale requires separating two classic failure boundaries that engineers frequently conflate: collision domains (a Layer 1 shared-wire constraint) and broadcast domains (a Layer 2 flooding scope).',
        },
        {
          type: 'comparisonTable',
          headers: ['Device / Link Type', 'OSI Layer', 'Collision Domain Behavior', 'Broadcast Domain Behavior'],
          rows: [
            [
              'Legacy Hub (Repeater)',
              'Layer 1 (Physical)',
              'One shared collision domain across all ports; half-duplex CSMA/CD required because simultaneous TX collides electrically.',
              'One shared broadcast domain across all ports.',
            ],
            [
              'Ethernet Switch',
              'Layer 2 (Data Link)',
              'Breaks collision domains: every port is an independent point-to-point link. With modern full-duplex TX/RX pairs, collisions cannot occur.',
              'Extends the broadcast domain: floods FF:FF:FF:FF:FF:FF out every port in the same VLAN.',
            ],
            [
              'Router (or L3 VLAN SVI)',
              'Layer 3 (Network)',
              'Each router interface terminates its own link-level collision domain.',
              'Bounds (terminates) broadcast domains: Layer 2 broadcasts never cross a router into another subnet by default.',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer perspective: Putting 10,000 bare-metal or bridged workloads into one flat /16 Layer 2 VLAN avoids collisions on full-duplex switch ports, yet still melts host CPUs and virtual switch uplinks with constant ARP and DHCP broadcast chatter. Subnets and VLANs exist to keep broadcast domains small and fault-isolated.',
        },
      ],
    },
    {
      heading: 'Common misconceptions & failure modes',
      blocks: [
        {
          type: 'list',
          items: [
            'Misconception — “Full-duplex Ethernet still uses CSMA/CD”: On modern twisted-pair and fiber links connected to switches, transmit and receive run on separate wire pairs/wavelengths simultaneously. CSMA/CD is disabled; seeing late collisions or FCS/CRC counters climb in ethtool -S or switch port stats indicates a bad cable, failing SFP transceiver, or a forced duplex mismatch (one side hardcoded to full-duplex while the peer auto-negotiates half-duplex).',
            'Failure mode — MTU mismatch (“silent black hole”): Standard Ethernet payloads top out at 1500 bytes, whereas cloud VPC fabrics (such as AWS Nitro at 9001 bytes) or VXLAN overlays use different MTUs. Oversized Ethernet frames with no fragmentation path are dropped at the L2/L3 boundary while tiny ping packets succeed.',
          ],
        },
      ],
    },
  ],
  visualization: ethernetDomainsScene,
  knowledgeCheck: [
    {
      id: 'net-kc-ethernet-switches-and-arp-1',
      type: 'single-choice',
      prompt:
        'A 24-port Layer 2 switch has 10 workstations plugged into VLAN 1, and port 24 connects to a router interface (10.0.1.1/24) whose other interface connects to a second switch with 8 servers in 10.0.2.0/24. Assuming default VLAN configuration, how many broadcast domains and how many active switch-link collision domains exist across the whole topology?',
      difficulty: 'intermediate',
      learningObjective:
        'Distinguish collision domains from broadcast domains across hubs, Layer 2 switches, and Layer 3 routers',
      options: [
        {
          id: 'a',
          label: '20 broadcast domains and 2 collision domains across the switches',
          correct: false,
          explanation:
            'This reverses the roles of switches and routers: switches isolate collision domains per port, while routers isolate broadcast domains per subnet/VLAN.',
        },
        {
          id: 'b',
          label: '2 broadcast domains and 20 separate per-link collision domains',
          correct: true,
          explanation:
            'Correct — the router splits the two /24 subnets into 2 distinct broadcast domains, while each active switch port link (10 workstations + 1 router link on Switch 1, plus 8 servers + 1 router link on Switch 2 = 20 links) is an isolated per-link collision domain.',
        },
        {
          id: 'c',
          label: '1 broadcast domain because switches bridge frames across routers',
          correct: false,
          explanation:
            'Routers terminate Layer 2 frames and never forward FF:FF:FF:FF:FF:FF broadcasts onto other subnets by default.',
        },
        {
          id: 'd',
          label: '2 broadcast domains and 0 collision domains on full-duplex links',
          correct: false,
          explanation:
            'Each full-duplex point-to-point link is still counted architecturally as a 2-node collision domain where collisions are prevented by dedicated TX/RX paths.',
        },
      ],
    },
    {
      id: 'net-kc-ethernet-switches-and-arp-2',
      type: 'single-choice',
      prompt:
        'What happens when a receiving NIC computes a CRC-32 over an incoming Ethernet II frame and discovers it does not match the 4-byte FCS trailer?',
      difficulty: 'beginner',
      learningObjective:
        'Identify every field of an Ethernet II frame and explain how EtherType and the FCS CRC-32 trailer work',
      options: [
        {
          id: 'a',
          label: 'The NIC drops the frame in hardware and increments an RX CRC error counter with no Layer 2 retry',
          correct: true,
          explanation:
            'Correct — Ethernet provides error detection via FCS, not Layer 2 acknowledgment or retransmission. The NIC silently discards the damaged frame without notifying the sender; higher-layer protocols such as TCP detect the missing data and retransmit.',
        },
        {
          id: 'b',
          label: 'The NIC sends an Ethernet NAK control frame back to the Source MAC requesting immediate retry',
          correct: false,
          explanation:
            'Standard IEEE 802.3 Ethernet is connectionless and unacknowledged; there is no NAK control frame.',
        },
        {
          id: 'c',
          label: 'The NIC passes the damaged payload up to the OS kernel with an EtherType error flag requesting retry',
          correct: false,
          explanation:
            'Delivering corrupted headers or payloads to the IP stack would risk misrouting or memory corruption; NICs discard bad-FCS frames in silicon.',
        },
      ],
    },
  ],
};

const layer2SwitchingAndMacTables: LessonBody = {
  learningObjectives: [
    'Trace the exact algorithm a Layer 2 switch uses to populate its CAM / MAC address table from ingress source MACs',
    'Predict switch forwarding behavior for unknown unicast, known unicast, same-port filter, and broadcast frames',
    'Diagnose real-world Layer 2 failures including broadcast storms, MAC flapping, and CAM table exhaustion',
  ],
  analogy:
    'A Layer 2 switch works like an observant receptionist in a hallway of numbered office doors who starts the morning with a blank notepad: whenever someone walks out of Door 3 and says “From Alice to Bob,” the receptionist immediately jots down “Alice = Door 3” (source learning). If Bob is not on the notepad yet, the receptionist calls out into every other doorway except Door 3 (unknown-unicast flood); the moment Bob answers from Door 7, “Bob = Door 7” goes on the notepad and every future message between Alice and Bob goes straight between Doors 3 and 7 in silence.',
  sections: [
    {
      heading: 'Inside the switch: ASICs and the CAM table',
      blocks: [
        {
          type: 'paragraph',
          text: 'A Layer 2 Ethernet switch looks physically similar to a legacy hub, yet internally it is a multi-port wire-speed bridge driven by dedicated switching ASICs and Content-Addressable Memory (CAM). Unlike ordinary RAM (where you supply a memory address and receive data), CAM accepts a 48-bit MAC address + VLAN ID as input and returns the associated switch port in a single clock cycle. Crucially, a pure Layer 2 switch has no IP address required on its data-plane ports — its forwarding engine inspects only the outer Ethernet header.',
        },
      ],
    },
    {
      heading: 'The two-step switching algorithm: Learn on Source, Forward on Destination',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every single valid Ethernet frame arriving on an ingress switch port triggers two independent operations in strict order:',
        },
        {
          type: 'code',
          code: 'onFrameIngress(ingressPort, vlanId, frame):\n  // STEP 1: LEARN from Source MAC\n  macTable.upsert(\n    key   = (vlanId, frame.srcMAC),\n    port  = ingressPort,\n    timer = 300s   // reset aging countdown\n  )\n\n  // STEP 2: FORWARD / FLOOD / FILTER on Destination MAC\n  if frame.dstMAC == FF:FF:FF:FF:FF:FF or isMulticast(frame.dstMAC):\n    floodAllPortsInVlanExcept(vlanId, ingressPort)          // Broadcast / Multicast\n  else:\n    egressPort = macTable.lookup(vlanId, frame.dstMAC)\n    if egressPort == null:\n      floodAllPortsInVlanExcept(vlanId, ingressPort)        // Unknown unicast!\n    else if egressPort == ingressPort:\n      dropFrame()                                           // Filter (already on segment)\n    else:\n      forwardOutSinglePort(egressPort, frame)               // Known unicast!',
          caption: 'Deterministic Layer 2 learning bridge control loop (IEEE 802.1D).',
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Why switches NEVER learn from Destination MAC: Any host can stamp an arbitrary or not-yet-located Destination MAC on an outbound frame. Learning from dstMAC on ingress would falsely tell the switch that the target lives on the sender’s port, black-holing all return traffic! Only srcMAC proves which port just transmitted the frame.',
        },
      ],
    },
    {
      heading: 'Aging, mobility, and Linux virtual bridges',
      blocks: [
        {
          type: 'paragraph',
          text: 'MAC table entries are not permanent: if a host stays silent longer than the aging timer (typically 300 seconds on physical switches and Linux bridges), its entry expires so stale port mappings do not linger forever. If a laptop unplugs from port Gi0/1 and plugs into Gi0/8, or a virtual machine live-migrates from Hypervisor 1 to Hypervisor 2, the very first frame transmitted from its new port overwrites the MAC table entry immediately.',
        },
        {
          type: 'code',
          code: '$ bridge fdb show br0\naa:aa:aa:00:00:0a dev veth-app1 master br0\nbb:bb:bb:00:00:0b dev veth-db1  master br0\n00:11:22:aa:aa:01 dev eth0      master br0',
          language: 'bash',
          caption: 'Inspecting the Layer 2 Forwarding Database (MAC table) on a Linux host running Docker or KVM bridges.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'DevOps Engineer perspective: Inside every Docker host and many Kubernetes CNI plugins (such as Flannel host-gw or bridge mode), a Linux software bridge (docker0 or cni0) runs this exact same MAC-learning algorithm across virtual Ethernet (veth) pairs connecting container network namespaces.',
        },
      ],
    },
    {
      heading: 'Layer 2 failure modes: Loops, MAC flapping, and CAM exhaustion',
      blocks: [
        {
          type: 'list',
          items: [
            'Layer 2 switching loops & broadcast storms: Ethernet headers have NO Time-To-Live (TTL) field! If two switches are connected by redundant cables without Spanning Tree Protocol (STP/RSTP) or LACP link aggregation, a single broadcast or unknown-unicast frame floods endlessly around the ring at wire speed, multiplying across links until CPU and bandwidth collapse.',
            'MAC address flapping: During a switching loop (or a misconfigured active-active NIC bond without switch LACP), the same Source MAC arrives alternately on Port 1 and Port 2 thousands of times per second, thrashing the CAM table and causing erratic packet loss.',
            'CAM table overflow (MAC flooding attack): If a buggy VM or attacker transmits tens of thousands of frames with forged random Source MACs until hardware CAM fills up, traditional switches cannot learn new entries and fall back to flooding unknown unicasts out all ports — turning the switch into an eavesdroppable hub. Port security (sticky MAC / max-MAC limits) prevents this.',
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Cloud Engineer perspective: Public cloud virtual networks (AWS VPC, Azure VNet, GCP VPC) do not run traditional flooding Ethernet switches or STP under the hood. Their SDN hypervisors know every VM’s IP-to-MAC-to-physical-host mapping from the control plane in advance, eliminating unknown-unicast flooding and Layer 2 broadcast storms altogether.',
        },
      ],
    },
  ],
  visualization: switchMacForwardingScene,
  knowledgeCheck: [
    {
      id: 'net-kc-ethernet-switches-and-arp-3',
      type: 'scenario',
      prompt:
        'Switch SW1 has just rebooted (empty MAC table). Host A (MAC AA..0A on Gi0/1) already has Host B’s MAC (BB..0B on Gi0/2) in a static ARP entry and sends an IPv4 unicast frame directly to BB..0B. Host C is on Gi0/3. What does SW1 do with this very first frame?',
      difficulty: 'intermediate',
      learningObjective:
        'Predict switch forwarding behavior for unknown unicast, known unicast, same-port filter, and broadcast frames',
      options: [
        {
          id: 'a',
          label: 'Drops the frame and originates an ARP Request on Host A’s behalf to locate BB..0B',
          correct: false,
          explanation:
            'A Layer 2 switch does not originate ARP requests for transit frames and never drops unknown unicasts — it floods them so they still reach the destination.',
        },
        {
          id: 'b',
          label: 'Learns AA..0A → Gi0/1 and floods the unknown-unicast frame out Gi0/2 and Gi0/3',
          correct: true,
          explanation:
            'Correct — even though dstMAC BB..0B is a unicast address, SW1 does not have BB..0B in its CAM table yet, so it floods out all ports in the VLAN except ingress port Gi0/1 (where Host C’s NIC silently discards it).',
        },
        {
          id: 'c',
          label: 'Learns both AA..0A → Gi0/1 and BB..0B → Gi0/2 from the header and forwards out Gi0/2',
          correct: false,
          explanation:
            'SW1 has no way to know BB..0B is on Gi0/2 until Host B transmits a frame with BB..0B as the Source MAC.',
        },
      ],
    },
    {
      id: 'net-kc-ethernet-switches-and-arp-4',
      type: 'single-choice',
      prompt: 'Why is an accidental Layer 2 loop between two switches far more catastrophic within seconds than a Layer 3 routing loop?',
      difficulty: 'intermediate',
      learningObjective:
        'Diagnose real-world Layer 2 failures including broadcast storms, MAC flapping, and CAM table exhaustion',
      options: [
        {
          id: 'a',
          label: 'Switches rewrite MAC addresses on every loop pass, exhausting CAM entries and causing FCS overflows',
          correct: false,
          explanation:
            'Layer 2 switches never rewrite source or destination MAC addresses or modify payloads when bridging Ethernet frames.',
        },
        {
          id: 'b',
          label: 'Switches forward loops without TCP congestion control, whereas routers pause looped flows via ICMP',
          correct: false,
          explanation:
            'Neither switches nor routers terminate end-to-end TCP congestion control for transit traffic; Layer 3 loops terminate because routers decrement IP TTL.',
        },
        {
          id: 'c',
          label: 'Ethernet has no TTL field, so switches endlessly replicate and flood looped broadcasts at wire speed',
          correct: true,
          explanation:
            'Correct — IPv4 packets have a TTL (Hop Limit in IPv6) that routers decrement to zero, whereas Ethernet II frames lack any hop counter and replicate across every trunk/access link in a looped topology.',
        },
      ],
    },
  ],
};

const arpAndIpv6NeighborDiscovery: LessonBody = {
  learningObjectives: [
    'Explain the address-resolution gap between Layer 3 IPv4 addresses and Layer 2 Ethernet MAC addresses',
    'Trace ARP Request (broadcast), ARP Reply (unicast), ARP cache aging states, and Gratuitous ARP failover mechanics',
    'Contrast IPv4 ARP with IPv6 Neighbor Discovery Protocol (NDP) Neighbor Solicitation / Neighbor Advertisement over solicited-node multicast',
  ],
  analogy:
    'Knowing a colleague’s IPv4 address on your subnet is like knowing their name (“Jordan Chen”) after walking onto an open-plan floor where desks are labeled only by hardware serial plates (MAC addresses). ARP Request is standing at the doorway and asking the whole room (broadcast): “Whoever is Jordan Chen, what desk plate are you sitting at? I’m Alex at Desk AA-0A.” Only Jordan replies quietly to Alex (unicast): “I’m at Desk BB-0B,” and both jot the pairing on a sticky note (ARP cache) for the next few minutes.',
  sections: [
    {
      heading: 'The Layer 3-to-Layer 2 gap on Ethernet',
      blocks: [
        {
          type: 'paragraph',
          text: 'When your application calls connect("10.0.1.20", 5432), the OS networking stack builds an IPv4 packet with dstIP = 10.0.1.20. Before the NIC can place that packet onto an Ethernet link, it must fill in the 48-bit Destination MAC field of the Ethernet II header. Because MAC addresses are assigned by hardware manufacturers (or hypervisors) and have no mathematical formula linking them to IPv4 addresses, the host needs a dynamic lookup protocol on the local link: the Address Resolution Protocol (ARP, RFC 826).',
        },
      ],
    },
    {
      heading: 'How IPv4 ARP works internally',
      blocks: [
        {
          type: 'paragraph',
          text: 'ARP sits directly inside Ethernet frames using EtherType 0x0806 (it is not wrapped inside an IPv4 header). Suppose Host A (10.0.1.10, MAC AA:AA:AA:00:00:0A) wants to reach Host B (10.0.1.20) after confirming via its subnet mask that 10.0.1.20 is on the local LAN:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'ARP Cache Lookup: Host A checks its kernel neighbor table (ip neigh). On a cache hit in REACHABLE or STALE state, Host A immediately encapsulates the IPv4 packet and transmits it with zero ARP traffic.',
            'Packet Buffering (INCOMPLETE): On a cache miss, the kernel creates an INCOMPLETE neighbor entry, queues the outbound IPv4 packet briefly in memory, and triggers an ARP Request.',
            'ARP Request (Layer 2 Broadcast): Host A transmits an Ethernet frame with srcMAC = AA:AA:AA:00:00:0A, dstMAC = FF:FF:FF:FF:FF:FF, and EtherType = 0x0806. Inside the 28-byte ARP payload: Opcode = 1 (Request), Sender IP = 10.0.1.10, Sender MAC = AA:AA:AA:00:00:0A, Target IP = 10.0.1.20, Target MAC = 00:00:00:00:00:00 (unknown).',
            'Opportunistic Cache + ARP Reply (Layer 2 Unicast): Every NIC in the broadcast domain receives the request, but only 10.0.1.20 answers. Host B records 10.0.1.10 → AA:AA:AA:00:00:0A in its own ARP cache first, then sends Opcode = 2 (Reply) inside a unicast Ethernet frame (srcMAC = BB:BB:BB:00:00:0B, dstMAC = AA:AA:AA:00:00:0A).',
            'Cache Completion & Dequeue: Host A updates 10.0.1.20 → BB:BB:BB:00:00:0B to REACHABLE and immediately transmits the queued IPv4 packet.',
          ],
        },
        {
          type: 'code',
          code: '$ ip neigh show dev eth0\n10.0.1.1  lladdr 00:11:22:aa:aa:01 REACHABLE\n10.0.1.20 lladdr bb:bb:bb:00:00:0b STALE\n10.0.1.99                          INCOMPLETE',
          language: 'bash',
          caption: 'Linux kernel neighbor table showing REACHABLE, aged STALE (re-verified via unicast ARP probe when next used), and unanswered INCOMPLETE entries.',
        },
      ],
    },
    {
      heading: 'Gratuitous ARP (GARP) in high-availability failovers',
      blocks: [
        {
          type: 'paragraph',
          text: 'What happens if two load balancers share a floating Virtual IP (VIP 10.0.1.100) and the primary node crashes? Peer hosts still have 10.0.1.100 → Primary-MAC cached for minutes! To heal traffic sub-second, the standby node claims 10.0.1.100 and immediately broadcasts a Gratuitous ARP — an unprompted ARP announcement where both Sender IP and Target IP equal 10.0.1.100 and Sender MAC is the standby’s MAC. Every host on the subnet updates its ARP cache on the spot, and switches update their CAM tables.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'DevOps Engineer perspective: Tools like Keepalived (VRRP) and MetalLB in Layer 2 mode for bare-metal Kubernetes rely directly on Gratuitous ARP (and IPv6 Unsolicited Neighbor Advertisements) to move service VIPs between cluster nodes during node maintenance or failure.',
        },
      ],
    },
    {
      heading: 'IPv6 Neighbor Discovery Protocol (NDP): Replacing broadcast with multicast',
      blocks: [
        {
          type: 'paragraph',
          text: 'IPv6 completely abolished ARP and Layer 2 broadcast (FF:FF:FF:FF:FF:FF is never used by IPv6). Instead, IPv6 performs address resolution inside ICMPv6 using the Neighbor Discovery Protocol (NDP, RFC 4861), achieving dramatic scalability improvements on dense networks:',
        },
        {
          type: 'comparisonTable',
          headers: ['Mechanism', 'IPv4 ARP (RFC 826)', 'IPv6 Neighbor Discovery — NDP (RFC 4861)'],
          rows: [
            ['Encapsulation', 'Dedicated L2 protocol (EtherType 0x0806)', 'Standard IPv6 + ICMPv6 messages (EtherType 0x86DD, Next Header 58)'],
            ['Resolution Request', 'ARP Request sent to L2 broadcast FF:FF:FF:FF:FF:FF', 'ICMPv6 Neighbor Solicitation (Type 135) sent to solicited-node multicast ff02::1:ffXX:XXXX (L2 MAC 33:33:FF:XX:XX:XX)'],
            ['Bystander Impact', 'Wakes every IPv4 host CPU/ARP handler in the VLAN', 'Filtered in NIC hardware! Only hosts sharing the low 24 IPv6 bits process the solicitation'],
            ['Resolution Reply', 'Unicast ARP Reply (Opcode 2)', 'Unicast ICMPv6 Neighbor Advertisement (Type 136)'],
            ['Extra Capabilities', 'Address resolution & duplicate IP check only', 'Also handles Router Solicitation/Advertisement (SLAAC), Redirect, and Neighbor Unreachability Detection'],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer perspective: Because NDP rides inside ICMPv6 (types 133–136), overzealous firewall rules that blindly “drop all ICMPv6” break IPv6 local-link communication completely — equivalent to blocking ARP in IPv4!',
        },
      ],
    },
    {
      heading: 'Common misconceptions & security failure modes',
      blocks: [
        {
          type: 'list',
          items: [
            'Misconception — “Hosts ARP for the destination IP of a remote server like 8.8.8.8”: Never! ARP is strictly link-local and cannot cross a router. For any remote IP outside the sender’s subnet mask, the host ARPs for its Default Gateway’s local IP (e.g., 10.0.1.1) and puts the router’s MAC in dstMAC.',
            'Security failure mode — ARP Spoofing / Poisoning: Classic ARP has zero cryptographic authentication. On an unprotected shared LAN (such as café Wi-Fi without client isolation), an attacker can send forged ARP Replies claiming “10.0.1.1 is at Attacker-MAC,” intercepting traffic as a man-in-the-middle. Enterprise switches mitigate this with Dynamic ARP Inspection (DAI) backed by DHCP snooping.',
            'Operational symptom — INCOMPLETE neighbor entry: Seeing 10.0.1.99 INCOMPLETE in ip neigh proves your host determined 10.0.1.99 is on the local subnet and broadcast ARP Requests, but zero ARP Replies came back (target host powered off, wrong VLAN, or wrong subnet mask configured on the sender).',
          ],
        },
      ],
    },
  ],
  visualization: arpResolutionScene,
  knowledgeCheck: [
    {
      id: 'net-kc-ethernet-switches-and-arp-5',
      type: 'single-choice',
      prompt:
        'Why are ARP Requests transmitted as Layer 2 broadcasts (FF:FF:FF:FF:FF:FF) while ARP Replies are transmitted as Layer 2 unicasts?',
      difficulty: 'beginner',
      learningObjective:
        'Trace ARP Request (broadcast), ARP Reply (unicast), ARP cache aging states, and Gratuitous ARP failover mechanics',
      options: [
        {
          id: 'a',
          label: 'The target MAC is initially unknown, while the request includes the sender’s MAC for a direct reply',
          correct: true,
          explanation:
            'Correct — broadcasting is necessary only to locate the unknown target MAC; the ARP Request carries the requester’s MAC and IP so the target can reply directly via unicast without disturbing other hosts.',
        },
        {
          id: 'b',
          label: 'Ethernet switches drop broadcast ARP Replies in CAM hardware so only the original sender port receives them',
          correct: false,
          explanation:
            'Switches forward any broadcast frame (in fact, Gratuitous ARP uses broadcast); normal ARP Replies are unicast to avoid wasting bandwidth and waking every host.',
        },
        {
          id: 'c',
          label: 'Local subnet routers intercept broadcast ARP Requests and translate them directly into unicast ARP Replies',
          correct: false,
          explanation:
            'In normal operation on a single subnet, the target host itself sends the unicast ARP Reply — no router is involved.',
        },
      ],
    },
    {
      id: 'net-kc-ethernet-switches-and-arp-6',
      type: 'multi-select',
      prompt:
        'Which statements accurately describe how IPv6 Neighbor Discovery Protocol (NDP) improves upon IPv4 ARP? Select all that apply.',
      difficulty: 'intermediate',
      learningObjective:
        'Contrast IPv4 ARP with IPv6 Neighbor Discovery Protocol (NDP) Neighbor Solicitation / Neighbor Advertisement over solicited-node multicast',
      options: [
        {
          id: 'a',
          label: 'NDP eliminates Layer 2 broadcast by sending Neighbor Solicitations to a solicited-node multicast address',
          correct: true,
          explanation:
            'Correct — NDP sends Neighbor Solicitations to ff02::1:ffXX:XXXX (MAC 33:33:FF:XX:XX:XX), which NIC hardware filters in silicon so almost all unrelated hosts on the link ignore the solicitation.',
        },
        {
          id: 'b',
          label: 'NDP uses ICMPv6 messages (Types 135 and 136) inside IPv6 packets instead of a separate EtherType',
          correct: true,
          explanation:
            'Correct — NDP runs over IPv6 (EtherType 0x86DD, ICMPv6) rather than ARP’s dedicated EtherType 0x0806.',
        },
        {
          id: 'c',
          label: 'NDP Neighbor Solicitations traverse Layer 3 routers globally to resolve remote servers’ MAC addresses',
          correct: false,
          explanation:
            'Like ARP, NDP Neighbor Solicitation is strictly link-local (Hop Limit = 255 enforced to reject off-link spoofing) and never resolves remote-subnet MAC addresses.',
        },
        {
          id: 'd',
          label: 'Blocking all ICMPv6 in a host firewall leaves IPv6 neighbor discovery working because NDP runs at Layer 2',
          correct: false,
          explanation:
            'Blocking ICMPv6 Types 135/136 breaks IPv6 address resolution and neighbor reachability on the local link.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-ethernet-switches-and-arp': ethernetFramesAndDomains,
    'net-layer2-switching-and-mac-tables': layer2SwitchingAndMacTables,
    'net-arp-and-ipv6-neighbor-discovery': arpAndIpv6NeighborDiscovery,
  },
  labs: {},
  simulations: {},
};
