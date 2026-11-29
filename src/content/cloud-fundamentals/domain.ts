// Cloud Fundamentals domain metadata — eager, metadata-only. Never import
// concept content modules from here; those load per concept through
// ./domain-loaders.ts via src/content/loaders.ts (ADR-007).
import type { Domain } from '../types';
import { cloudComputingModels } from './categories/cloud-computing-models';
import { globalInfrastructure } from './global-infrastructure';
import { compute } from './compute';
import { storage } from './storage';
import { networking } from './networking';
import { identityAndAccessManagement } from './identity-and-access-management';
import { security } from './security';
import { loadBalancing } from './load-balancing';
import { scalabilityAndReliability } from './scalability-and-reliability';
import { monitoringAndObservability } from './monitoring-and-observability';

export const cloudFundamentals: Domain = {
  id: 'cloud-fundamentals',
  title: 'Cloud Fundamentals',
  description:
    'Core cloud computing concepts across Azure and AWS — from infrastructure primitives to observability.',
  categories: [
    cloudComputingModels,
    globalInfrastructure,
    compute,
    storage,
    networking,
    identityAndAccessManagement,
    security,
    loadBalancing,
    scalabilityAndReliability,
    monitoringAndObservability,
  ],
};
