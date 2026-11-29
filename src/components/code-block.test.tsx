import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CodeBlock } from './code-block';

describe('CodeBlock', () => {
  it('renders read-only syntax-highlighted YAML with language label, caption, and line numbers', () => {
    render(
      <CodeBlock
        code={`apiVersion: v1\nkind: Pod # comment`}
        language="yaml"
        caption="Basic Pod header"
        showLineNumbers
      />,
    );

    expect(screen.getByText('YAML')).toBeInTheDocument();
    expect(screen.getByText('Basic Pod header')).toBeInTheDocument();
    expect(screen.getByText('apiVersion')).toBeInTheDocument();
    expect(screen.getByText('# comment')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByText('Editable')).not.toBeInTheDocument();
  });

  it('copies code to clipboard and shows Copied feedback', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<CodeBlock code="kubectl get pods" language="shell" />);
    await user.click(screen.getByRole('button', { name: 'Copy code' }));

    expect(writeText).toHaveBeenCalledWith('kubectl get pods');
    expect(screen.getByText('Copied')).toBeInTheDocument();
  });

  it('supports editable mode preserving input and inserting 2 spaces on Tab', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <CodeBlock
        code="kind: Pod"
        language="yaml"
        editable
        showLineNumbers
        ariaLabel="Pod YAML editor"
        onChange={handleChange}
      />,
    );

    expect(screen.getByText('Editable')).toBeInTheDocument();
    const textarea = screen.getByRole('textbox', { name: 'Pod YAML editor' }) as HTMLTextAreaElement;
    expect(textarea.value).toBe('kind: Pod');

    await user.click(textarea);
    textarea.setSelectionRange(0, 0);
    await user.keyboard('{Tab}');
    expect(handleChange).toHaveBeenCalledWith('  kind: Pod');
  });
});
