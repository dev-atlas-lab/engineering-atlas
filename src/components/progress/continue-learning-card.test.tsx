import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useProgressStore, emptyPersistedV2 } from '../../stores/progress-store';
import { ContinueLearningCard, formatTimeAgo } from './continue-learning-card';

function resetStore() {
  useProgressStore.setState({
    loaded: true,
    ...emptyPersistedV2(),
  });
}

describe('ContinueLearningCard', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders "Start Learning" card when progress store is empty and no path is active', () => {
    render(
      <MemoryRouter>
        <ContinueLearningCard />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('start-learning-card')).toBeInTheDocument();
    expect(screen.getByText('Start Learning')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explore Curriculum/i })).toHaveAttribute(
      'href',
      '/cloud-fundamentals',
    );
  });

  it('renders track context badge and resume button when a learning path has active progress without lastVisited', () => {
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

    render(
      <MemoryRouter>
        <ContinueLearningCard />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('continue-learning-card')).toBeInTheDocument();
    expect(screen.getByTestId('track-badge')).toHaveTextContent('Kubernetes Local Lab Track');
    expect(screen.getByText(/Local Kubernetes Environment Setup/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Resume/i })).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/foundations/what-is-kubernetes/labs/k8s-lab-01-local-env-setup',
    );
  });

  it('renders track badge alongside lastVisited when both are present', () => {
    const timestamp = new Date().toISOString();
    useProgressStore.setState({
      labs: {
        'k8s-lab-01-local-env-setup': {
          labId: 'k8s-lab-01-local-env-setup',
          status: 'self-completed',
          taskProgress: {},
        },
      },
      lastVisited: {
        path: '/kubernetes-fundamentals/architecture/kubernetes-api-server/labs/k8s-lab-02-kubectl-fundamentals',
        kind: 'lab',
        title: 'kubectl Fundamentals',
        timestamp,
      },
    });

    render(
      <MemoryRouter>
        <ContinueLearningCard />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('continue-learning-card')).toBeInTheDocument();
    expect(screen.getByTestId('track-badge')).toHaveTextContent('Kubernetes Local Lab Track');
    expect(screen.getByText('kubectl Fundamentals')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Resume/i })).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/architecture/kubernetes-api-server/labs/k8s-lab-02-kubectl-fundamentals',
    );
  });

  it('correctly formats relative time ago strings', () => {
    expect(formatTimeAgo(new Date(Date.now() - 1000 * 10).toISOString())).toBe('Just now');
    expect(formatTimeAgo(new Date(Date.now() - 1000 * 60 * 5).toISOString())).toBe('5m ago');
    expect(formatTimeAgo(new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString())).toBe('3h ago');
    expect(formatTimeAgo(new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString())).toBe('2d ago');
    expect(formatTimeAgo('invalid')).toBe('');
  });
});
