import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KnowledgeCheck } from './knowledge-check';
import { useProgressStore } from '../../stores/progress-store';
import type { KnowledgeCheckQuestion } from '../../content/types';

const question: KnowledgeCheckQuestion = {
  id: 'q1',
  type: 'single-choice',
  prompt: 'Which option is correct?',
  difficulty: 'beginner',
  learningObjective: 'test-objective-1',
  options: [
    { id: 'a', label: 'Right answer', correct: true, explanation: 'Because it is right.' },
    { id: 'b', label: 'Wrong answer', correct: false, explanation: 'Because it is wrong.' },
  ],
};

const multiQuestion: KnowledgeCheckQuestion = {
  id: 'q2',
  type: 'multi-select',
  prompt: 'Which options are valid?',
  difficulty: 'intermediate',
  learningObjective: 'test-objective-2',
  options: [
    { id: 'opt-1', label: 'Option 1', correct: true, explanation: 'First valid option.' },
    { id: 'opt-2', label: 'Option 2', correct: true, explanation: 'Second valid option.' },
    { id: 'opt-3', label: 'Option 3', correct: false, explanation: 'Invalid option.' },
  ],
};

describe('KnowledgeCheck', () => {
  beforeEach(() => {
    useProgressStore.setState({
      loaded: true,
      completedLessons: {},
      completedObjectives: {},
      knowledgeCheckResults: {},
      practiceResults: {},
      labs: {},
    });
  });

  it('shows no explanations before submitting', () => {
    render(<KnowledgeCheck lessonId="lesson-1" questions={[question]} />);
    expect(screen.queryByText('Because it is right.')).not.toBeInTheDocument();
  });

  it('disables the submit button until an option is selected', () => {
    render(<KnowledgeCheck lessonId="lesson-1" questions={[question]} />);
    expect(screen.getByText('Check answer')).toBeDisabled();
  });

  it('reveals explanations for every option after submitting', async () => {
    const user = userEvent.setup();
    render(<KnowledgeCheck lessonId="lesson-1" questions={[question]} />);

    await user.click(screen.getByText('Right answer'));
    await user.click(screen.getByText('Check answer'));

    expect(screen.getByText('Because it is right.')).toBeInTheDocument();
    expect(screen.getByText('Because it is wrong.')).toBeInTheDocument();
  });

  it('records a correct answer and objective in the progress store', async () => {
    const user = userEvent.setup();
    render(<KnowledgeCheck lessonId="lesson-record-correct" questions={[question]} />);

    await user.click(screen.getByText('Right answer'));
    await user.click(screen.getByText('Check answer'));

    const record = useProgressStore.getState().knowledgeCheckResults['lesson-record-correct']?.q1;
    expect(record).toBeDefined();
    expect(record?.correct).toBe(true);
    expect(record?.attempts).toBe(1);
    expect(record?.selectedOptionIds).toEqual(['a']);
    expect(record?.objectiveId).toBe('test-objective-1');
    expect(useProgressStore.getState().completedObjectives['test-objective-1']).toBe(true);
  });

  it('records an incorrect answer in the progress store', async () => {
    const user = userEvent.setup();
    render(<KnowledgeCheck lessonId="lesson-record-incorrect" questions={[question]} />);

    await user.click(screen.getByText('Wrong answer'));
    await user.click(screen.getByText('Check answer'));

    const record = useProgressStore.getState().knowledgeCheckResults['lesson-record-incorrect']?.q1;
    expect(record).toBeDefined();
    expect(record?.correct).toBe(false);
    expect(record?.attempts).toBe(1);
    expect(record?.selectedOptionIds).toEqual(['b']);
    expect(useProgressStore.getState().completedObjectives['test-objective-1']).toBeUndefined();
  });

  it('locks option selection after submitting', async () => {
    const user = userEvent.setup();
    render(<KnowledgeCheck lessonId="lesson-1" questions={[question]} />);

    await user.click(screen.getByText('Right answer'));
    await user.click(screen.getByText('Check answer'));

    const inputs = screen.getAllByRole('radio') as HTMLInputElement[];
    for (const input of inputs) {
      expect(input).toBeDisabled();
    }
  });

  it('allows learners to click Retry after submission, change their answer, and resubmit with incremented attempts', async () => {
    const user = userEvent.setup();
    render(<KnowledgeCheck lessonId="lesson-retry-test" questions={[question]} />);

    await user.click(screen.getByText('Wrong answer'));
    await user.click(screen.getByText('Check answer'));

    const firstRecord = useProgressStore.getState().knowledgeCheckResults['lesson-retry-test']?.q1;
    expect(firstRecord?.correct).toBe(false);
    expect(firstRecord?.attempts).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.queryByText('Because it is right.')).not.toBeInTheDocument();
    for (const input of screen.getAllByRole('radio') as HTMLInputElement[]) {
      expect(input).not.toBeDisabled();
      expect(input.checked).toBe(false);
    }

    await user.click(screen.getByText('Right answer'));
    await user.click(screen.getByText('Check answer'));
    expect(screen.getByText('Because it is right.')).toBeInTheDocument();

    const secondRecord = useProgressStore.getState().knowledgeCheckResults['lesson-retry-test']?.q1;
    expect(secondRecord?.correct).toBe(true);
    expect(secondRecord?.attempts).toBe(2);
    expect(secondRecord?.selectedOptionIds).toEqual(['a']);
  });

  it('hydrates persisted progress on mount', () => {
    useProgressStore.setState({
      knowledgeCheckResults: {
        'lesson-hydrated': {
          q1: {
            correct: true,
            attempts: 3,
            lastAttemptAt: '2026-11-29T12:00:00.000Z',
            selectedOptionIds: ['a'],
            objectiveId: 'test-objective-1',
          },
        },
      },
    });

    render(<KnowledgeCheck lessonId="lesson-hydrated" questions={[question]} />);

    // Submitted state hydrated: explanations visible, inputs disabled, option 'a' checked
    expect(screen.getByText('Because it is right.')).toBeInTheDocument();
    const radioA = screen.getByRole('radio', { name: /Right answer/ }) as HTMLInputElement;
    expect(radioA).toBeChecked();
    expect(radioA).toBeDisabled();

    // Displays attempts count and correctness
    expect(screen.getByTestId('kc-attempt-status-q1')).toHaveTextContent(/3 attempts · Correct/);
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('hydrates multi-select questions with multiple selected answers', () => {
    useProgressStore.setState({
      knowledgeCheckResults: {
        'lesson-multi': {
          q2: {
            correct: true,
            attempts: 1,
            lastAttemptAt: '2026-11-29T12:00:00.000Z',
            selectedOptionIds: ['opt-1', 'opt-2'],
            objectiveId: 'test-objective-2',
          },
        },
      },
    });

    render(<KnowledgeCheck lessonId="lesson-multi" questions={[multiQuestion]} />);

    const opt1 = screen.getByRole('checkbox', { name: /Option 1/ }) as HTMLInputElement;
    const opt2 = screen.getByRole('checkbox', { name: /Option 2/ }) as HTMLInputElement;
    const opt3 = screen.getByRole('checkbox', { name: /Option 3/ }) as HTMLInputElement;

    expect(opt1).toBeChecked();
    expect(opt2).toBeChecked();
    expect(opt3).not.toBeChecked();
    expect(opt1).toBeDisabled();
    expect(opt2).toBeDisabled();

    expect(screen.getByTestId('kc-attempt-status-q2')).toHaveTextContent(/1 attempt · Correct/);
  });
});
