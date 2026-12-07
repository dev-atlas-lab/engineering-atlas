import type { Category } from '../../types';
import { ethernetSwitchesAndArp, routersForwardingAndHopByHopDelivery } from './meta';

export const howDevicesCommunicate: Category = {
  id: 'how-devices-communicate',
  title: 'How Devices Communicate',
  description:
    'Local Ethernet delivery with Layer 2 switches and ARP, cross-subnet Layer 3 forwarding with routers and longest-prefix match, and how frame and packet headers evolve at every hop.',
  concepts: [ethernetSwitchesAndArp, routersForwardingAndHopByHopDelivery],
};
