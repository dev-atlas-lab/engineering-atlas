import type { Category } from '../../types';
import { whatIsCloudComputing, cloudServiceModels, cloudDeploymentModels } from './meta';

export const cloudComputingModels: Category = {
  id: 'cloud-computing-models',
  title: 'Cloud Computing Models',
  description:
    'Service models (IaaS, PaaS, SaaS) and deployment models (public, private, hybrid) that define how cloud resources are delivered and consumed.',
  concepts: [whatIsCloudComputing, cloudServiceModels, cloudDeploymentModels],
};
