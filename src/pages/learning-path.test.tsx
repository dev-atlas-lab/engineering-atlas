import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { useProgressStore, emptyPersistedV2 } from '../stores/progress-store';
import LearningPathPage from './learning-path';

function resetStore() {
  useProgressStore.setState({
    loaded: true,
    ...emptyPersistedV2(),
  });
}

function renderPathPage(pathId = 'kubernetes-local-lab-track') {
  return render(
    <MemoryRouter initialEntries={[`/paths/${pathId}`]}>
      <Routes>
        <Route path="/paths/:pathId" element={<LearningPathPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('LearningPathPage', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders path header, hero progress metrics, next recommended step banner, and module steps on empty progress', () => {
    renderPathPage();

    // Header
    expect(screen.getByRole('heading', { level: 1, name: 'Kubernetes Local Lab Track' })).toBeInTheDocument();

    // Hero progress section
    const progressSection = screen.getByTestId('hero-progress-section');
    expect(progressSection).toHaveTextContent('0 of 13 steps completed (0%)');
    expect(progressSection).toHaveTextContent('13 remaining');

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '0');
    expect(progressBar).toHaveAttribute('aria-valuemin', '0');
    expect(progressBar).toHaveAttribute('aria-valuemax', '100');

    // Next recommended step card
    const nextCard = screen.getByTestId('next-recommended-step-card');
    expect(nextCard).toHaveTextContent(/Next Recommended Step/i);
    expect(nextCard).toHaveTextContent(/Local Kubernetes Environment Setup/i);
    expect(screen.getByRole('link', { name: /Start Unit/i })).toBeInTheDocument();

    // Step 1 available, Step 2 locked
    expect(screen.getByTestId('step-card-step-01-local-env-setup')).toBeInTheDocument();
    expect(screen.getByTestId('step-card-step-02-kubectl-fundamentals')).toBeInTheDocument();
  });

  it('updates unit states and recommends in-progress step when a step is in progress', () => {
    useProgressStore.setState({
      labs: {
        'k8s-lab-01-local-env-setup': {
          labId: 'k8s-lab-01-local-env-setup',
          status: 'in-progress',
          taskProgress: {
            task1: { taskId: 'task1', completed: true, checklist: {} },
          },
        },
      },
    });

    renderPathPage();

    const progressSection = screen.getByTestId('hero-progress-section');
    expect(progressSection).toHaveTextContent('1 in progress');

    const nextCard = screen.getByTestId('next-recommended-step-card');
    expect(nextCard).toHaveTextContent(/Resume In-Progress Step/i);
    expect(screen.getByRole('link', { name: /Resume Unit/i })).toBeInTheDocument();
  });

  it('updates progress bar and unlocks next step when Step 1 is self-completed', () => {
    useProgressStore.setState({
      labs: {
        'k8s-lab-01-local-env-setup': {
          labId: 'k8s-lab-01-local-env-setup',
          status: 'self-completed',
          taskProgress: {},
        },
      },
    });

    renderPathPage();

    const progressSection = screen.getByTestId('hero-progress-section');
    expect(progressSection).toHaveTextContent('1 of 13 steps completed (8%)');
    expect(progressSection).toHaveTextContent('12 remaining');

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '8');

    // Step 2 is now available and recommended next
    const nextCard = screen.getByTestId('next-recommended-step-card');
    expect(nextCard).toHaveTextContent(/kubectl Fundamentals/i);
  });

  it('renders path completed banner when all 13 executable steps are completed', () => {
    const liveLabs = [
      'k8s-lab-01-local-env-setup',
      'k8s-lab-02-kubectl-fundamentals',
      'k8s-lab-03-namespaces-and-pods',
      'k8s-lab-04-yaml-manifests',
      'k8s-lab-05-deployments-and-replicasets',
      'k8s-lab-06-services-and-networking',
      'k8s-lab-07-configmaps-and-secrets',
      'k8s-lab-08-storage-pv-pvc-sc',
      'k8s-lab-09-probes-and-resources',
      'k8s-lab-10-scheduling-and-nodes',
      'k8s-lab-11-rbac-and-serviceaccounts',
      'k8s-lab-12-ingress-and-routing',
      'deployment-rollout-simulator',
    ];

    useProgressStore.setState({
      labs: Object.fromEntries(
        liveLabs.map((labId) => [
          labId,
          { labId, status: 'self-completed', taskProgress: {} },
        ]),
      ),
    });

    renderPathPage();

    const progressSection = screen.getByTestId('hero-progress-section');
    expect(progressSection).toHaveTextContent('13 of 13 steps completed (100%)');

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '100');

    expect(screen.getByTestId('path-completed-banner')).toBeInTheDocument();
    expect(screen.queryByTestId('next-recommended-step-card')).not.toBeInTheDocument();
  });

  it('renders Step 14 with executable simulation link and planned future local lab badge', () => {
    // Unlock Step 14 by completing Step 5 prerequisite
    useProgressStore.setState({
      labs: {
        'k8s-lab-01-local-env-setup': { labId: 'k8s-lab-01-local-env-setup', status: 'self-completed', taskProgress: {} },
        'k8s-lab-02-kubectl-fundamentals': { labId: 'k8s-lab-02-kubectl-fundamentals', status: 'self-completed', taskProgress: {} },
        'k8s-lab-03-namespaces-and-pods': { labId: 'k8s-lab-03-namespaces-and-pods', status: 'self-completed', taskProgress: {} },
        'k8s-lab-04-yaml-manifests': { labId: 'k8s-lab-04-yaml-manifests', status: 'self-completed', taskProgress: {} },
        'k8s-lab-05-deployments-and-replicasets': { labId: 'k8s-lab-05-deployments-and-replicasets', status: 'self-completed', taskProgress: {} },
      },
    });

    renderPathPage();

    const step14Card = screen.getByTestId('step-card-step-14-helm-workflows');
    expect(step14Card).toBeInTheDocument();

    // Step 14 is available because Step 5 is completed
    expect(step14Card).toHaveTextContent(/Available/i);

    // Executable simulation link is present
    expect(screen.getByRole('link', { name: /Deployment Rollout Simulator/i })).toBeInTheDocument();

    // Planned activity is clearly visible with badge
    const plannedBadge = screen.getAllByTestId('badge-planned-activity');
    expect(plannedBadge.length).toBeGreaterThan(0);
    expect(step14Card).toHaveTextContent(/Lab 14: Helm and Practical Deployment Workflows/i);
  });

  it('renders 404 for nonexistent path ID', () => {
    renderPathPage('nonexistent-path');
    expect(screen.getByText(/page not found/i)).toBeInTheDocument();
  });
});
