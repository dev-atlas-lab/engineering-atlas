import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ConceptRelations } from './concept-relations';

function renderRelations(props: { prerequisites?: string[]; relatedConcepts?: string[] }) {
  return render(
    <MemoryRouter>
      <ConceptRelations {...props} />
    </MemoryRouter>,
  );
}

describe('ConceptRelations', () => {
  it('renders valid prerequisite and related concept links across domains', () => {
    renderRelations({
      prerequisites: ['containers', 'what-is-kubernetes'],
      relatedConcepts: ['deployment', 'virtual-machines'],
    });

    expect(screen.getByRole('navigation', { name: 'Concept relationships' })).toBeInTheDocument();
    expect(screen.getByText('Prerequisites')).toBeInTheDocument();
    expect(screen.getByText('Related Concepts')).toBeInTheDocument();

    expect(screen.getByText('Containers').closest('a')).toHaveAttribute(
      'href',
      '/cloud-fundamentals/compute/containers',
    );
    expect(screen.getByText('What is Kubernetes?').closest('a')).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/foundations/what-is-kubernetes',
    );
    expect(screen.getByText('Deployment').closest('a')).toHaveAttribute(
      'href',
      '/kubernetes-fundamentals/workloads/deployment',
    );
    expect(screen.getByText('Virtual Machines').closest('a')).toHaveAttribute(
      'href',
      '/cloud-fundamentals/compute/virtual-machines',
    );
  });

  it('safely ignores unknown/invalid concept IDs and deduplicates repeated IDs', () => {
    renderRelations({
      prerequisites: ['nonexistent-prereq', 'containers', 'containers'],
      relatedConcepts: ['another-missing-id'],
    });

    expect(screen.getByText('Prerequisites')).toBeInTheDocument();
    expect(screen.queryByText('Related Concepts')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByText('Containers').closest('a')).toHaveAttribute(
      'href',
      '/cloud-fundamentals/compute/containers',
    );
  });

  it('renders nothing when all references are empty or invalid', () => {
    const { container } = renderRelations({
      prerequisites: ['does-not-exist'],
      relatedConcepts: ['also-missing'],
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('marks coming-soon referenced concepts as planned without claiming they are active', () => {
    renderRelations({
      relatedConcepts: ['cloud-service-models'],
    });
    expect(screen.getByText('Cloud Service Models').closest('a')).toHaveAttribute(
      'href',
      '/cloud-fundamentals/cloud-computing-models/cloud-service-models',
    );
    expect(screen.getByText(/Planned/)).toBeInTheDocument();
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
  });
});
