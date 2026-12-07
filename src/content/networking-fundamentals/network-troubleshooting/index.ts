import type { Category } from '../../types';
import {
  diagnosingRealWorldNetworkFailures,
  networkDiagnosticToolkit,
} from './meta';

export const networkTroubleshooting: Category = {
  id: 'network-troubleshooting',
  title: 'Network Troubleshooting for Engineers',
  description:
    'Equips software, DevOps, and cloud engineers with a disciplined diagnostic toolkit (`ip`/`ipconfig`, `dig`/`nslookup`, `ping`, `traceroute`, `ss`/`netstat`, `curl`, `tcpdump`, Wireshark) and battle-tested playbooks for isolating DNS, routing, firewall/NACL, TCP, TLS, reverse-proxy, localhost-bind, and container networking failures.',
  concepts: [networkDiagnosticToolkit, diagnosingRealWorldNetworkFailures],
};
