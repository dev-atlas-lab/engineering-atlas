import type { ConceptContentModule, LabBody, LessonBody, ValidationRule } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import {
  cidrSubnetCalculatorSimulation,
  hasCompletedValidForwardingCheck,
  hasValidCidrBoundaries,
  meetsRequiredHostCapacity,
} from './cidr-subnet-calculator-simulation';
import { renderCidrSubnetCalculatorState } from './cidr-subnet-calculator-view';

const subnetForwardingDecisionScene: SceneDefinition = {
  id: 'net-scene-subnet-vs-gateway-check',
  type: 'topology',
  title: 'How a host uses (IP & Mask) to choose direct LAN delivery vs. its default gateway',
  description:
    'Host A (192.168.1.10/24) masking destination IPs with 255.255.255.0: same-subnet destination 192.168.1.25 goes directly across the switch, remote destination 10.20.30.40 goes via default gateway 192.168.1.1, and a misconfigured gateway outside 192.168.1.0/24 is unreachable.',
  nodes: [
    {
      id: 'hostA',
      type: 'client',
      label: 'Host A · 192.168.1.10/24',
      position: { x: 40, y: 180 },
      data: {
        IPv4: '192.168.1.10',
        Mask: '255.255.255.0 (/24)',
        'Own Prefix': '192.168.1.0',
        'Default Gateway': '192.168.1.1',
      },
      status: 'active',
    },
    {
      id: 'lanSwitch',
      type: 'network',
      label: 'Subnet Switch',
      position: { x: 280, y: 180 },
      data: {
        Subnet: '192.168.1.0/24',
        Range: '192.168.1.1 – 192.168.1.254',
        Broadcast: '192.168.1.255',
      },
      status: 'active',
    },
    {
      id: 'hostB',
      type: 'server',
      label: 'Host B · 192.168.1.25/24',
      position: { x: 520, y: 70 },
      data: {
        IPv4: '192.168.1.25',
        'Dest & Mask': '192.168.1.0 (matches Host A!)',
        Delivery: 'Direct Layer 2 frame (no router hop)',
      },
      status: 'active',
    },
    {
      id: 'gateway',
      type: 'gateway',
      label: 'Default Gateway · 192.168.1.1',
      position: { x: 520, y: 270 },
      data: {
        'LAN IP': '192.168.1.1/24',
        'WAN Route': 'Forwards non-local subnets onward',
        Requirement: 'Must reside inside 192.168.1.0/24 to be reachable at L2',
      },
      status: 'active',
    },
    {
      id: 'remoteApi',
      type: 'server',
      label: 'Remote Service · 10.20.30.40',
      position: { x: 760, y: 270 },
      data: {
        IPv4: '10.20.30.40',
        'Dest & /24 Mask': '10.20.30.0 (≠ 192.168.1.0)',
        Delivery: 'Routed via 192.168.1.1',
      },
      status: 'active',
    },
  ],
  edges: [
    { id: 'a-sw', source: 'hostA', target: 'lanSwitch', edgeType: 'data', flow: 'allow', label: 'Frame leaves eth0' },
    { id: 'sw-b', source: 'lanSwitch', target: 'hostB', edgeType: 'request', flow: 'allow', label: 'Direct L2 to Host B' },
    { id: 'sw-gw', source: 'lanSwitch', target: 'gateway', edgeType: 'request', flow: 'allow', label: 'L2 MAC = Gateway' },
    { id: 'gw-rem', source: 'gateway', target: 'remoteApi', edgeType: 'network', flow: 'allow', label: 'L3 routed hop' },
  ],
  boundaries: [
    {
      id: 'subnet-boundary',
      label: 'Local Subnet · 192.168.1.0/24',
      kind: 'network',
      nodeIds: ['hostA', 'lanSwitch', 'hostB', 'gateway'],
    },
  ],
  states: [
    {
      id: 'same-subnet',
      label: '1. Same-subnet target (192.168.1.25)',
      description:
        'Host A computes (192.168.1.25 & 255.255.255.0) = 192.168.1.0, which matches its own network 192.168.1.0. Host A ARPs directly for 192.168.1.25 and never touches the default gateway.',
      edgeOverrides: {
        'a-sw': { animated: true, flow: 'allow' },
        'sw-b': { animated: true, flow: 'allow' },
      },
    },
    {
      id: 'remote-subnet',
      label: '2. Off-subnet target (10.20.30.40)',
      description:
        'Host A computes (10.20.30.40 & 255.255.255.0) = 10.20.30.0 ≠ 192.168.1.0. Because the destination is off-link, Host A keeps Destination IP = 10.20.30.40 but addresses the Ethernet frame to Default Gateway 192.168.1.1.',
      edgeOverrides: {
        'a-sw': { animated: true, flow: 'allow' },
        'sw-gw': { animated: true, flow: 'allow' },
        'gw-rem': { animated: true, flow: 'allow' },
      },
    },
    {
      id: 'misconfigured-gateway',
      label: '3. Misconfigured gateway (e.g. 192.168.2.1 on /24)',
      description:
        'If an admin configures Default Gateway = 192.168.2.1 on 192.168.1.10/24, Host A cannot even ARP for its own gateway because 192.168.2.1 is outside 192.168.1.0/24 — resulting in immediate Network is unreachable errors.',
      nodeOverrides: {
        gateway: {
          status: 'error',
          label: 'Unreachable Gateway · 192.168.2.1',
          data: {
            'Configured IP': '192.168.2.1 (outside 192.168.1.0/24!)',
            Failure: 'Host A has no on-link path to reach its own gateway',
          },
        },
      },
      edgeOverrides: {
        'sw-gw': { flow: 'blocked', label: 'Blocked: gateway not on-link' },
        'gw-rem': { flow: 'blocked', label: 'No route' },
      },
    },
  ],
};

const subnetMasksAndCidrLesson: LessonBody = {
  learningObjectives: [
    'Convert between CIDR prefix lengths (/N) and 32-bit dotted-decimal subnet masks by counting contiguous leading 1-bits',
    'Reason through concrete binary boundaries for 192.168.1.10 in 192.168.1.0/24, 10.0.0.0/16, 172.16.0.0/12, /26 splits, 127.0.0.1, and 0.0.0.0',
    'Determine network address, directed broadcast address, and usable host counts directly from host-bit states (all-0s vs all-1s)',
  ],
  analogy:
    'A CIDR prefix length is a sliding divider bar across 32 binary switches: everything to the left of the bar names the neighborhood (fixed for every neighbor on that wire), and every switch to the right of the bar numbers individual houses inside that neighborhood.',
  sections: [
    {
      heading: 'Why Subnet Masks and CIDR Notation Exist',
      blocks: [
        {
          type: 'paragraph',
          text: 'An IPv4 address like `192.168.1.10` is a single 32-bit number, yet by itself it is ambiguous: how many of those 32 bits identify the network, and how many identify the specific interface? Early internet standards ("classful" Class A `/8`, Class B `/16`, Class C `/24`) locked the divider at rigid 8-bit dot boundaries, starving the world of mid-sized blocks — an organization needing 400 hosts had to burn an entire `/16` of 65,536 addresses.',
        },
        {
          type: 'paragraph',
          text: 'Classless Inter-Domain Routing (CIDR, RFC 4632) replaced fixed classes with an explicit prefix length `/N` (`0` through `32`). Writing `/24` or `255.255.255.0` expresses the exact same 32-bit subnet mask: `N` contiguous `1` bits on the left (network prefix) followed by `32 − N` contiguous `0` bits on the right (host identifier).',
        },
      ],
    },
    {
      heading: 'Reasoning From Binary Boundaries (Not Blind Formulas)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Instead of memorizing lookup tables, follow three invariant bit operations that work for every standard IPv4 subnet:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'Network Address (all host bits = 0): Bitwise AND the IPv4 address with the subnet mask. Every host bit becomes 0, naming the subnet itself.',
            'Directed Broadcast Address (all host bits = 1): Keep the network bits fixed and flip every host bit to 1. Sending to this address targets all hosts on that subnet (in traditional Ethernet).',
            'Usable Host Pool (everything strictly between all-0s and all-1s): With H = 32 − N host bits, there are 2^H total combinations. Reserving all-0s (network) and all-1s (broadcast) leaves 2^H − 2 usable host addresses for standard prefixes /0 through /30.',
          ],
        },
        {
          type: 'code',
          language: 'text',
          code: 'Walkthrough 1: Host 192.168.1.10 inside 192.168.1.0/24 (N = 24 network bits, H = 8 host bits)\nIP     192.168.1.10   = 11000000.10101000.00000001 | 00001010\nMask   255.255.255.0  = 11111111.11111111.11111111 | 00000000\n───────────────────────────────────────────────────┼─────────\nNetwork (host=00000000) 11000000.10101000.00000001 | 00000000 → 192.168.1.0\nFirst usable (+1)       11000000.10101000.00000001 | 00000001 → 192.168.1.1\nLast usable (all 1s−1)  11000000.10101000.00000001 | 11111110 → 192.168.1.254\nBroadcast (host=all 1s) 11000000.10101000.00000001 | 11111111 → 192.168.1.255\nCapacity: 2^8 = 256 total addresses → 254 usable hosts',
          caption: 'When N = 24, the divider lands cleanly on the third dot, so only the fourth octet changes across the subnet.',
        },
      ],
    },
    {
      heading: 'Concrete Walkthroughs: /16, Mid-Octet /12 and /26, Plus 127.0.0.1 and 0.0.0.0',
      blocks: [
        {
          type: 'paragraph',
          text: 'Dotted-decimal notation tricks people into thinking boundaries must fall on dots. Watching the binary divider at `/16`, `/12`, and `/26` removes all mystery:',
        },
        {
          type: 'code',
          language: 'text',
          code: 'Walkthrough 2: 10.0.0.0/16 (N = 16, H = 16)\nMask:  255.255.0.0      = 11111111.11111111 | 00000000.00000000\nSpan:  10.0.0.0 – 10.0.255.255  (2^16 = 65,536 total; 65,534 usable in one flat subnet,\n       or cleanly sliced into 256 separate /24 subnets: 10.0.0.0/24 .. 10.0.255.0/24)\n\nWalkthrough 3: 172.16.0.0/12 (N = 12 cuts RIGHT THROUGH the 2nd octet! H = 20)\n172.16.0.0 = 10101100 . 0001 | 0000 . 00000000 . 00000000\nMask /12   = 11111111 . 1111 | 0000 . 00000000 . 00000000  → 255.240.0.0 (128+64+32+16 = 240)\nMin (0000) = 10101100 . 0001 | 0000 . 00000000 . 00000000  → 172.16.0.0\nMax (1111) = 10101100 . 0001 | 1111 . 11111111 . 11111111  → 172.31.255.255 (16 + 15 = 31!)\nCapacity:  2^20 = 1,048,576 total addresses. 172.32.0.0 has 0010 in bits 9–12 → OUTSIDE /12!\n\nWalkthrough 4: Splitting 192.168.1.0/24 into four /26 subnets (N = 26, H = 6 → 2^6 = 64 step size)\nMask /26   = 255.255.255.192 (11000000 in 4th octet)\nSubnet 0 (00......): 192.168.1.0/26   → usable .1 – .62,    broadcast .63\nSubnet 1 (01......): 192.168.1.64/26  → usable .65 – .126,  broadcast .127\nSubnet 2 (10......): 192.168.1.128/26 → usable .129 – .190, broadcast .191\nSubnet 3 (11......): 192.168.1.192/26 → usable .193 – .254, broadcast .255',
          caption: 'Every subnet’s block size inside the split octet equals the value of the lowest 1-bit in the mask (16 in 240 for /12; 64 in 192 for /26).',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'How 127.0.0.1 and 0.0.0.0 fit CIDR math: Loopback is allocated an entire /8 (`127.0.0.0/8`), which is why `127.0.0.1`, `127.0.0.53` (systemd-resolved local stub DNS!), and `127.255.255.254` all loop back inside your host. Meanwhile `0.0.0.0/0` has N = 0 fixed bits (mask `0.0.0.0`), so `(any_ip & 0.0.0.0) == 0.0.0.0` — mathematically matching all 4,294,967,296 IPv4 addresses as the fallback default route!',
        },
      ],
    },
  ],
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-fill-blank-cidr-subnet',
      title: 'Calculate CIDR Subnet Boundaries and Usable Hosts',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-subnets-cidr-and-gateways-1',
      type: 'single-choice',
      prompt: 'An interface is configured as `192.168.1.130/26`. What are its network address, directed broadcast address, and usable host count (standard IETF mode)?',
      difficulty: 'intermediate',
      learningObjective:
        'Determine network address, directed broadcast address, and usable host counts directly from host-bit states (all-0s vs all-1s)',
      options: [
        {
          id: 'opt-25-mistake',
          label: 'Network 192.168.1.128, broadcast 192.168.1.255, 126 usable hosts',
          correct: false,
          explanation: 'Those are the boundaries of the upper /25 subnet (7 host bits), ignoring the extra network bit in /26.',
        },
        {
          id: 'opt-128-to-191-62-hosts',
          label: 'Network 192.168.1.128, broadcast 192.168.1.191, 62 usable hosts',
          correct: true,
          explanation:
            'A /26 leaves 32 − 26 = 6 host bits (2^6 = 64 addresses per block: 0–63, 64–127, 128–191, 192–255). 130 falls inside 128–191, leaving 64 − 2 = 62 usable hosts (192.168.1.129 – 192.168.1.190).',
        },
        {
          id: 'opt-wrong-block',
          label: 'Network 192.168.1.130, broadcast 192.168.1.193, 62 usable hosts',
          correct: false,
          explanation: 'A /26 network address must be an exact multiple of 64 in the fourth octet (0, 64, 128, or 192); 130 has bit 1 set.',
        },
        {
          id: 'opt-off-by-two',
          label: 'Network 192.168.1.128, broadcast 192.168.1.192, 64 usable hosts',
          correct: false,
          explanation: '64 addresses starting at .128 end at 128 + 63 = .191 (.192 begins the next /26), and network + broadcast reduce usable hosts to 62.',
        },
      ],
    },
    {
      id: 'net-kc-subnets-cidr-and-gateways-2',
      type: 'single-choice',
      prompt: 'Why does the private block `172.16.0.0/12` end at `172.31.255.255` instead of `172.16.255.255` or `172.255.255.255`?',
      difficulty: 'intermediate',
      learningObjective:
        'Reason through concrete binary boundaries for 192.168.1.10 in 192.168.1.0/24, 10.0.0.0/16, 172.16.0.0/12, /26 splits, 127.0.0.1, and 0.0.0.0',
      options: [
        {
          id: 'opt-iana-arbitrary',
          label: 'IANA reserved 16 separate Class B networks that routers must list individually instead of one mask.',
          correct: false,
          explanation: '16 contiguous /16 blocks aligned on a multiple of 16 aggregate into one exact 32-bit mask: 255.240.0.0 (/12).',
        },
        {
          id: 'opt-12-hosts',
          label: 'Because /12 defines 12 fixed subnets inside 172.16.0.0, capping the block at 172.31.255.255.',
          correct: false,
          explanation: '/12 specifies 12 network prefix bits (leaving 20 host bits = 1,048,576 addresses), not 12 subnets.',
        },
        {
          id: 'opt-class-boundary',
          label: 'Because CIDR /12 stops at octet 31 so private space will not collide with Class C networks starting at 32.',
          correct: false,
          explanation: 'Class C networks begin at 192 in the first octet, not 32 in the second octet; 31 comes strictly from flipping the lower 4 bits (0..15) above 16.',
        },
        {
          id: 'opt-binary-nibble',
          label: '/12 fixes 12 leading bits (172 and upper nibble 0001), leaving 4 variable bits in octet 2 (16–31).',
          correct: true,
          explanation:
            '12 fixed bits = 8 bits in octet 1 + 4 bits in octet 2 (mask 255.240.0.0). Holding 0001 fixed in the upper nibble of octet 2 lets the lower 4 bits vary from 0000 (16) to 1111 (16 + 15 = 31).',
        },
      ],
    },
  ],
};

const gatewaysEdgePrefixesAndCloudLesson: LessonBody = {
  learningObjectives: [
    'Trace the exact bitwise AND calculation a host executes to decide between direct Layer 2 ARP delivery and sending to its default gateway',
    'Explain RFC 3021 /31 point-to-point router links and /32 single-host routes without misapplying the standard "minus 2" rule',
    'Calculate real usable subnet capacity in AWS VPC and Azure VNet after subtracting their 5 reserved IPv4 addresses',
  ],
  sections: [
    {
      heading: 'Default Gateways and the Bitwise Local-vs-Remote Check',
      blocks: [
        {
          type: 'paragraph',
          text: 'How does your laptop at `192.168.1.10/24` know instantly that `192.168.1.25` sits on the same Wi-Fi/Ethernet LAN while `8.8.8.8` requires a router? Before transmitting any packet, the OS kernel compares the masked prefixes using bitwise `AND`:',
        },
        {
          type: 'code',
          language: 'text',
          code: 'my_network   = source_ip      & my_subnet_mask\ndest_network = destination_ip & my_subnet_mask\n\nif (my_network == dest_network):\n    # ON-LINK: ARP directly for destination_ip’s MAC address\nelse:\n    # OFF-SUBNET: Look up route (usually 0.0.0.0/0 → default_gateway_ip)\n    # Keep destination_ip in IPv4 header, ARP for default_gateway_ip’s MAC!',
          caption: 'Notice that the host uses ITS OWN subnet mask for both sides of the comparison — it has no way of knowing how the remote host configured its mask!',
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Classic asymmetric-mask outage: Suppose Host A is configured as `192.168.1.10/16` (by mistake!) while Host B is `192.168.2.20/24` behind a router at `.1`. When Host B pings Host A, B sees `192.168.1.10` is outside `/24` and routes via the gateway — the ping arrives at A! When Host A tries to reply to `192.168.2.20`, A masks with `/16`, falsely concludes B is on the same local wire, broadcasts ARP for `192.168.2.20` on Subnet 1, gets no reply, and drops the return packet!',
        },
      ],
    },
    {
      heading: 'Edge Prefixes Where "2^H − 2" Breaks Down: /30, /31, and /32',
      blocks: [
        {
          type: 'paragraph',
          text: 'Blindly applying `2^(32 − N) − 2` works for `/0` through `/30`, then produces nonsensical answers (`0` and `−1`!) on `/31` and `/32`. Production networks rely heavily on both:',
        },
        {
          type: 'comparisonTable',
          headers: ['Prefix', 'Subnet Mask', 'Total IPs', 'Standard Usable', 'Engineering Purpose'],
          rows: [
            [
              '/30',
              '255.255.255.252',
              '4',
              '2 (net + 1, net + 2)',
              'Traditional router-to-router link when legacy gear requires network and broadcast slots (burns 50% of IPs).',
            ],
            [
              '/31 (RFC 3021)',
              '255.255.255.254',
              '2',
              '2 (both addresses!)',
              'Modern point-to-point router links. With only two peers on a dedicated link, directed broadcast is pointless — RFC 3021 eliminates network/broadcast reservations, doubling link density.',
            ],
            [
              '/32',
              '255.255.255.255',
              '1',
              '1 (the exact IP)',
              'Host route / single-IP identifier. Used on router loopbacks, BGP router IDs, WireGuard peer allowed-IPs, and firewall rules (`203.0.113.5/32` = allow ONLY this one IP).',
            ],
          ],
        },
      ],
    },
    {
      heading: 'Cloud Virtual Networks Reserve 5 IPs Per Subnet (Not 2!)',
      blocks: [
        {
          type: 'paragraph',
          text: 'In both AWS VPC and Azure Virtual Networks, every subnet reserves **five** IPv4 addresses instead of the traditional two (`usable = 2^H − 5`). On `10.0.1.0/24`, the cloud fabric withholds:',
        },
        {
          type: 'list',
          items: [
            '`10.0.1.0` (`+0`): Network address.',
            '`10.0.1.1` (`+1`): Intrinsic VPC / VNet router (every instance’s default gateway).',
            '`10.0.1.2` (`+2`): Cloud DNS server mapping (Amazon-provided DNS or primary Azure DNS mapping).',
            '`10.0.1.3` (`+3`): Reserved by AWS for future use, and by Azure for secondary Azure DNS IP mapping.',
            '`10.0.1.255` (`last`): Network broadcast slot (reserved even though cloud SDN fabrics do not forward Layer 2 broadcast frames).',
          ],
        },
        {
          type: 'paragraph',
          text: 'When designing multi-tier **Variable Length Subnet Masking (VLSM)** layouts (for example, slicing `10.20.0.0/16` into `/24` app tiers and `/27` bastion tiers), allocate blocks from largest to smallest along natural binary boundaries so ranges never overlap. In **IPv6**, standard LAN and cloud subnets almost always use a fixed **`/64`** prefix (64 network bits, 64 interface-ID bits) because **SLAAC (`RFC 4862`)** stateless autoconfiguration requires 64 interface-ID bits.',
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Capacity planning rule of thumb: A `/28` subnet (16 total IPs, AWS VPC’s smallest allowed subnet) yields only **11 usable IPs** (`16 − 5`), and an Azure `/29` yields only **3 usable IPs** (`8 − 5`). In Kubernetes clusters using cloud-native CNI (AWS VPC CNI or Azure CNI) where every Pod consumes a real subnet IP, undersized `/27` or `/28` subnets exhaust IPs during rolling deployments when old and new Pods coexist!',
        },
      ],
    },
  ],
  visualization: subnetForwardingDecisionScene,
  knowledgeCheck: [
    {
      id: 'net-kc-subnets-cidr-and-gateways-3',
      type: 'scenario',
      prompt:
        'You provision an AWS VPC subnet with CIDR `10.10.4.0/28` to run an auto-scaling group that scales up to 13 EC2 instances during rolling deploys (1 NIC per instance). Will the scale-up succeed?',
      difficulty: 'intermediate',
      learningObjective:
        'Calculate real usable subnet capacity in AWS VPC and Azure VNet after subtracting their 5 reserved IPv4 addresses',
      options: [
        {
          id: 'opt-no-11',
          label: 'No — AWS VPC reserves 5 IPs per /28 subnet, leaving 11 assignable IPs so scaling fails at 12.',
          correct: true,
          explanation:
            'AWS VPC reserves 5 IPs per subnet (+0 network, +1 router, +2 DNS, +3 future use, and .15 broadcast), leaving only 11 usable IPs (10.10.4.4 – 10.10.4.14) out of 2^(32 − 28) = 16. Launching the 12th instance fails with InsufficientFreeAddressesInSubnet; you need at least a /27 (32 − 5 = 27 usable IPs).',
        },
        {
          id: 'opt-yes-14',
          label: 'Yes — a /28 subnet provides 16 addresses with 14 usable host IPs (16 − 2), leaving 1 spare IP.',
          correct: false,
          explanation: '16 − 2 = 14 applies to traditional on-premises LANs, not AWS VPC or Azure VNet subnets.',
        },
        {
          id: 'opt-rfc3021',
          label: 'Yes — enabling RFC 3021 on the VPC subnet reclaims the reserved network and broadcast addresses.',
          correct: false,
          explanation: 'RFC 3021 applies only to /31 point-to-point router links, and cloud providers enforce the 5-IP reservation across all VPC/VNet subnets.',
        },
        {
          id: 'opt-aws-min-24',
          label: 'No — AWS VPC enforces /24 as the smallest allowed subnet CIDR, rejecting /28 at creation time.',
          correct: false,
          explanation: 'AWS VPC allows subnets from /16 down to /28; creation of /28 succeeds, and IP exhaustion occurs when assigning the 12th ENI.',
        },
      ],
    },
    {
      id: 'net-kc-subnets-cidr-and-gateways-4',
      type: 'single-choice',
      prompt: 'In a security group or firewall rule, what does specifying source CIDR `203.0.113.45/32` mean, as opposed to `0.0.0.0/0`?',
      difficulty: 'beginner',
      learningObjective:
        'Explain RFC 3021 /31 point-to-point router links and /32 single-host routes without misapplying the standard "minus 2" rule',
      options: [
        {
          id: 'opt-32-hosts',
          label: '`/32` permits 32 consecutive hosts from `.45`, whereas `0.0.0.0/0` permits only local subnet hosts.',
          correct: false,
          explanation: '32 consecutive addresses is a /27 (2^5 = 32); /32 means 32 fixed network bits and 0 host bits (1 IP), whereas 0.0.0.0/0 matches all IPv4 addresses.',
        },
        {
          id: 'opt-unusable',
          label: '`/32` matches zero hosts because `2^0 − 2` is negative, whereas `0.0.0.0/0` matches only the gateway.',
          correct: false,
          explanation: 'The −2 network/broadcast subtraction applies only to multi-host broadcast subnets (/0–/30); a /32 specifies one exact host address, while 0.0.0.0/0 matches all IPv4 addresses.',
        },
        {
          id: 'opt-exact-vs-any',
          label: '`/32` matches only `203.0.113.45` (all 32 bits), whereas `0.0.0.0/0` matches every IPv4 address.',
          correct: true,
          explanation:
            'Prefix length N sets how many bits must match: N = 32 locks all 32 bits to equal 203.0.113.45 (1 exact IP), while N = 0 fixes zero bits and matches ANY IPv4 source on the internet (all 4.29B IPv4 addresses).',
        },
        {
          id: 'opt-port-32',
          label: '`/32` restricts `203.0.113.45` to TCP port 32, whereas `0.0.0.0/0` opens all Layer 4 ports globally.',
          correct: false,
          explanation: 'The slash suffix in CIDR is always a Layer 3 bit-prefix length (0–32 for IPv4), never a Layer 4 TCP/UDP port number.',
        },
      ],
    },
  ],
};

const cidrValidationRules: ValidationRule[] = [
  {
    id: 'rule-valid-cidr-boundaries',
    label: 'Derived valid IPv4 CIDR network, broadcast, and usable host boundaries (advance to Step 2+)',
    check: hasValidCidrBoundaries,
  },
  {
    id: 'rule-sufficient-usable-hosts',
    label: 'Selected prefix provides enough usable host IPs for Required Usable Hosts in the chosen allocation mode (Step 3+)',
    check: meetsRequiredHostCapacity,
  },
  {
    id: 'rule-forwarding-decision-verified',
    label: 'Completed bitwise local-vs-default-gateway forwarding check to a valid destination IPv4 (Step 4)',
    check: hasCompletedValidForwardingCheck,
  },
];

const cidrSubnetCalculatorLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '20–25 minutes',
  description:
    'Explore 32-bit binary subnet masks, mid-octet splits (/12, /26), RFC 3021 /31 and /32 edge cases, AWS/Azure -5 IP reservations, and the bitwise local-vs-default-gateway forwarding check across 4 deterministic steps.',
  learningObjectives: [
    'Inspect how the /N prefix divider splits any 32-bit IPv4 address into fixed network bits and variable host bits',
    'Compare usable host counts across Standard IETF (-2 / RFC 3021), AWS VPC (-5), and Azure VNet (-5) modes',
    'Verify whether a destination IPv4 address stays on-link (direct Layer 2 ARP) or routes via the default gateway',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'mac-ipv4-and-ipv6-addressing',
      label: 'MAC, IPv4, and IPv6 Addressing',
      description: 'Understand 32-bit IPv4 dotted-decimal octets, RFC 1918 private ranges, 127.0.0.1 loopback, and 0.0.0.0.',
    },
  ],
  content: {
    simulationId: 'net-sim-cidr-subnet-calculator',
    parameters: [],
    instructions: [
      {
        id: 'instr-1-walk-24',
        label: '1. Walk the default /24 calculation through all 4 steps',
        description:
          'Start with 192.168.1.10 and /24 in Standard IETF mode, stepping from Step 1 to Step 4 to see the binary AND mask, 254 usable hosts, capacity headroom, and on-link delivery to 192.168.1.200.',
      },
      {
        id: 'instr-2-mid-octet-and-edge',
        label: '2. Test mid-octet (/12, /26) and edge (/31, /32) prefixes',
        description:
          'Change IP to 172.25.10.5 with Prefix Length 12 to watch the boundary split the second octet (172.16.0.0 – 172.31.255.255). Then test /26, /30, /31 (RFC 3021), and /32.',
      },
      {
        id: 'instr-3-cloud-capacity',
        label: '3. Compare Standard vs. AWS VPC / Azure VNet (-5) capacity',
        description:
          'Set IP to 10.0.1.10, Prefix Length to 28, and Required Usable Hosts to 13. Observe how Standard mode passes (14 usable) while switching to AWS VPC mode fails capacity (only 11 usable after 5 reserved IPs) — then adjust Prefix Length to /27 so all validation rules pass!',
      },
      {
        id: 'instr-4-gateway-forwarding',
        label: '4. Test on-link vs. off-subnet and special destinations',
        description:
          'Change Destination IPv4 between a neighbor in the same CIDR, a remote IP like 8.8.8.8 (routes via Default Gateway), 127.0.0.1 (kernel loopback), and 0.0.0.0 (rejected as an invalid destination host IP).',
      },
    ],
    validationRules: cidrValidationRules,
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-subnets-cidr-and-gateways': subnetMasksAndCidrLesson,
    'net-subnetting-gateways-and-edge-prefixes': gatewaysEdgePrefixesAndCloudLesson,
  },
  labs: {
    'net-sim-cidr-subnet-calculator': cidrSubnetCalculatorLab,
  },
  simulations: {
    'net-sim-cidr-subnet-calculator': bindSimulation(
      cidrSubnetCalculatorSimulation,
      renderCidrSubnetCalculatorState,
    ),
  },
};
