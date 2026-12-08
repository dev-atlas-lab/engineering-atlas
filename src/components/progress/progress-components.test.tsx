import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useProgressStore, emptyPersistedV2 } from '../../stores/progress-store';
import { ContinueLearningCard, formatTimeAgo } from './continue-learning-card';
import { WeakAreaReview } from './weak-area-review';
import { ProgressPortability } from './progress-portability';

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

  it('renders graceful fallback "Start Learning" card when lastVisited is undefined', () => {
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

  it('renders resume card with title, kind badge, relative timestamp, and Resume button when lastVisited is present', () => {
    const timestamp = new Date(Date.now() - 1000 * 60 * 15).toISOString(); // 15 mins ago
    useProgressStore.setState({
      lastVisited: {
        path: '/kubernetes-fundamentals/workloads/pod/pod-lifecycle',
        kind: 'lesson',
        title: 'Pod Lifecycle and States',
        timestamp,
      },
    });

    render(
      <MemoryRouter>
        <ContinueLearningCard />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('continue-learning-card')).toBeInTheDocument();
    expect(screen.getByText('Pod Lifecycle and States')).toBeInTheDocument();
    expect(screen.getByTestId('kind-badge')).toHaveTextContent('Lesson');
    expect(screen.getByTestId('timestamp-text')).toHaveTextContent(/15m ago/);

    const resumeLink = screen.getByRole('link', { name: /Resume/i });
    expect(resumeLink).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/workloads/pod/pod-lifecycle',
    );
  });

  it('renders correctly for lab kind', () => {
    useProgressStore.setState({
      lastVisited: {
        path: '/kubernetes-fundamentals/workloads/pod/labs/k8s-lab-03-namespaces-and-pods',
        kind: 'lab',
        title: 'Lab 3: Namespaces and Pods',
        timestamp: new Date().toISOString(),
      },
    });

    render(
      <MemoryRouter>
        <ContinueLearningCard />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('kind-badge')).toHaveTextContent('Lab');
    expect(screen.getByText('Lab 3: Namespaces and Pods')).toBeInTheDocument();
  });

  describe('formatTimeAgo helper', () => {
    it('formats recent times into readable strings', () => {
      const now = Date.now();
      expect(formatTimeAgo(new Date(now - 10000).toISOString())).toBe('Just now');
      expect(formatTimeAgo(new Date(now - 1000 * 60 * 5).toISOString())).toBe('5m ago');
      expect(formatTimeAgo(new Date(now - 1000 * 60 * 60 * 3).toISOString())).toBe('3h ago');
      expect(formatTimeAgo(new Date(now - 1000 * 60 * 60 * 24 * 2).toISOString())).toBe('2d ago');
      expect(formatTimeAgo('invalid-date')).toBe('');
    });
  });
});

describe('WeakAreaReview', () => {
  beforeEach(() => {
    resetStore();
  });

  it('renders empty state "All caught up! No items need review." when no weak items exist', () => {
    render(
      <MemoryRouter>
        <WeakAreaReview />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('weak-area-empty')).toBeInTheDocument();
    expect(screen.getByText('All caught up! No items need review.')).toBeInTheDocument();
  });

  it('identifies and renders knowledge check questions with correct === false', () => {
    useProgressStore.setState({
      knowledgeCheckResults: {
        'pod-lifecycle': {
          'q-crashloop': {
            correct: false,
            attempts: 2,
            lastAttemptAt: new Date().toISOString(),
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <WeakAreaReview />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('weak-area-review')).toBeInTheDocument();
    expect(screen.getByTestId('weak-area-count')).toHaveTextContent('1 item');

    const item = screen.getByTestId('weak-area-item');
    expect(within(item).getByText('Knowledge Check')).toBeInTheDocument();
    expect(within(item).getByText(/q-crashloop/)).toBeInTheDocument();
    expect(within(item).getByText(/Incorrect on last attempt \(2 attempts\)/)).toBeInTheDocument();
    expect(within(item).getByRole('link', { name: /Re-attempt/i })).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/workloads/pod/pod-lifecycle',
    );
  });

  it('identifies and renders practice exercises with status === "attempted"', () => {
    useProgressStore.setState({
      practiceResults: {
        'k8s-practice-choice-pod-restart': {
          exerciseId: 'k8s-practice-choice-pod-restart',
          status: 'attempted',
          attempts: 3,
          hintsUsed: 1,
        },
      },
    });

    render(
      <MemoryRouter>
        <WeakAreaReview />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('weak-area-review')).toBeInTheDocument();
    const item = screen.getByTestId('weak-area-item');
    expect(within(item).getByText('Practice')).toBeInTheDocument();
    expect(within(item).getByText(/Choice Pod Restart/i)).toBeInTheDocument();
    expect(within(item).getByText(/Attempted \(3 attempts, 1 hint used\) — not yet passed/)).toBeInTheDocument();
    expect(within(item).getByRole('link', { name: /Re-attempt/i })).toHaveAttribute('href', expect.stringContaining('/kubernetes-fundamentals'));
  });

  it('formats net-practice-* and cloud-practice-* titles cleanly and links via learningPaths', () => {
    useProgressStore.setState({
      practiceResults: {
        'net-practice-fill-blank-cidr-subnet': {
          exerciseId: 'net-practice-fill-blank-cidr-subnet',
          status: 'attempted',
          attempts: 1,
          hintsUsed: 0,
        },
        'cloud-practice-json-iam-least-privilege': {
          exerciseId: 'cloud-practice-json-iam-least-privilege',
          status: 'attempted',
          attempts: 2,
          hintsUsed: 1,
        },
      },
    });

    render(
      <MemoryRouter>
        <WeakAreaReview />
      </MemoryRouter>,
    );

    const items = screen.getAllByTestId('weak-area-item');
    expect(items).toHaveLength(2);

    expect(within(items[0]!).getByText('Fill Blank Cidr Subnet')).toBeInTheDocument();
    expect(within(items[0]!).getByRole('link', { name: /Re-attempt/i })).toHaveAttribute(
      'href',
      '/networking-fundamentals/network-addressing/subnets-cidr-and-gateways',
    );

    expect(within(items[1]!).getByText('Json Iam Least Privilege')).toBeInTheDocument();
    expect(within(items[1]!).getByRole('link', { name: /Re-attempt/i })).toHaveAttribute(
      'href',
      '/cloud-fundamentals/identity-and-access-management/authorization-and-policies',
    );
  });

  it('identifies and renders local labs with status === "blocked"', () => {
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
        <WeakAreaReview />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('weak-area-review')).toBeInTheDocument();
    const item = screen.getByTestId('weak-area-item');
    expect(within(item).getByText('Lab')).toBeInTheDocument();
    expect(within(item).getByText(/Local Kubernetes Environment Setup/i)).toBeInTheDocument();
    expect(within(item).getByText(/Lab is blocked/i)).toBeInTheDocument();
    expect(within(item).getByRole('link', { name: /Re-attempt/i })).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/foundations/what-is-kubernetes/labs/k8s-lab-01-local-env-setup',
    );
  });

  it('does not include passed practice or completed labs in weak areas', () => {
    useProgressStore.setState({
      practiceResults: {
        'ex-1': { exerciseId: 'ex-1', status: 'passed', attempts: 1, hintsUsed: 0 },
      },
      labs: {
        'lab-1': { labId: 'lab-1', status: 'self-completed', taskProgress: {} },
      },
      knowledgeCheckResults: {
        'lesson-1': {
          'q-1': { correct: true, attempts: 1, lastAttemptAt: new Date().toISOString() },
        },
      },
    });

    render(
      <MemoryRouter>
        <WeakAreaReview />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('weak-area-empty')).toBeInTheDocument();
  });
});

describe('ProgressPortability', () => {
  beforeEach(() => {
    resetStore();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('triggers client-side download of progress json when Export Progress is clicked', () => {
    useProgressStore.getState().markLessonComplete('vm-architecture');

    const clickMock = vi.fn();
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName === 'a') {
        el.click = clickMock;
      }
      return el;
    });

    render(<ProgressPortability />);

    const exportBtn = screen.getByRole('button', { name: /Export Progress/i });
    fireEvent.click(exportBtn);

    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(clickMock).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(/Exported engineering-atlas-progress-.*\.json successfully/);
  });

  it('shows overwrite confirmation dialog on file select and cancels cleanly', async () => {
    render(<ProgressPortability />);

    const input = screen.getByLabelText(/Import progress JSON/i);
    const validJson = JSON.stringify({
      schemaVersion: 2,
      completedLessons: {
        'new-lesson': { status: 'completed', updatedAt: '2026-11-29T00:00:00.000Z' },
      },
      labs: {},
      knowledgeCheckResults: {},
      practiceResults: {},
      completedObjectives: {},
    });

    const file = new File([validJson], 'backup.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });

    // Expect overwrite confirmation prompt
    await waitFor(() => {
      expect(
        screen.getByText('Are you sure you want to overwrite your existing progress? This cannot be undone.'),
      ).toBeInTheDocument();
    });

    // Click Cancel
    const cancelBtn = screen.getByRole('button', { name: /Cancel/i });
    fireEvent.click(cancelBtn);

    expect(
      screen.queryByText('Are you sure you want to overwrite your existing progress? This cannot be undone.'),
    ).not.toBeInTheDocument();
    expect(useProgressStore.getState().completedLessons['new-lesson']).toBeUndefined();
  });

  it('imports valid JSON and updates store after confirming overwrite', async () => {
    render(<ProgressPortability />);

    const input = screen.getByLabelText(/Import progress JSON/i);
    const validJson = JSON.stringify({
      schemaVersion: 2,
      completedLessons: {
        'imported-lesson': { status: 'completed', updatedAt: '2026-11-29T00:00:00.000Z' },
      },
      labs: {},
      knowledgeCheckResults: {},
      practiceResults: {},
      completedObjectives: {},
    });

    const file = new File([validJson], 'backup.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Confirm Overwrite/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm Overwrite/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Progress imported successfully!');
    });

    expect(useProgressStore.getState().completedLessons['imported-lesson']).toEqual({
      status: 'completed',
      updatedAt: '2026-11-29T00:00:00.000Z',
    });
  });

  it('displays error message when importing invalid or corrupted json', async () => {
    render(<ProgressPortability />);

    const input = screen.getByLabelText(/Import progress JSON/i);
    const file = new File(['not valid json {{{'], 'bad.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Confirm Overwrite/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm Overwrite/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Failed to import progress/);
    });
  });
});
