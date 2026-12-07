import type { ConceptMeta } from '../../types';

export const networkDiagnosticToolkit: ConceptMeta = {
  id: 'network-diagnostic-toolkit',
  title: 'The Network Diagnostic Toolkit',
  description:
    'Master the 10 core engineering diagnostic tools across Linux, macOS, and Windows — `ipconfig`, `ifconfig`/`ip`, `nslookup`, `dig`, `ping`, `traceroute`/`tracert`, `ss`/`netstat`, `curl`, `tcpdump`, and Wireshark — including the exact protocol boundary each tool tests and what it fundamentally cannot prove.',
  status: 'available',
  learningObjectives: [
    'Map all 10 core network diagnostic tools (`ipconfig`, `ifconfig`/`ip`, `nslookup`, `dig`, `ping`, `traceroute`/`tracert`, `ss`/`netstat`, `curl`, `tcpdump`, and Wireshark) to the exact OSI / TCP-IP layer they test',
    'State explicitly what each diagnostic tool CANNOT prove — avoiding classic false conclusions such as assuming `ping` failure means TCP/443 is down, `* * *` in `traceroute` means packet loss, or `nslookup` tests `/etc/hosts`',
    'Inspect local interface configuration, routing tables, neighbor caches, listening sockets (`127.0.0.1` vs `0.0.0.0`), and live TCP/TLS/HTTP handshakes across Bash and Windows PowerShell',
    'Capture and interpret bounded packet traces safely on authorized interfaces using `tcpdump` capture filters and Wireshark display filters while respecting TLS encryption boundaries and legal/ethical rules',
  ],
  prerequisites: [
    'osi-troubleshooting-mental-model',
    'dns-and-dhcp-fundamentals',
    'tcp-connections-and-reliability',
  ],
  relatedConcepts: [
    'diagnosing-real-world-network-failures',
    'routers-forwarding-and-hop-by-hop-delivery',
  ],
  estimatedMinutes: 65,
  lessons: [
    {
      id: 'net-network-diagnostic-toolkit',
      title: 'Host Config, DNS, and Path Diagnostics: ip/ipconfig, dig/nslookup, ping, and traceroute',
      kind: 'troubleshooting',
    },
    {
      id: 'net-socket-http-and-packet-capture-tools',
      title: 'Sockets, HTTP/TLS Probing, and Packet Capture: ss/netstat, curl, tcpdump, and Wireshark',
      kind: 'troubleshooting',
    },
  ],
  labs: [
    {
      id: 'net-lab-traceroute-and-diagnostics',
      title: 'Lab 4: Trace Network Routes and Run End-to-End Connectivity Checks',
      type: 'hands-on',
    },
    {
      id: 'net-lab-safe-packet-capture',
      title: 'Lab 5: Safe Loopback Packet Capture with tcpdump and Wireshark',
      type: 'hands-on',
    },
  ],
};

export const diagnosingRealWorldNetworkFailures: ConceptMeta = {
  id: 'diagnosing-real-world-network-failures',
  title: 'Diagnosing Real-World Network Failures',
  description:
    'Apply structured, evidence-driven incident playbooks to the nine most common production networking failures — from split-horizon DNS errors, missing routes, `TCP SYN` timeouts, `RST` connection refusals, and stateless NACL return drops to TLS chain/SAN mismatches, `502` vs `504` gateway errors, `127.0.0.1` bind traps, and container/Kubernetes isolation.',
  status: 'available',
  learningObjectives: [
    'Distinguish DNS, IP routing, stateful Security Group, stateless NACL, transport (`RST` vs `SYN` timeout), TLS handshake, reverse-proxy (`502` vs `504`), and application failures using concrete wire-level symptoms',
    'Execute step-by-step diagnostic playbooks across Scenarios 1–5: wrong DNS resolution, unreachable host/network, `TCP SYN` retransmission timeouts, immediate `Connection refused` (`RST`), and firewall/SG/NACL blocks',
    'Execute step-by-step diagnostic playbooks across Scenarios 6–9: TLS certificate/SAN/intermediate-CA failures, `502 Bad Gateway` vs `504 Gateway Timeout`, `127.0.0.1` loopback bind traps, and Docker/Kubernetes container connectivity failures',
    'Synthesize multi-layer CLI evidence in a realistic production incident to rule out false leads and select a least-privilege, root-cause remediation without weakening TLS or firewall posture',
  ],
  prerequisites: [
    'network-diagnostic-toolkit',
    'firewalls-stateful-filtering-and-nacls',
    'http-https-tls-and-websockets',
  ],
  relatedConcepts: [
    'osi-troubleshooting-mental-model',
    'cloud-connectivity-security-and-reference-architectures',
  ],
  estimatedMinutes: 75,
  lessons: [
    {
      id: 'net-diagnosing-real-world-network-failures',
      title: 'Diagnosing DNS, Routing, Firewall, and Transport Failures',
      kind: 'troubleshooting',
    },
    {
      id: 'net-failure-playbooks-tls-http-localhost-containers',
      title: 'Failure Playbooks: TLS Errors, 502/504 Gateways, Loopback Binds, and Containers',
      kind: 'troubleshooting',
    },
  ],
  labs: [
    {
      id: 'net-lab-capstone-failed-api-request',
      title: 'Capstone: Diagnose a Failed Production API Request',
      type: 'challenge',
    },
  ],
};
