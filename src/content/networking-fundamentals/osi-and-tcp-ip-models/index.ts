import type { Category } from '../../types';
import {
  whyLayeredNetworkModelsExist,
  osiSevenLayersDeepDive,
  encapsulationAndDecapsulation,
  httpHttpsRequestPacketJourney,
  osiTroubleshootingMentalModel,
} from './meta';

export const osiAndTcpIpModels: Category = {
  id: 'osi-and-tcp-ip-models',
  title: 'OSI Model and TCP/IP Model',
  description:
    'Why layered network architectures exist, a complete layer-by-layer deep dive into OSI Layers 1–7 and the 4-layer TCP/IP stack, packet encapsulation and decapsulation, an end-to-end HTTPS packet journey, and a layer-driven troubleshooting mental model.',
  concepts: [
    whyLayeredNetworkModelsExist,
    osiSevenLayersDeepDive,
    encapsulationAndDecapsulation,
    httpHttpsRequestPacketJourney,
    osiTroubleshootingMentalModel,
  ],
};
