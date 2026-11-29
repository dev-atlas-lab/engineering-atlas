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
            'task-1': { taskId: 'task-1', completed: true, checklist: {} },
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
            'task-1': { taskId: 'task-1', completed: true, checklist: {} },
            'task-2': { taskId: 'task-2', completed: true, checklist: {} },
            'task-3': { taskId: 'task-3', completed: true, checklist: {} },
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
  });
});
