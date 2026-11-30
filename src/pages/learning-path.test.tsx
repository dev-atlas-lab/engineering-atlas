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
    expect(progressSection).toHaveTextContent('0 of 6 steps completed (0%)');
    expect(progressSection).toHaveTextContent('6 remaining');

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
    expect(progressSection).toHaveTextContent('1 of 6 steps completed (17%)');
    expect(progressSection).toHaveTextContent('5 remaining');

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '17');

    // Step 2 is now available and recommended next
    const nextCard = screen.getByTestId('next-recommended-step-card');
    expect(nextCard).toHaveTextContent(/kubectl Fundamentals/i);
  });

  it('renders path completed banner when all executable steps are completed', () => {
    const liveLabs = [
      'k8s-lab-01-local-env-setup',
      'k8s-lab-02-kubectl-fundamentals',
      'k8s-lab-03-namespaces-and-pods',
      'k8s-lab-04-yaml-manifests',
      'k8s-lab-05-deployments-and-replicasets',
      'k8s-lab-06-services-and-networking',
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
    expect(progressSection).toHaveTextContent('6 of 6 steps completed (100%)');

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '100');

    expect(screen.getByTestId('path-completed-banner')).toBeInTheDocument();
    expect(screen.queryByTestId('next-recommended-step-card')).not.toBeInTheDocument();
  });

  it('renders 404 for nonexistent path ID', () => {
    renderPathPage('nonexistent-path');
    expect(screen.getByText(/page not found/i)).toBeInTheDocument();
  });
});
