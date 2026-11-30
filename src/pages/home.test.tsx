import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useProgressStore, emptyPersistedV2 } from '../stores/progress-store';
import HomePage from './home';

function resetStore() {
  useProgressStore.setState({
    loaded: true,
    ...emptyPersistedV2(),
  });
}

describe('HomePage', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders hero branding, learning progress section, learning domains, and learning paths', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    // Hero title
    expect(screen.getByRole('heading', { level: 1, name: 'Engineering Atlas' })).toBeInTheDocument();

    // Progress section with all three sub-features
    expect(screen.getByTestId('start-learning-card')).toBeInTheDocument();
    expect(screen.getByTestId('weak-area-empty')).toBeInTheDocument();
    expect(screen.getByTestId('progress-portability')).toBeInTheDocument();

    // Learning Domains heading & links
    const domainsHeading = screen.getByRole('heading', { level: 2, name: 'Learning Domains' });
    expect(domainsHeading).toBeInTheDocument();
    const domainsContainer = domainsHeading.parentElement!;
    expect(within(domainsContainer).getByText('Cloud Fundamentals')).toBeInTheDocument();
    expect(within(domainsContainer).getByText('Kubernetes Fundamentals')).toBeInTheDocument();

    // Learning Paths heading
    const pathsHeading = screen.getByRole('heading', { level: 2, name: 'Learning Paths' });
    expect(pathsHeading).toBeInTheDocument();
    const pathsContainer = pathsHeading.parentElement!;
    expect(within(pathsContainer).getByText('Kubernetes Local Lab Track')).toBeInTheDocument();
  });

  it('renders ContinueLearningCard with resume link when progress store has lastVisited', () => {
    useProgressStore.setState({
      lastVisited: {
        path: '/cloud-fundamentals/compute/virtual-machines',
        kind: 'concept',
        title: 'Virtual Machines',
        timestamp: new Date().toISOString(),
      },
    });

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('continue-learning-card')).toBeInTheDocument();
    expect(screen.getByText('Virtual Machines')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Resume/i })).toHaveAttribute(
      'href',
      '/cloud-fundamentals/compute/virtual-machines',
    );
  });

  it('renders WeakAreaReview with weak items when store contains incomplete or blocked items', () => {
    useProgressStore.setState({
      labs: {
        'k8s-lab-01-local-env-setup': {
          labId: 'k8s-lab-01-local-env-setup',
          status: 'blocked',
          taskProgress: {},
        },
      },
    });

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('weak-area-review')).toBeInTheDocument();
    expect(screen.getByText(/Local Kubernetes Environment Setup/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Re-attempt/i })).toBeInTheDocument();
  });
});
