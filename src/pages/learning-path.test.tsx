import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../app/routes';
import { conceptLoaders } from '../content/loaders';

describe('LearningPathPage — /paths/:pathId', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function renderPathRoute(path: string) {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(<RouterProvider router={router} />);
    await screen.findByRole('main');
    return router;
  }

  it('renders the Kubernetes Local Lab Track with modules, available concept/lab links, and planned indicators', async () => {
    const podSpy = vi.spyOn(conceptLoaders, 'pod');
    await renderPathRoute('/paths/kubernetes-local-lab-track');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Kubernetes Local Lab Track' }),
    ).toBeInTheDocument();

    // Breadcrumb resolves domain -> learning path
    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(breadcrumb).getByText('Kubernetes Fundamentals').closest('a')).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals',
    );
    expect(within(breadcrumb).getByText('Kubernetes Local Lab Track')).toBeInTheDocument();

    // Ordered modules and existing concept/lab deep links
    expect(screen.getByText('Module 1: Environment & CLI Foundations')).toBeInTheDocument();
    expect(screen.getByText('Module 5: Operations, Troubleshooting & Packaging')).toBeInTheDocument();
    expect(screen.getByText('Namespaces and Pods').closest('a')).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/workloads/pod',
    );
    expect(screen.getByText(/Lab 1: Local Kubernetes Environment Setup/).closest('a')).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/foundations/what-is-kubernetes/labs/k8s-lab-01-local-env-setup',
    );
    expect(screen.getByText('Lab 5: Deployments and ReplicaSets').closest('a')).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/workloads/deployment/labs/k8s-lab-05-deployments-and-replicasets',
    );
    expect(screen.getByText('Deployment Scaling Simulator').closest('a')).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/workloads/deployment/labs/deployment-scaling-simulator',
    );

    // Planned local labs (Labs 7–14) are clearly labeled as Planned and are NOT clickable links
    const modulesRegion = screen.getByRole('region', { name: 'Learning path modules' });
    const plannedLabels = within(modulesRegion).getAllByText('Planned');
    expect(plannedLabels.length).toBe(8);
    expect(screen.getByText(/Lab 7: ConfigMaps and Secrets/).closest('a')).toBeNull();

    // Rendering the path overview must not eagerly download concept content
    expect(podSpy).not.toHaveBeenCalled();
  });

  it('renders Page Not Found for an unknown path ID', async () => {
    await renderPathRoute('/paths/does-not-exist');
    expect(await screen.findByText('Page Not Found')).toBeInTheDocument();
  });
});
