# Networking Fundamentals — From Zero to Cloud: Curriculum Coverage

This document records the delivered architecture, category structure, concepts, interactive simulations, local hands-on labs, Practice Engine exercises, Capstone Challenge Lab, cross-domain links, and curated Learning Path for the **Networking Fundamentals — From Zero to Cloud** domain (`src/content/networking-fundamentals/`).

---

## Coverage Summary

- **Domain ID:** `networking-fundamentals`
- **Title:** Networking Fundamentals — From Zero to Cloud
- **Categories:** 10 progressive categories
- **Concepts:** 24 Active concepts (`status: 'available'`, 0 `coming-soon`, 0 `in-development`)
- **Lessons:** 51 structured lessons (38 concept, 3 practical, 3 comparison, 7 troubleshooting) with declarative SVG topology/sequence scenes and knowledge checks
- **Deterministic Browser Simulations:** 9 (`SimulationDefinition<TState>` + React views via `bindSimulation`)
- **Cross-Platform Local Hands-On Labs:** 5 (Bash + Windows PowerShell commands, expected outputs, troubleshooting, and `self-completed` checklists)
- **Capstone Architecture / Incident Challenge Lab:** 1 (`net-lab-capstone-failed-api-request`)
- **Practice Engine Exercises:** 10 (`src/content/networking-fundamentals/practice/networking-exercises.ts`, covering all 9 Practice Engine modalities)
- **Learning Path:** `networking-foundations-for-software-engineers` (*Networking Foundations for Software Engineers* — 10 modules, 24 executable steps, 0 planned activities)

---

## 1. Progressive 10-Module Curriculum

| # | Category (`id`) | Concepts | Labs & Simulations | Practice Exercises |
|---|---|---|---|---|
| 1 | **Understanding Computer Networks** (`understanding-computer-networks`) | `network-foundations-and-models` · `network-topologies-and-performance` | Sim A: `net-sim-topology-explorer` | — |
| 2 | **Network Addressing Fundamentals** (`network-addressing`) | `mac-ipv4-and-ipv6-addressing` · `subnets-cidr-and-gateways` | Lab 1: `net-lab-local-ip-config` · Sim B: `net-sim-cidr-subnet-calculator` | `net-practice-fill-blank-cidr-subnet` |
| 3 | **How Devices Communicate** (`how-devices-communicate`) | `ethernet-switches-and-arp` · `routers-forwarding-and-hop-by-hop-delivery` | Sim C: `net-sim-arp-packet-forwarding` | — |
| 4 | **OSI Model and TCP/IP Model** (`osi-and-tcp-ip-models`) | `why-layered-network-models-exist` · `osi-seven-layers-deep-dive` · `encapsulation-and-decapsulation` · `http-https-request-packet-journey` · `osi-troubleshooting-mental-model` | Sim D: `net-sim-encapsulation-inspector` · Sim E: `net-sim-http-request-lifecycle` | `net-practice-matching-osi-layers` · `net-practice-ordering-packet-journey` |
| 5 | **Transport Layer: TCP and UDP** (`transport-layer-tcp-udp`) | `ports-sockets-and-udp` · `tcp-connections-and-reliability` | Lab 2: `net-lab-ports-and-tcp` · Sim F: `net-sim-tcp-handshake` | `net-practice-choice-tcp-vs-udp` |
| 6 | **Application Networking** (`application-networking`) | `dns-and-dhcp-fundamentals` · `http-https-tls-and-websockets` · `proxies-load-balancers-and-cdns` | Sim G: `net-sim-dns-resolution` · Lab 3: `net-lab-dns-and-curl-tls` | `net-practice-cli-dns-lookup` · `net-practice-cli-curl-tls-headers` |
| 7 | **Network Security Fundamentals** (`network-security-fundamentals`) | `firewalls-stateful-filtering-and-nacls` · `nat-pat-and-network-segmentation` | Sim H: `net-sim-firewall-rule-evaluator` | `net-practice-json-firewall-rules` |
| 8 | **Network Troubleshooting for Engineers** (`network-troubleshooting`) | `network-diagnostic-toolkit` · `diagnosing-real-world-network-failures` | Lab 4: `net-lab-traceroute-and-diagnostics` · Lab 5: `net-lab-safe-packet-capture` · Capstone: `net-lab-capstone-failed-api-request` | `net-practice-debugging-broken-route` |
| 9 | **Cloud Networking Fundamentals** (`cloud-networking-fundamentals`) | `cloud-vnets-vpcs-subnets-and-routing` · `cloud-connectivity-security-and-reference-architectures` | Sim I: `net-sim-cloud-network-topology` | `net-practice-scenario-cloud-egress` |
| 10 | **Networking for Containers and Kubernetes** (`container-and-kubernetes-networking`) | `docker-and-container-networking` · `kubernetes-networking-bridge` | — | `net-practice-yaml-k8s-service-selector` |

---

## 2. Concept & Lesson Inventory (All 24 Concepts)

1. **`network-foundations-and-models`** (*Network Foundations and Models*)
   - `net-network-foundations-and-models` — What Computer Networks Are and How Devices Connect
   - `net-client-server-lan-wan-internet` — Communication Patterns, LANs, WANs, and the Internet
2. **`network-topologies-and-performance`** (*Network Topologies and Performance*)
   - `net-network-topologies-and-performance` — Physical and Logical Topologies, Leaf-Spine, and Blast Radius
   - `net-bandwidth-throughput-latency-jitter` — Bandwidth, Throughput, Latency, Packet Loss, and Jitter
3. **`mac-ipv4-and-ipv6-addressing`** (*MAC, IPv4, and IPv6 Addressing*)
   - `net-mac-ipv4-and-ipv6-addressing` — Network Interfaces, MAC Addresses, and IPv4 Fundamentals
   - `net-ipv4-private-ranges-and-special-ips` — Public vs. Private IPv4 Ranges and Special Addresses
   - `net-ipv6-fundamentals` — IPv6 Addressing, Scopes, and Multicasting Without Broadcast
4. **`subnets-cidr-and-gateways`** (*Subnets, CIDR, and Default Gateways*)
   - `net-subnets-cidr-and-gateways` — Subnet Masks, CIDR Notation, and Binary Boundaries
   - `net-subnetting-gateways-and-edge-prefixes` — Default Gateways, Edge Prefixes (`/31`, `/32`), and Cloud Reservations
5. **`ethernet-switches-and-arp`** (*Ethernet, Switches, and ARP*)
   - `net-ethernet-switches-and-arp` — Ethernet Frames, Collision Domains, and Broadcast Domains
   - `net-layer2-switching-and-mac-tables` — Layer 2 Switching and MAC Address Table Learning
   - `net-arp-and-ipv6-neighbor-discovery` — ARP and IPv6 Neighbor Discovery Protocol (NDP)
6. **`routers-forwarding-and-hop-by-hop-delivery`** (*Routers, Forwarding, and Hop-by-Hop Delivery*)
   - `net-routers-forwarding-and-hop-by-hop-delivery` — Routers, Longest-Prefix Match, and TTL Loop Protection
   - `net-same-subnet-vs-cross-subnet-walkthrough` — Same-Subnet vs. Cross-Subnet Hop-by-Hop Walkthrough
7. **`why-layered-network-models-exist`** (*Why Layered Network Models Exist & OSI vs. TCP/IP*)
   - `net-why-layered-network-models-exist` — Why Layered Network Models Exist
   - `net-tcp-ip-four-layer-model-and-osi-comparison` — The TCP/IP Four-Layer Model vs. OSI
8. **`osi-seven-layers-deep-dive`** (*The Seven OSI Layers: Deep Dive*)
   - `net-osi-seven-layers-deep-dive` — Lower Layers (L1–L3): Physical, Data Link, and Network
   - `net-osi-upper-layers-transport-to-application` — Upper Layers (L4–L7): Transport, Session, Presentation, and Application
9. **`encapsulation-and-decapsulation`** (*Encapsulation, Decapsulation, and Addressing Layers*)
   - `net-encapsulation-and-decapsulation` — Encapsulation Down the Stack and Decapsulation Up the Stack
   - `net-why-mac-ip-and-port-all-exist` — Why MAC Address, IP Address, and Port Number All Exist
10. **`http-https-request-packet-journey`** (*End-to-End HTTP/HTTPS Request Packet Journey*)
    - `net-http-https-request-packet-journey` — Chronological Packet Journey of an HTTPS Request
    - `net-conceptual-journey-vs-wire-captures` — Conceptual Walkthrough vs. Real Packet Captures (`pcap`)
11. **`osi-troubleshooting-mental-model`** (*OSI Layer Troubleshooting Mental Model*)
    - `net-osi-troubleshooting-mental-model` — Mapping Network Failures Across Layers L1–L7
    - `net-multi-layer-failure-interactions` — Cross-Layer Interactions and Structured Triage
12. **`ports-sockets-and-udp`** (*Ports, Sockets, and UDP Fundamentals*)
    - `net-ports-sockets-and-udp` — Ports, 5-Tuple Sockets, and Process Demultiplexing
    - `net-udp-datagrams-and-use-cases` — UDP Datagrams, Statelessness, and Real-World Use Cases
13. **`tcp-connections-and-reliability`** (*TCP Connections, Reliability, and Transport Failure Modes*)
    - `net-tcp-connections-and-reliability` — TCP 3-Way Handshake, Sequence Numbers, and Connection Teardown
    - `net-tcp-reliability-flow-and-congestion-control` — Retransmission, Receive-Window Flow Control, and Congestion Control
    - `net-tcp-failure-modes-and-app-boundaries` — TCP vs. UDP, Resets vs. Timeouts, and Why TCP ACK Is Not an App Commit
14. **`dns-and-dhcp-fundamentals`** (*DNS and DHCP Fundamentals*)
    - `net-dns-and-dhcp-fundamentals` — DNS Architecture, Record Types, Caching, and UDP/53 vs. TCP/53
    - `net-dhcp-dora-lifecycle` — DHCP Automatic Host Configuration and the DORA Lifecycle
15. **`http-https-tls-and-websockets`** (*HTTP, HTTPS, TLS 1.3, and WebSockets*)
    - `net-http-https-tls-and-websockets` — HTTP Semantics, Protocol Evolution, and WebSocket Upgrades
    - `net-tls-handshake-and-certificate-validation` — HTTPS, TLS 1.3 Handshake, SNI, and X.509 Certificate Validation
16. **`proxies-load-balancers-and-cdns`** (*Proxies, Load Balancers, CDNs, and End-to-End Web Architecture*)
    - `net-proxies-load-balancers-and-cdns` — Forward vs. Reverse Proxies and L4 vs. L7 Load Balancing
    - `net-cdns-and-what-happens-when-you-type-a-url` — Edge CDNs and Synthesis: What Happens When You Enter a Domain Into a Browser
17. **`firewalls-stateful-filtering-and-nacls`** (*Firewalls, Stateful Filtering, and Network ACLs*)
    - `net-firewalls-stateful-filtering-and-nacls` — Firewalls, 5-Tuple Matching, and Stateful Connection Tracking
    - `net-cloud-security-groups-nacls-and-least-privilege` — Stateless NACLs, Rule Priority, and Least-Privilege Cloud Filtering
18. **`nat-pat-and-network-segmentation`** (*NAT, PAT, VPNs, Segmentation, and Zero Trust*)
    - `net-nat-pat-and-network-segmentation` — NAT, PAT (Port Address Translation), and Why NAT Is Not a Firewall
    - `net-vpn-dmz-and-zero-trust-architecture` — VPN Tunnels, Network Segmentation, DMZs, and Zero Trust Architecture
19. **`network-diagnostic-toolkit`** (*The Network Diagnostic Toolkit*)
    - `net-network-diagnostic-toolkit` — Host Config, DNS, and Path Diagnostics: `ip`/`ipconfig`, `dig`/`nslookup`, `ping`, and `traceroute`
    - `net-socket-http-and-packet-capture-tools` — Sockets, HTTP/TLS Probing, and Packet Capture: `ss`/`netstat`, `curl`, `tcpdump`, and Wireshark
20. **`diagnosing-real-world-network-failures`** (*Diagnosing Real-World Network Failures*)
    - `net-diagnosing-real-world-network-failures` — Diagnosing DNS, Routing, Firewall, and Transport Failures
    - `net-failure-playbooks-tls-http-localhost-containers` — Failure Playbooks: TLS Errors, 502/504 Gateways, Loopback Binds, and Containers
21. **`cloud-vnets-vpcs-subnets-and-routing`** (*VNets, VPCs, Subnets, and Cloud Routing*)
    - `net-cloud-vnets-vpcs-subnets-and-routing` — Azure VNets vs. AWS VPCs: Address Spaces, Subnets, and AZ Scope
    - `net-cloud-route-tables-igw-and-nat-gateway` — Route Tables, Internet Gateways, NAT Gateways, and Public vs. Private Subnets
22. **`cloud-connectivity-security-and-reference-architectures`** (*Cloud Connectivity, Security Controls, and Reference Architectures*)
    - `net-cloud-connectivity-security-and-reference-architectures` — NSGs vs. Security Groups, Private Endpoints, Peering, VPN, and Cloud Load Balancers
    - `net-five-cloud-network-architectures` — Five Reference Cloud Network Architectures in Production
23. **`docker-and-container-networking`** (*Docker and Container Networking*)
    - `net-docker-and-container-networking` — Docker Bridge Networking, `veth` Pairs, and Port Mapping
    - `net-container-dns-and-network-modes` — Container-to-Container DNS and Network Modes
24. **`kubernetes-networking-bridge`** (*Kubernetes Networking: Pods, Services, CoreDNS, Ingress, and NetworkPolicy*)
    - `net-kubernetes-networking-bridge` — Kubernetes Pod Networking and Service Virtual IPs
    - `net-k8s-coredns-ingress-and-networkpolicy` — CoreDNS, Ingress, Network Policies, and Service-to-Service Traffic

---

## 3. Deterministic Simulations (A–I)

All 9 simulations are pure TypeScript state machines (`computeHistory`-verified, non-mutating, zero randomness/timers) lazily shipped only inside their owning concept chunk per ADR-007:

- **Simulation A (`net-sim-topology-explorer`)** — *Network Topology & Performance Explorer* (`network-topologies-and-performance`): Models star, full-mesh, ring, and leaf-spine topologies under link/switch failures, computing link counts, surviving paths, serialization + propagation + queuing delay, and effective TCP goodput under packet loss.
- **Simulation B (`net-sim-cidr-subnet-calculator`)** — *CIDR, Subnet Mask & Gateway Calculator* (`subnets-cidr-and-gateways`): Computes binary bitmasks, network/broadcast addresses, `/31` and `/32` edge semantics, AWS/Azure 5-IP reservations, and bitwise-AND local vs. default-gateway forwarding checks.
- **Simulation C (`net-sim-arp-packet-forwarding`)** — *ARP, Switch & Router Packet Forwarding Simulator* (`routers-forwarding-and-hop-by-hop-delivery`): Steps hop-by-hop across ARP broadcast/reply, L2 switch MAC learning, router longest-prefix match, TTL decrement, and L2 MAC header rewrites while preserving end-to-end `srcIP`/`dstIP`.
- **Simulation D (`net-sim-encapsulation-inspector`)** — *OSI & TCP/IP Encapsulation Inspector* (`encapsulation-and-decapsulation`): Wraps and unwraps application data through L4 segment/datagram, L3 IP packet, L2 Ethernet frame + FCS trailer, and L1 bits across sender, router hop, and receiver, including MTU overflow checks.
- **Simulation E (`net-sim-http-request-lifecycle`)** — *End-to-End HTTP/HTTPS Request Packet Walkthrough* (`http-https-request-packet-journey`): Walks chronologically through cold/warm DNS lookup, gateway ARP, TCP 3-way handshake, TLS 1.3 key negotiation, encrypted HTTP request/response, and failure injection.
- **Simulation F (`net-sim-tcp-handshake`)** — *TCP Handshake, Retransmission & Teardown Simulator* (`tcp-connections-and-reliability`): Models `SYN` / `SYN-ACK` / `ACK`, byte sequence/acknowledgment progression, segment loss & retransmission, `FIN` + `TIME_WAIT` teardown, `RST` connection refusal, and silent firewall drop timeouts.
- **Simulation G (`net-sim-dns-resolution`)** — *DNS Recursive Resolution & TTL Cache Simulator* (`dns-and-dhcp-fundamentals`): Simulates stub, recursive, Root (`.`), TLD, and authoritative queries, TTL countdown caching, `CNAME` chaining, `NXDOMAIN` negative caching, and `TC=1` UDP/53 → TCP/53 fallback.
- **Simulation H (`net-sim-firewall-rule-evaluator`)** — *Stateful Firewall & Stateless NACL Rule Evaluator* (`firewalls-stateful-filtering-and-nacls`): Evaluates outbound and return 5-tuple packets across stateful conntrack Security Groups and stateless subnet NACLs, highlighting ephemeral return-port drops and shadowed rules.
- **Simulation I (`net-sim-cloud-network-topology`)** — *Cloud VNet vs. VPC Topology & Reachability Explorer* (`cloud-connectivity-security-and-reference-architectures`): Evaluates end-to-end reachability across public/private/isolated subnets, IGW vs. NAT Gateway routes, Security Groups/NSGs, stateless NACLs, and PrivateLink/Private Endpoints.

---

## 4. Cross-Platform Local Hands-On Labs & Capstone Challenge

All 5 local hands-on labs provide Bash (Linux/macOS) and PowerShell (Windows) commands, expected outputs, structured troubleshooting, and honest `self-completed` validation checklists:

1. **Lab 1 (`net-lab-local-ip-config`)** — *Inspect Local Interfaces, IP Addresses, Gateway, and MACs* (`mac-ipv4-and-ipv6-addressing`)
2. **Lab 2 (`net-lab-ports-and-tcp`)** — *Inspect Listening Ports, Sockets, and Test TCP Connectivity* (`ports-sockets-and-udp`)
3. **Lab 3 (`net-lab-dns-and-curl-tls`)** — *Perform DNS Lookups and Inspect HTTP/TLS with curl* (`http-https-tls-and-websockets`)
4. **Lab 4 (`net-lab-traceroute-and-diagnostics`)** — *Trace Network Routes and Run End-to-End Connectivity Checks* (`network-diagnostic-toolkit`)
5. **Lab 5 (`net-lab-safe-packet-capture`)** — *Safe Loopback Packet Capture with tcpdump and Wireshark* (`network-diagnostic-toolkit`)
6. **Capstone Challenge (`net-lab-capstone-failed-api-request`)** — *Diagnose a Failed Production API Request* (`diagnosing-real-world-network-failures`): Multi-decision incident triage combining DNS, routing, firewall/NACL, TLS, and socket diagnostics without weakening security controls.

---

## 5. Practice Engine Exercises (All 9 Modalities)

Registered lazily in `src/content/practice-loaders.ts` from `src/content/networking-fundamentals/practice/networking-exercises.ts`:

1. `net-practice-matching-osi-layers` (`matching`) — Map Real Network Mechanisms to OSI Layers
2. `net-practice-fill-blank-cidr-subnet` (`fill-blank`) — Calculate IPv4 CIDR Subnet Boundaries (`/26`)
3. `net-practice-ordering-packet-journey` (`ordering`) — Order a Cold-Cache HTTPS Request Across the Wire
4. `net-practice-choice-tcp-vs-udp` (`choice`) — Evaluate TCP Reliability Boundaries and UDP Trade-Offs
5. `net-practice-cli-dns-lookup` (`cli-command`) — Query an IPv4 A Record Tersely with `dig`
6. `net-practice-cli-curl-tls-headers` (`cli-command`) — Inspect HTTPS Response Headers and TLS Handshake with `curl`
7. `net-practice-json-firewall-rules` (`json-config`) — Harden an Overly Permissive Cloud Security Group Policy
8. `net-practice-debugging-broken-route` (`debugging`) — Debug Outbound Timeouts in a Private Cloud Subnet
9. `net-practice-yaml-k8s-service-selector` (`yaml-config`) — Fix a Broken Kubernetes Service Selector and TargetPort
10. `net-practice-scenario-cloud-egress` (`scenario-decision`) — Design Outbound Internet Egress for Private-Subnet Workloads

---

## 6. Cross-Domain Bridges & Learning Path

- **Cloud Fundamentals Cross-Links:** Categories 7 and 9 link directly via `relatedConcepts` to `virtual-networks`, `subnets-and-routing`, `connecting-networks`, `network-security`, and `load-balancing-fundamentals` in `cloud-fundamentals`.
- **Kubernetes Fundamentals Cross-Links:** Category 10 links directly via `relatedConcepts` to `containers` (`cloud-fundamentals`) and `pod-networking`, `service`, `clusterip`, `nodeport`, `loadbalancer-service`, `ingress-architecture`, `coredns`, and `kubernetes-networkpolicy` in `kubernetes-fundamentals`.
- **Curated Learning Path:** `networking-foundations-for-software-engineers` (*Networking Foundations for Software Engineers*) sequences all 24 concepts across 10 modules (`net-path-mod-01`..`net-path-mod-10`, `net-path-step-01`..`net-path-step-24`) with an acyclic sequential prerequisite chain, live labs/lessons on every step, paired `activityRefs` for all 10 practice exercises and Lab 5, and zero `plannedActivities`.
