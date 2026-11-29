import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HandsOnLabView } from './hands-on-lab-view';
import { useProgressStore } from '../../stores/progress-store';
import * as downloadModule from '../../lib/download-file';
import type { HandsOnLab, LabDefinition } from '../../content/types';

const minimalContent: HandsOnLab = {
  environment: [{ tool: 'bash', installUrl: 'https://example.com', verifyCommand: 'echo ok' }],
  starterFiles: [{ filename: 'token.txt', content: 'aaaa.bbbb.cccc', description: 'A sample token.' }],
  tasks: [
    {
      id: 't1',
      title: 'Decode it',
      instructions: 'Run the command.',
      commands: [{ command: 'cat token.txt', description: 'Show the sample token.' }],
      hints: [],
      validationChecklist: ['Saw it'],
    },
  ],
};

function makeLab(id: string, content: HandsOnLab): LabDefinition {
  return {
    id,
    title: 'Test lab',
    type: 'hands-on',
    difficulty: 'beginner',
    estimatedTime: '10 minutes',
    description: 'A test local lab.',
    learningObjectives: [],
    prerequisites: [],
    content,
  };
}

beforeEach(() => {
  useProgressStore.setState({ loaded: true, completedLessons: {}, knowledgeCheckResults: {}, labs: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('HandsOnLabView — backward compatibility & core rendering', () => {
  it('renders legacy starter files with name, description, content, and download button', async () => {
    const user = userEvent.setup();
    const downloadSpy = vi.spyOn(downloadModule, 'downloadTextFile').mockReturnValue(true);
    const lab = makeLab('legacy-starter-lab', minimalContent);

    render(<HandsOnLabView lab={lab} content={minimalContent} />);
    const starterSection = screen.getByRole('region', { name: 'Starter files' });
    expect(within(starterSection).getByText('Starter files')).toBeInTheDocument();
    expect(within(starterSection).getByText('token.txt')).toBeInTheDocument();
    expect(within(starterSection).getByText('aaaa.bbbb.cccc')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Download token.txt' }));
    expect(downloadSpy).toHaveBeenCalledWith('token.txt', 'aaaa.bbbb.cccc');
  });

  it('omits optional sections cleanly when absent and stays explicitly self-reported', () => {
    const bareContent: HandsOnLab = { ...minimalContent, starterFiles: undefined };
    const lab = makeLab('bare-lab', bareContent);
    render(<HandsOnLabView lab={lab} content={bareContent} />);

    expect(screen.queryByText('Starter files')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Troubleshooting' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Cleanup' })).not.toBeInTheDocument();
    expect(screen.getByText(/Self-reported — not automatically verified/)).toBeInTheDocument();
  });

  it('renders an honest empty state when a lab has zero tasks', () => {
    const emptyTasksContent: HandsOnLab = { ...minimalContent, tasks: [] };
    const lab = makeLab('zero-task-lab', emptyTasksContent);
    render(<HandsOnLabView lab={lab} content={emptyTasksContent} />);

    expect(screen.getByText('0 of 0 tasks self-completed')).toBeInTheDocument();
    expect(screen.getByText(/does not list any executable tasks yet/)).toBeInTheDocument();
  });
});

describe('HandsOnLabView — Slice C features (commands, expected outputs, troubleshooting, cleanup, self-completion)', () => {
  const richContent: HandsOnLab = {
    environment: [
      { tool: 'Docker', version: '24+', installUrl: 'https://docs.docker.com', verifyCommand: 'docker --version' },
    ],
    starterFiles: [
      {
        filename: 'manifests/pod.yaml',
        content: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: demo\n',
        description: 'Demo Pod manifest.',
      },
    ],
    tasks: [
      {
        id: 'task-1',
        title: 'Apply the manifest',
        instructions: 'Run the command in your terminal to create the Pod.',
        commands: [
          {
            command: 'kubectl apply -f manifests/pod.yaml',
            platform: 'bash',
            workingDirectory: './lab-workspace',
            description: 'Creates or updates the demo Pod declaratively.',
            expectedOutput: 'pod/demo created',
            platformVariants: {
              bash: 'kubectl apply -f manifests/pod.yaml',
              powershell: 'kubectl apply -f .\\manifests\\pod.yaml',
            },
          },
        ],
        codeBlocks: [
          {
            language: 'yaml',
            caption: 'Expected Pod status excerpt',
            code: 'status:\n  phase: Running',
          },
        ],
        expectedOutput: 'The Pod transitions to Running within 15 seconds.',
        verificationCommands: [
          {
            command: 'kubectl get pod demo',
            platform: 'any',
            description: 'Check Pod readiness locally.',
          },
        ],
        hints: ['Ensure your local cluster context is active.'],
        validationChecklist: ['Pod shows 1/1 Running'],
      },
      {
        id: 'task-2',
        title: 'Inspect Pod logs',
        instructions: 'Fetch logs from the running container.',
        commands: [
          {
            command: 'kubectl logs demo',
            platform: 'any',
            description: 'Streams container stdout.',
          },
        ],
        hints: [],
        validationChecklist: ['Startup log lines appear'],
      },
    ],
    troubleshooting: [
      {
        id: 'err-image-pull',
        symptom: 'Pod stays in ImagePullBackOff',
        likelyCause: 'Image tag typo or missing internet connectivity.',
        diagnosticSteps: ['Inspect Pod events', 'Verify the image tag'],
        diagnosticCommand: 'kubectl describe pod demo',
        resolution: 'Fix the image name in manifests/pod.yaml and re-apply.',
      },
    ],
    cleanupWarning: 'Running cleanup removes the demo Pod from your active cluster context.',
    cleanupSteps: [
      {
        description: 'Delete the demo Pod',
        command: 'kubectl delete pod demo',
        platform: 'any',
        effect: 'Removes pod/demo from the default namespace.',
        destructive: true,
      },
    ],
  };

  it('renders command description, platform badge, working directory, shell variants, expected output, and copy button', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const lab = makeLab('rich-lab-1', richContent);
    render(<HandsOnLabView lab={lab} content={richContent} />);

    // Command description, platform, working directory, command-level and task-level expected output
    expect(screen.getByText('Creates or updates the demo Pod declaratively.')).toBeInTheDocument();
    expect(screen.getByText('./lab-workspace')).toBeInTheDocument();
    expect(screen.getAllByText('Bash / macOS / Linux').length).toBeGreaterThan(0);
    expect(screen.getByText('pod/demo created')).toBeInTheDocument();
    expect(screen.getByText('The Pod transitions to Running within 15 seconds.')).toBeInTheDocument();
    expect(screen.getByText('Verify on your machine')).toBeInTheDocument();

    // Switch shell variant to PowerShell and copy
    const shellGroup = screen.getByRole('group', { name: 'Shell variant' });
    await user.click(within(shellGroup).getByRole('button', { name: 'PowerShell' }));
    const step1 = screen.getByRole('region', { name: 'Step 1: Apply the manifest' });
    const copyButtons = within(step1).getAllByRole('button', { name: 'Copy code' });
    // Copy button index 1 corresponds to the first command block (after starter/codeBlock snippet)
    await user.click(copyButtons[1]!);
    expect(writeText).toHaveBeenCalledWith('kubectl apply -f .\\manifests\\pod.yaml');
  });

  it('renders structured troubleshooting and destructive cleanup warning cleanly', () => {
    const lab = makeLab('rich-lab-2', richContent);
    render(<HandsOnLabView lab={lab} content={richContent} />);

    const troubleshooting = screen.getByRole('region', { name: 'Troubleshooting' });
    expect(within(troubleshooting).getByText('Pod stays in ImagePullBackOff')).toBeInTheDocument();
    expect(within(troubleshooting).getByText(/Image tag typo/)).toBeInTheDocument();
    expect(within(troubleshooting).getByText(/Fix the image name/)).toBeInTheDocument();

    const cleanup = screen.getByRole('region', { name: 'Cleanup' });
    expect(within(cleanup).getByText(/Caution — destructive cleanup/)).toBeInTheDocument();
    expect(within(cleanup).getByText('Deletes resources')).toBeInTheDocument();
    expect(within(cleanup).getByText('Delete the demo Pod')).toBeInTheDocument();
  });

  it('enforces multi-task self-completed semantics without premature completion or verified claims', async () => {
    const user = userEvent.setup();
    const lab = makeLab('rich-lab-progress', richContent);
    render(<HandsOnLabView lab={lab} content={richContent} />);

    expect(screen.getByText('0 of 2 tasks self-completed')).toBeInTheDocument();

    const completeCheckboxes = screen.getAllByLabelText('Mark task complete (self-reported)');
    expect(completeCheckboxes).toHaveLength(2);

    // Completing Task 1 alone must keep the lab in-progress (regression guard)
    await user.click(completeCheckboxes[0]!);
    expect(screen.getByText('1 of 2 tasks self-completed')).toBeInTheDocument();
    expect(useProgressStore.getState().labs['rich-lab-progress']?.status).toBe('in-progress');

    // Completing Task 2 transitions the lab to self-completed (never "verified")
    await user.click(completeCheckboxes[1]!);
    expect(screen.getByText('2 of 2 tasks self-completed')).toBeInTheDocument();
    expect(useProgressStore.getState().labs['rich-lab-progress']?.status).toBe('self-completed');
    expect(screen.getByText('Self-completed (self-reported)')).toBeInTheDocument();
    expect(screen.queryByText(/automatically verified\.$/i)).not.toBeInTheDocument();
  });
});
