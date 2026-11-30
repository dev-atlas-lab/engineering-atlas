import { useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Download, HardDrive, Upload, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { exportProgressJson, importProgressJson } from '../../stores/progress-store';

interface ProgressPortabilityProps {
  className?: string;
}

export function ProgressPortability({ className }: ProgressPortabilityProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingJson, setPendingJson] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  function handleExport() {
    try {
      const jsonStr = exportProgressJson();
      const dateStr = new Date().toISOString().slice(0, 10);
      const filename = `engineering-atlas-progress-${dateStr}.json`;
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMessage({ type: 'success', text: `Exported ${filename} successfully.` });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: `Export failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setStatusMessage(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result;
      if (typeof text === 'string') {
        setPendingJson(text);
      }
    };
    reader.onerror = () => {
      setStatusMessage({ type: 'error', text: 'Failed to read selected file.' });
    };
    reader.readAsText(file);
    // Reset input so re-selecting same file fires change
    event.target.value = '';
  }

  function handleConfirmImport() {
    if (!pendingJson) return;

    const result = importProgressJson(pendingJson);
    if (result.success) {
      setStatusMessage({ type: 'success', text: 'Progress imported successfully!' });
    } else {
      setStatusMessage({
        type: 'error',
        text: `Failed to import progress: ${result.error ?? 'Unrecognised schema or invalid JSON'}`,
      });
    }
    setPendingJson(null);
  }

  function handleCancelImport() {
    setPendingJson(null);
  }

  return (
    <div
      data-testid="progress-portability"
      className={cn('rounded-xl border border-border bg-surface p-5 shadow-xs', className)}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-text-muted">
            <HardDrive className="size-3.5" />
            <span>Progress Portability</span>
          </div>
          <h3 className="mt-1 text-[15px] font-semibold text-text">Backup & Restore</h3>
          <p className="mt-0.5 text-[13px] text-text-secondary">
            Save a local snapshot of your learning progress or transfer it to another browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-[13px] font-medium text-text transition-colors hover:border-accent hover:bg-bg-subtle hover:text-accent"
          >
            <Download className="size-4" />
            <span>Export Progress</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-[13px] font-medium text-text transition-colors hover:border-accent hover:bg-bg-subtle hover:text-accent"
          >
            <Upload className="size-4" />
            <span>Import Progress</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            aria-label="Import progress JSON"
            onChange={handleFileSelect}
            className="hidden"
          />
        </div>
      </div>

      {pendingJson !== null && (
        <div
          role="alertdialog"
          aria-labelledby="confirm-overwrite-heading"
          className="mt-4 rounded-lg border border-warning/50 bg-warning/10 p-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" />
            <div className="min-w-0">
              <h4 id="confirm-overwrite-heading" className="text-sm font-semibold text-text">
                Confirm Overwrite
              </h4>
              <p className="mt-1 text-[13px] leading-relaxed text-text">
                Are you sure you want to overwrite your existing progress? This cannot be undone.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="rounded-md bg-warning px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:opacity-90"
                >
                  Confirm Overwrite
                </button>
                <button
                  type="button"
                  onClick={handleCancelImport}
                  className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text transition-colors hover:bg-bg-subtle"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className={cn(
            'mt-4 flex items-center justify-between rounded-lg p-3 text-[13px]',
            statusMessage.type === 'success'
              ? 'border border-success/30 bg-success/10 text-text'
              : 'border border-error/30 bg-error/10 text-text',
          )}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="size-4 shrink-0 text-success" />
            ) : (
              <AlertCircle className="size-4 shrink-0 text-error" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss message"
            className="text-text-muted hover:text-text"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
