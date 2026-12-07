import type { Category } from '../../types';
import { networkFoundationsAndModels, networkTopologiesAndPerformance } from './meta';

export const understandingComputerNetworks: Category = {
  id: 'understanding-computer-networks',
  title: 'Understanding Computer Networks',
  description:
    'How computers connect across NICs, links, switches, and routers, organize into LANs, WANs, and datacenter fabrics, and behave under real-world bandwidth, latency, jitter, and fault constraints.',
  concepts: [networkFoundationsAndModels, networkTopologiesAndPerformance],
};
