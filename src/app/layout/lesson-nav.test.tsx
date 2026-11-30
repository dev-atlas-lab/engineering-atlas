import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LessonNav } from './lesson-nav';
import { findConcept } from '../../content/cloud-fundamentals';
import { useProgressStore } from '../../stores/progress-store';

const concept = findConcept('cloud-fundamentals', 'compute', 'virtual-machines')!;
const containersConcept = findConcept('cloud-fundamentals', 'compute', 'containers')!;

beforeEach(() => {
  useProgressStore.setState({ loaded: true, completedLessons: {}, knowledgeCheckResults: {}, labs: {} });
});

function renderNav(activeLessonId?: string, activeLabId?: string) {
  render(
    <MemoryRouter>
      <LessonNav
        domainId="cloud-fundamentals"
        categoryId="compute"
        concept={concept}
        activeLessonId={activeLessonId}
        activeLabId={activeLabId}
      />
    </MemoryRouter>,
  );
}

describe('LessonNav — Level 2 learning navigation', () => {
  it('lists every lesson and lab for the concept', () => {
    renderNav();
    for (const lesson of concept.lessons ?? []) {
      expect(screen.getByText(lesson.title)).toBeInTheDocument();
    }
    for (const lab of concept.labs ?? []) {
      expect(screen.getByText(lab.title)).toBeInTheDocument();
    }
  });

  it('every entry is a real, clickable link — never locked', () => {
    renderNav();
    const links = screen.getAllByRole('link');
    expect(links.length).toBe((concept.lessons?.length ?? 0) + (concept.labs?.length ?? 0));
    for (const link of links) {
      expect(link).toHaveAttribute('href');
    }
  });

  it('marks the active lesson with aria-current', () => {
    const active = concept.lessons![2]!;
    renderNav(active.id);
    expect(screen.getByText(active.title).closest('a')).toHaveAttribute('aria-current', 'page');
  });

  it('marks the active lab with aria-current', () => {
    const lab = concept.labs![0]!;
    renderNav(undefined, lab.id);
    expect(screen.getByText(lab.title).closest('a')).toHaveAttribute('aria-current', 'page');
  });

  it('links point to the correct lesson and lab routes', () => {
    renderNav();
    const firstLesson = concept.lessons![0]!;
    const lab = concept.labs![0]!;
    expect(screen.getByText(firstLesson.title).closest('a')).toHaveAttribute(
      'href',
      `/cloud-fundamentals/compute/virtual-machines/${firstLesson.id}`,
    );
    expect(screen.getByText(lab.title).closest('a')).toHaveAttribute(
      'href',
      `/cloud-fundamentals/compute/virtual-machines/labs/${lab.id}`,
    );
  });
});

describe('LessonNav — lab progress consistency', () => {
  const labId = 'run-and-inspect-a-container-locally';
  const taskIds = ['task-1', 'task-2', 'task-3'];

  it('does not display completion when progress data is missing', () => {
    render(
      <MemoryRouter>
        <LessonNav
          domainId="cloud-fundamentals"
          categoryId="compute"
          concept={containersConcept}
          labTaskIds={{ [labId]: taskIds }}
        />
      </MemoryRouter>,
    );
    const labLink = screen.getByText('Run and Inspect a Container Locally').closest('a')!;
    expect(labLink).toHaveAttribute('data-lab-status', 'not-started');
    expect(labLink.querySelector('.bg-success')).toBeNull();
  });

  it('does not display a partially completed legacy lab as completed', () => {
    useProgressStore.setState({
      loaded: true,
      labs: {
        [labId]: {
          labId,
          status: 'completed',
          taskProgress: {
            'task-1': { taskId: 'task-1', completed: true, checklist: {}, verificationChecked: {} },
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <LessonNav
          domainId="cloud-fundamentals"
          categoryId="compute"
          concept={containersConcept}
          labTaskIds={{ [labId]: taskIds }}
        />
      </MemoryRouter>,
    );
    const labLink = screen.getByText('Run and Inspect a Container Locally').closest('a')!;
    expect(labLink).toHaveAttribute('data-lab-status', 'in-progress');
    expect(labLink.querySelector('.bg-success')).toBeNull();
  });

  it('displays a fully completed lab as completed', () => {
    useProgressStore.setState({
      loaded: true,
      labs: {
        [labId]: {
          labId,
          status: 'self-completed',
          totalTasks: 3,
          taskIds,
          taskProgress: {
            'task-1': { taskId: 'task-1', completed: true, checklist: {}, verificationChecked: {} },
            'task-2': { taskId: 'task-2', completed: true, checklist: {}, verificationChecked: {} },
            'task-3': { taskId: 'task-3', completed: true, checklist: {}, verificationChecked: {} },
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <LessonNav
          domainId="cloud-fundamentals"
          categoryId="compute"
          concept={containersConcept}
          labTaskIds={{ [labId]: taskIds }}
        />
      </MemoryRouter>,
    );
    const labLink = screen.getByText('Run and Inspect a Container Locally').closest('a')!;
    expect(labLink).toHaveAttribute('data-lab-status', 'self-completed');
    expect(labLink.querySelector('.bg-success')).not.toBeNull();
    expect(labLink.textContent).toContain('✓');
  });

  it('displays a blocked lab with an amber blocked badge and exclamation mark', () => {
    useProgressStore.setState({
      loaded: true,
      labs: {
        [labId]: {
          labId,
          status: 'blocked',
          taskProgress: {},
        },
      },
    });

    render(
      <MemoryRouter>
        <LessonNav
          domainId="cloud-fundamentals"
          categoryId="compute"
          concept={containersConcept}
          labTaskIds={{ [labId]: taskIds }}
        />
      </MemoryRouter>,
    );
    const labLink = screen.getByText('Run and Inspect a Container Locally').closest('a')!;
    expect(labLink).toHaveAttribute('data-lab-status', 'blocked');
    expect(labLink.querySelector('.bg-warning\\/20')).not.toBeNull();
    expect(labLink.textContent).toContain('!');
    expect(labLink.querySelector('.bg-success')).toBeNull();
  });
});

describe('LessonNav — Lesson completion and viewed indicator distinction', () => {
  it('distinguishes completed vs viewed vs unvisited lessons', () => {
    const firstLessonId = concept.lessons![0]!.id;
    const secondLessonId = concept.lessons![1]!.id;

    useProgressStore.setState({
      loaded: true,
      completedLessons: {
        [firstLessonId]: { status: 'completed', updatedAt: '2026-01-01T00:00:00.000Z' },
        [secondLessonId]: { status: 'viewed', updatedAt: '2026-01-01T00:00:00.000Z' },
      },
      labs: {},
    });

    renderNav();

    // 1st lesson: completed -> checkmark ✓ with bg-success
    const firstLink = screen.getByText(concept.lessons![0]!.title).closest('a')!;
    expect(firstLink).toHaveAttribute('data-lesson-status', 'completed');
    expect(firstLink.querySelector('.bg-success')).not.toBeNull();
    expect(firstLink.textContent).toContain('✓');

    // 2nd lesson: viewed -> viewed indicator with eye icon, NOT checkmark ✓, NOT bg-success
    const secondLink = screen.getByText(concept.lessons![1]!.title).closest('a')!;
    expect(secondLink).toHaveAttribute('data-lesson-status', 'viewed');
    expect(secondLink.querySelector('.bg-success')).toBeNull();
    expect(secondLink.textContent).not.toContain('✓');
    // Lucide Eye icon rendered inside indicator
    expect(secondLink.querySelector('svg')).not.toBeNull();

    // 3rd lesson: unvisited -> step number 3
    const thirdLink = screen.getByText(concept.lessons![2]!.title).closest('a')!;
    expect(thirdLink).toHaveAttribute('data-lesson-status', 'not-started');
    expect(thirdLink.querySelector('.bg-success')).toBeNull();
    expect(thirdLink.textContent).toContain('3');
  });
});
