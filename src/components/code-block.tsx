import { useState, type KeyboardEvent } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '../lib/utils';
import {
  formatLanguageLabel,
  tokenizeCode,
  type CodeTokenKind,
} from './code-block-tokenizer';

const tokenColorClass: Record<CodeTokenKind, string> = {
  plain: 'text-text',
  comment: 'italic text-text-muted',
  key: 'font-medium text-accent',
  string: 'text-success',
  number: 'text-warning',
  keyword: 'font-medium text-warning',
  flag: 'text-info',
  punctuation: 'text-text-secondary',
};

export interface CodeBlockProps {
  code: string;
  language?: string;
  caption?: string;
  showLineNumbers?: boolean;
  editable?: boolean;
  disabled?: boolean;
  onChange?: (nextCode: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  minRows?: number;
  className?: string;
}

/** Shared code display and lightweight accessible editor.
 *  - Read-only mode renders deterministic, zero-dependency syntax highlighting
 *    using the platform's theme tokens (never appearing editable).
 *  - Editable mode renders a native accessible `<textarea>` with optional line
 *    numbers and 2-space Tab indentation (without trapping Escape/Shift+Tab). */
export function CodeBlock({
  code,
  language,
  caption,
  showLineNumbers = false,
  editable = false,
  disabled = false,
  onChange,
  ariaLabel,
  placeholder,
  minRows = 8,
  className,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const label = formatLanguageLabel(language);
  const lines = code.split('\n');
  const lineCount = Math.max(lines.length, editable ? minRows : 1);

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Clipboard API may be unavailable in restricted contexts; fail quietly.
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Tab' && !event.shiftKey && !disabled && onChange) {
      event.preventDefault();
      const target = event.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${code.slice(0, start)}  ${code.slice(end)}`;
      onChange(next);
      window.requestAnimationFrame(() => {
        target.selectionStart = start + 2;
        target.selectionEnd = start + 2;
      });
    }
  }

  const tokenizedLines = editable ? null : tokenizeCode(code, language);

  return (
    <figure className={cn('overflow-hidden rounded-lg border border-border bg-surface', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-bg-subtle px-3 py-1.5">
        <div className="flex items-center gap-2 text-[11px] font-medium tracking-wider text-text-muted">
          <span>{label}</span>
          {editable && (
            <span className="rounded border border-border px-1.5 py-0.5 text-[10px] font-medium uppercase text-text-secondary">
              Editable
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Copied code to clipboard' : 'Copy code'}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-text-secondary transition-colors hover:bg-bg-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {copied ? (
            <>
              <Check aria-hidden className="size-3 text-success" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy aria-hidden className="size-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {editable ? (
        <div className="flex bg-surface">
          {showLineNumbers && (
            <div
              aria-hidden
              className="select-none border-r border-border-subtle bg-bg-subtle/60 px-2.5 py-3 text-right font-mono text-[12px] leading-6 text-text-muted"
            >
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
          )}
          <textarea
            value={code}
            onChange={(e) => onChange?.(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            rows={Math.max(minRows, Math.min(24, lines.length + 1))}
            placeholder={placeholder}
            aria-label={ariaLabel ?? `${label} editor`}
            className="w-full min-w-0 resize-y bg-transparent p-3 font-mono text-[12.5px] leading-6 text-text placeholder:text-text-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>
      ) : (
        <pre className="overflow-x-auto bg-bg-subtle/40 p-3 font-mono text-[12.5px] leading-6 text-text">
          <code>
            {tokenizedLines!.map((lineTokens, lineIdx) => (
              <span key={lineIdx} className="block whitespace-pre">
                {showLineNumbers && (
                  <span
                    aria-hidden
                    className="mr-4 inline-block w-6 select-none text-right text-[11.5px] text-text-muted"
                  >
                    {lineIdx + 1}
                  </span>
                )}
                {lineTokens.map((token, tokIdx) => (
                  <span key={tokIdx} className={tokenColorClass[token.kind]}>
                    {token.text}
                  </span>
                ))}
              </span>
            ))}
          </code>
        </pre>
      )}

      {caption && (
        <figcaption className="border-t border-border-subtle bg-bg-subtle/40 px-3 py-1.5 text-[12px] text-text-muted">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
