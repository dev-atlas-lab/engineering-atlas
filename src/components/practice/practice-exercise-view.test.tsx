import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { PracticeExerciseView } from './practice-exercise-view';
import LessonPracticeSection from './lesson-practice-section';
import { createPracticeRegistry } from '../../engines/practice/registry';
import { k8sPilotExercises } from '../../content/kubernetes-fundamentals/practice/pilot-exercises';
import { routes } from '../../app/routes';

describe('PracticeExerciseView — lifecycle, hints, retry vs reset', () => {
  it('hides explanation before submit, reveals progressive hints, and separates Retry from Reset', async () => {
    const user = userEvent.setup();
    const yamlExercise = k8sPilotExercises['k8s-practice-yaml-pod-manifest']!;
    render(<PracticeExerciseView exercise={yamlExercise} />);

    // Explanation is never shown prior to submission
    expect(screen.queryByText(/Explanation:/)).not.toBeInTheDocument();

    // Progressive hints reveal one at a time without revealing the answer
    await user.click(screen.getByRole('button', { name: /Show hint \(1\/2\)/ }));
    expect(screen.getByText(/Keep 2-space indentation consistent/)).toBeInTheDocument();
    expect(screen.queryByText(/Memory quantities/)).not.toBeInTheDocument();

    // Submit starter YAML -> partially correct
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    const statusBanner = screen.getByRole('status');
    expect(statusBanner).toHaveAttribute('data-validation-status', 'partially-correct');
    expect(screen.getByText(/Explanation:/)).toBeInTheDocument();

    // Retry clears previous submission banner and unlocks editor while keeping revealed hints
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText(/Keep 2-space indentation consistent/)).toBeInTheDocument();
    const editor = screen.getByRole('textbox', { name: /Complete a Kubernetes Pod Manifest YAML editor/ });
    expect(editor).not.toBeDisabled();

    // Edit to malformed YAML and check syntax error rendering (`[[` types literal `[`)
    await user.clear(editor);
    await user.type(editor, 'apiVersion: [[broken');
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(screen.getByRole('status')).toHaveAttribute('data-validation-status', 'incorrect');
    expect(screen.getByText(/Line \d+, Col \d+:/)).toBeInTheDocument();

    // Reset restores starter YAML AND collapses revealed hints back to UNANSWERED
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText(/Keep 2-space indentation consistent/)).not.toBeInTheDocument();
    expect((editor as HTMLTextAreaElement).value).toContain('name: change-me');
  });

  it('supports keyboard-accessible ordering moves and CLI submission', async () => {
    const user = userEvent.setup();
    const orderingExercise = k8sPilotExercises['k8s-practice-ordering-deployment-rollout']!;
    const { unmount } = render(<PracticeExerciseView exercise={orderingExercise} />);

    // Move second item up via accessible button
    await user.click(
      screen.getByRole('button', {
        name: 'Move "API Server validates and stores the Deployment in etcd" up',
      }),
    );
    const orderedItems = screen.getAllByRole('listitem');
    expect(orderedItems[0]).toHaveTextContent('API Server validates and stores the Deployment in etcd');
    unmount();

    const cliExercise = k8sPilotExercises['k8s-practice-cli-kubectl-apply']!;
    render(<PracticeExerciseView exercise={cliExercise} />);

    const input = screen.getByLabelText(/Command/);
    await user.type(input, 'kubectl apply -n staging -f deployment.yaml');
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));

    expect(screen.getByRole('status')).toHaveAttribute('data-validation-status', 'correct');
  });
});

describe('LessonPracticeSection & LessonPage integration', () => {
  it('handles missing practice references gracefully without crashing', async () => {
    const emptyRegistry = createPracticeRegistry({});
    render(
      <LessonPracticeSection
        registry={emptyRegistry}
        refs={[{ kind: 'practice', id: 'nonexistent-practice', title: 'Future Drill' }]}
      />,
    );
    expect(await screen.findByText(/Practice activity “Future Drill” is not available yet/)).toBeInTheDocument();
  });

  it('loads and renders pilot practice exercises lazily inside an existing Kubernetes lesson via ActivityRef', async () => {
    const router = createMemoryRouter(routes, {
      initialEntries: ['/kubernetes-fundamentals/configuration/yaml-manifests/apply-vs-create'],
    });
    render(<RouterProvider router={router} />);

    expect(
      await screen.findByRole('heading', { name: 'What kubectl apply Actually Does' }),
    ).toBeInTheDocument();
    const practiceSection = await screen.findByRole('region', { name: 'Interactive practice' });
    expect(
      await within(practiceSection).findByText('Apply a Manifest to a Target Namespace'),
    ).toBeInTheDocument();
    expect(within(practiceSection).getByRole('button', { name: 'Check Answer' })).toBeInTheDocument();
  });
});
