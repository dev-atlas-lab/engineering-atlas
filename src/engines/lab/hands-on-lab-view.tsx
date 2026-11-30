import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  HelpCircle,
  Info,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  isLabCompleteStatus,
  resolveLabStatus,
  useProgressStore,
  type LabCompletionOptions,
  type LabProgressStatus,
} from '../../stores/progress-store';
import type {
  CommandBlock,
  CommandPlatform,
  HandsOnLab,
  LabCleanupStep,
  LabDefinition,
  LabTroubleshootingItem,
  StarterFile,
} from '../../content/types';
import { CodeBlock } from '../../components/code-block';
import { downloadTextFile, inferFileLanguage } from '../../lib/download-file';

interface HandsOnLabViewProps {
  lab: LabDefinition;
  content: HandsOnLab;
}

const platformLabel: Record<CommandPlatform, string> = {
  bash: 'Bash / macOS / Linux',
  powershell: 'PowerShell',
  any: 'Any shell',
};

const statusLabel: Record<LabProgressStatus, string> = {
  'not-started': 'Not started',
  'in-progress': 'In progress',
  blocked: 'Blocked / Needs review',
  'self-completed': 'Self-completed (self-reported)',
  completed: 'Self-completed (self-reported)',
};

function CommandBlockCard({ cmd }: { cmd: CommandBlock }) {
  const variantKeys = cmd.platformVariants
    ? (Object.keys(cmd.platformVariants) as CommandPlatform[]).filter(
        (key) => Boolean(cmd.platformVariants?.[key]),
      )
    : [];
  const defaultPlatform: CommandPlatform = cmd.platform ?? variantKeys[0] ?? 'any';
  const [selectedPlatform, setSelectedPlatform] = useState<CommandPlatform>(defaultPlatform);

  const activeCommand =
    (cmd.platformVariants && cmd.platformVariants[selectedPlatform]) || cmd.command;
  const displayedPlatform = variantKeys.length > 0 ? selectedPlatform : cmd.platform;

  return (
    <div className="space-y-1.5 rounded-md border border-border-subtle bg-bg-subtle/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] font-medium text-text">{cmd.description}</p>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-text-muted">
          {cmd.workingDirectory && (
            <span className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono">
              <FolderOpen aria-hidden className="size-3" />
              {cmd.workingDirectory}
            </span>
          )}
          {displayedPlatform && (
            <span
              data-command-platform={displayedPlatform}
              className="inline-flex items-center gap-1 rounded border border-border bg-surface px-1.5 py-0.5 font-medium text-text-secondary"
            >
              <Terminal aria-hidden className="size-3" />
              {platformLabel[displayedPlatform]}
            </span>
          )}
        </div>
      </div>

      {variantKeys.length > 1 && (
        <div role="group" aria-label="Shell variant" className="flex flex-wrap gap-1">
          {variantKeys.map((variant) => {
            const isSelected = variant === selectedPlatform;
            return (
              <button
                key={variant}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedPlatform(variant)}
                className={
                  isSelected
                    ? 'rounded border border-accent bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent'
                    : 'rounded border border-border px-2 py-0.5 text-[11px] text-text-secondary hover:bg-bg-subtle'
                }
              >
                {platformLabel[variant]}
              </button>
            );
          })}
        </div>
      )}

      <CodeBlock
        code={activeCommand}
        language={displayedPlatform === 'powershell' ? 'powershell' : 'shell'}
      />

      {cmd.expectedOutput && (
        <div className="rounded border border-border-subtle bg-surface px-2.5 py-2 text-[12px]">
          <span className="font-medium text-text-muted">Expected output: </span>
          <span className="whitespace-pre-line font-mono text-text-secondary">
            {cmd.expectedOutput}
          </span>
        </div>
      )}
    </div>
  );
}

function StarterFilesList({
  files,
  heading = 'Starter files',
}: {
  files: readonly StarterFile[];
  heading?: string;
}) {
  return (
    <section aria-label={heading} className="rounded-lg border border-border p-4">
      <h3 className="text-[13px] font-semibold text-text">{heading}</h3>
      <ul className="mt-3 space-y-4">
        {files.map((file) => {
          const lang = file.language ?? inferFileLanguage(file.filename);
          return (
            <li key={file.filename} className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <div className="min-w-0 text-text-secondary">
                  <span className="font-mono font-medium text-text">{file.filename}</span>
                  {file.description && <span> — {file.description}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => downloadTextFile(file.filename, file.content)}
                  aria-label={`Download ${file.filename}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium text-text-secondary transition-colors hover:border-accent hover:bg-bg-subtle hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <Download aria-hidden className="size-3.5" />
                  <span>Download</span>
                </button>
              </div>
              <CodeBlock code={file.content} language={lang} showLineNumbers />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TroubleshootingList({
  items,
  heading = 'Troubleshooting',
}: {
  items: readonly LabTroubleshootingItem[];
  heading?: string;
}) {
  return (
    <section aria-label={heading} className="rounded-lg border border-border p-4">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-text">
        <Wrench aria-hidden className="size-4 text-text-muted" />
        {heading}
      </h3>
      <div className="mt-3 space-y-2.5">
        {items.map((item) => (
          <details
            key={item.id}
            className="rounded-md border border-border-subtle bg-bg-subtle/30 p-3 text-[13px]"
          >
            <summary className="cursor-pointer font-medium text-text">
              {item.symptom}
            </summary>
            <div className="mt-2.5 space-y-2 border-t border-border-subtle pt-2.5 text-text-secondary">
              <p>
                <span className="font-medium text-text">Likely cause: </span>
                {item.likelyCause}
              </p>
              {item.diagnosticSteps && item.diagnosticSteps.length > 0 && (
                <div>
                  <span className="font-medium text-text">Diagnostic steps:</span>
                  <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[12.5px]">
                    {item.diagnosticSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
              {item.diagnosticCommand && (
                <CodeBlock
                  code={item.diagnosticCommand}
                  language="shell"
                  caption="Diagnostic command (run locally)"
                />
              )}
              <p>
                <span className="font-medium text-text">Resolution: </span>
                {item.resolution}
              </p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

function CleanupSection({
  instructions,
  steps,
  warning,
  heading = 'Cleanup',
}: {
  instructions?: string;
  steps?: readonly LabCleanupStep[];
  warning?: string;
  heading?: string;
}) {
  const hasDestructive = Boolean(warning) || Boolean(steps?.some((s) => s.destructive));

  return (
    <section
      aria-label={heading}
      className={
        hasDestructive
          ? 'space-y-3 rounded-lg border border-warning/50 bg-warning/5 p-4'
          : 'space-y-3 rounded-lg border border-border-subtle bg-bg-subtle/50 p-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-text">
          <Trash2 aria-hidden className="size-4 text-text-muted" />
          {heading}
        </h3>
        <span className="text-[11px] font-medium uppercase tracking-wide text-text-muted">
          Run locally when finished
        </span>
      </div>

      {hasDestructive && (
        <div
          role="note"
          className="flex items-start gap-2 rounded-md border border-warning/40 bg-surface px-3 py-2 text-[12.5px] text-text-secondary"
        >
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <p>
            <strong className="font-medium text-text">Caution — destructive cleanup: </strong>
            {warning ??
              'One or more cleanup commands below delete local resources or data. Review every command carefully before running it on your machine.'}
          </p>
        </div>
      )}

      {instructions && (
        <p className="text-[13px] leading-relaxed text-text-secondary">{instructions}</p>
      )}

      {steps && steps.length > 0 && (
        <div className="space-y-2.5">
          {steps.map((step) => (
            <div
              key={`${step.description}-${step.command}`}
              className="space-y-1.5 rounded-md border border-border-subtle bg-surface p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12.5px] font-medium text-text">{step.description}</p>
                <div className="flex items-center gap-1.5">
                  {step.destructive && (
                    <span className="rounded border border-warning/50 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium uppercase text-warning">
                      Deletes resources
                    </span>
                  )}
                  {step.platform && (
                    <span className="rounded border border-border px-1.5 py-0.5 text-[11px] text-text-secondary">
                      {platformLabel[step.platform]}
                    </span>
                  )}
                </div>
              </div>
              <CodeBlock
                code={step.command}
                language={step.platform === 'powershell' ? 'powershell' : 'shell'}
              />
              {step.effect && (
                <p className="text-[12px] text-text-muted">
                  <span className="font-medium text-text-secondary">Effect: </span>
                  {step.effect}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Per docs/LAB_ENGINE.md and ADR-010: the platform never executes commands
 *  and never claims to have verified a local lab result — every completion
 *  checkbox is explicitly self-reported (`self-completed`). */
export function HandsOnLabView({ lab, content }: HandsOnLabViewProps) {
  const loaded = useProgressStore((s) => s.loaded);
  const labProgress = useProgressStore((s) => s.labs[lab.id]);
  const setChecklistItem = useProgressStore((s) => s.setLabChecklistItem);
  const setVerificationChecklistItem = useProgressStore((s) => s.setLabVerificationChecklistItem);
  const setTaskCompleted = useProgressStore((s) => s.setLabTaskCompleted);
  const setLabBlocked = useProgressStore((s) => s.setLabBlocked);
  const resetLabProgress = useProgressStore((s) => s.resetLabProgress);
  const reconcileLabProgress = useProgressStore((s) => s.reconcileLabProgress);
  const setLastVisited = useProgressStore((s) => s.setLastVisited);

  const [showResetConfirm, setShowResetConfirm] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setLastVisited({
        path: window.location.pathname,
        kind: 'lab',
        title: lab.title,
      });
    }
  }, [lab.id, lab.title, setLastVisited]);

  const taskIds = content.tasks.map((t) => t.id);
  const taskIdsKey = taskIds.join('\0');
  const completionOptions: LabCompletionOptions = {
    totalTasks: taskIds.length,
    taskIds,
    completionStatus: 'self-completed',
  };

  useEffect(() => {
    const authoritativeIds = taskIdsKey ? taskIdsKey.split('\0') : [];
    reconcileLabProgress(lab.id, {
      totalTasks: authoritativeIds.length,
      taskIds: authoritativeIds,
      completionStatus: 'self-completed',
    });
  }, [lab.id, taskIdsKey, loaded, reconcileLabProgress]);

  const taskProgressMap = labProgress?.taskProgress ?? {};
  const completedCount = content.tasks.filter(
    (task) => taskProgressMap[task.id]?.completed === true,
  ).length;
  const derivedStatus = resolveLabStatus(labProgress, completionOptions);
  const isLabDone = isLabCompleteStatus(derivedStatus);
  const isBlocked = derivedStatus === 'blocked';

  const hasCleanup =
    Boolean(content.cleanupInstructions) ||
    Boolean(content.cleanupSteps && content.cleanupSteps.length > 0);

  return (
    <div className="space-y-5">
      {/* Honesty boundary & self-reported progress summary */}
      <div className="space-y-3 rounded-lg border border-border bg-bg-subtle/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[13px] font-medium text-text">
            <CheckCircle2
              aria-hidden
              className={
                isLabDone
                  ? 'size-4 text-success'
                  : isBlocked
                    ? 'size-4 text-warning'
                    : 'size-4 text-text-muted'
              }
            />
            <span>
              {completedCount} of {content.tasks.length} tasks self-completed
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLabBlocked(lab.id, !isBlocked, completionOptions)}
              aria-pressed={isBlocked}
              className={cn(
                'rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors',
                isBlocked
                  ? 'border-warning/50 bg-warning/10 text-warning hover:bg-warning/20'
                  : 'border-border bg-surface text-text-secondary hover:bg-bg-subtle hover:text-text',
              )}
            >
              {isBlocked ? 'Unmark Blocked / Need Review' : 'Mark as Blocked / Need Review'}
            </button>

            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="rounded-md border border-border bg-surface px-2.5 py-1 text-[12px] font-medium text-text-secondary transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger"
            >
              Reset Lab Progress
            </button>

            <span
              data-lab-status={derivedStatus}
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                isBlocked
                  ? 'border-warning/50 bg-warning/10 text-warning'
                  : 'border-border bg-surface text-text-secondary',
              )}
            >
              {statusLabel[derivedStatus]}
            </span>
          </div>
        </div>

        <p className="flex items-start gap-2 text-[12px] leading-relaxed text-text-muted">
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Self-reported — not automatically verified. Run every command on your own machine and
            confirm your actual output matches what&apos;s described below.
          </span>
        </p>
      </div>

      {/* Accessible Reset Lab Confirmation Dialog */}
      {showResetConfirm && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          aria-describedby="reset-dialog-desc"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-lg border border-border bg-surface p-5 shadow-lg">
            <h3 id="reset-dialog-title" className="text-base font-semibold text-text">
              Reset Lab Progress
            </h3>
            <p id="reset-dialog-desc" className="text-[13px] leading-relaxed text-text-secondary">
              Are you sure you want to reset all tasks and checklist items for this lab?
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="rounded-md border border-border bg-surface px-3 py-1.5 text-[13px] font-medium text-text-secondary hover:bg-bg-subtle hover:text-text"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  resetLabProgress(lab.id);
                  setShowResetConfirm(false);
                }}
                className="rounded-md border border-danger bg-danger px-3 py-1.5 text-[13px] font-medium text-white hover:bg-danger/90"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Environment requirements */}
      {content.environment.length > 0 && (
        <section aria-label="Environment requirements" className="rounded-lg border border-border p-4">
          <h3 className="text-[13px] font-semibold text-text">Environment</h3>
          <ul className="mt-3 space-y-3">
            {content.environment.map((env) => (
              <li key={env.tool} className="space-y-1.5 text-[13px] text-text-secondary">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-medium text-text">{env.tool}</span>
                    {env.version ? ` (${env.version})` : ''}
                  </div>
                  <a
                    href={env.installUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:text-accent-hover"
                  >
                    <span>Install guide</span>
                    <ExternalLink aria-hidden className="size-3" />
                  </a>
                </div>
                <CodeBlock code={env.verifyCommand} language="shell" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Lab-level starter files */}
      {content.starterFiles && content.starterFiles.length > 0 && (
        <StarterFilesList files={content.starterFiles} heading="Starter files" />
      )}

      {/* Ordered tasks */}
      {content.tasks.length === 0 ? (
        <div className="rounded-lg border border-border-subtle bg-bg-subtle/40 p-4 text-[13px] text-text-muted">
          This local lab does not list any executable tasks yet.
        </div>
      ) : (
        <div className="space-y-4">
          {content.tasks.map((task, index) => {
            const taskProgress = taskProgressMap[task.id];
            const isCompleted = taskProgress?.completed ?? false;
            return (
              <section
                key={task.id}
                aria-label={`Step ${index + 1}: ${task.title}`}
                className="space-y-3.5 rounded-lg border border-border bg-surface p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                      Step {index + 1} of {content.tasks.length}
                    </div>
                    <h3 className="text-[15px] font-semibold text-text">{task.title}</h3>
                  </div>
                  {isCompleted && (
                    <span className="rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success">
                      Self-completed
                    </span>
                  )}
                </div>

                <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-text-secondary">
                  {task.instructions}
                </p>

                {task.starterFiles && task.starterFiles.length > 0 && (
                  <StarterFilesList files={task.starterFiles} heading="Task starter files" />
                )}

                {task.codeBlocks && task.codeBlocks.length > 0 && (
                  <div className="space-y-2.5">
                    {task.codeBlocks.map((snippet, snippetIdx) => (
                      <CodeBlock
                        key={`${task.id}-snippet-${snippetIdx}`}
                        code={snippet.code}
                        language={snippet.language}
                        caption={snippet.caption}
                        showLineNumbers
                      />
                    ))}
                  </div>
                )}

                {task.commands && task.commands.length > 0 && (
                  <div className="space-y-2.5">
                    {task.commands.map((cmd) => (
                      <CommandBlockCard key={`${cmd.description}-${cmd.command}`} cmd={cmd} />
                    ))}
                  </div>
                )}

                {task.expectedOutput && (
                  <div className="rounded-md border border-info/30 bg-info/5 p-3 text-[13px]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-info">
                      Expected result
                    </div>
                    <p className="mt-1 whitespace-pre-line text-text-secondary">
                      {task.expectedOutput}
                    </p>
                  </div>
                )}

                {task.verificationCommands && task.verificationCommands.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[12px] font-semibold uppercase tracking-wider text-text-muted">
                      Verify on your machine
                    </div>
                    {task.verificationCommands.map((cmd) => (
                      <CommandBlockCard
                        key={`verify-${cmd.description}-${cmd.command}`}
                        cmd={cmd}
                      />
                    ))}
                  </div>
                )}

                {task.validationChecklist.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[12px] font-medium text-text-muted">
                      Self-check checklist
                    </div>
                    <ul className="space-y-1.5">
                      {task.validationChecklist.map((item) => {
                        const checked = taskProgress?.checklist[item] ?? false;
                        return (
                          <li key={item}>
                            <label className="flex cursor-pointer items-start gap-2 text-[13px]">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setChecklistItem(
                                    lab.id,
                                    task.id,
                                    item,
                                    e.target.checked,
                                    completionOptions,
                                  )
                                }
                                className="mt-0.5"
                              />
                              <span className={checked ? 'text-text' : 'text-text-secondary'}>
                                {item}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {((task as { verificationChecklist?: string[] }).verificationChecklist ?? []).length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[12px] font-medium text-text-muted">
                      Verification checklist
                    </div>
                    <ul className="space-y-1.5">
                      {((task as { verificationChecklist?: string[] }).verificationChecklist ?? []).map((item) => {
                        const checked = taskProgress?.verificationChecked?.[item] ?? false;
                        return (
                          <li key={item}>
                            <label className="flex cursor-pointer items-start gap-2 text-[13px]">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setVerificationChecklistItem(
                                    lab.id,
                                    task.id,
                                    item,
                                    e.target.checked,
                                    completionOptions,
                                  )
                                }
                                className="mt-0.5"
                              />
                              <span className={checked ? 'text-text' : 'text-text-secondary'}>
                                {item}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {task.hints.length > 0 && (
                  <details className="rounded-md border border-border-subtle bg-bg-subtle/30 px-3 py-2 text-[13px] text-text-secondary">
                    <summary className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-text">
                      <HelpCircle aria-hidden className="size-3.5 text-text-muted" />
                      Hints ({task.hints.length})
                    </summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {task.hints.map((hint) => (
                        <li key={hint}>{hint}</li>
                      ))}
                    </ul>
                  </details>
                )}

                {task.troubleshooting && task.troubleshooting.length > 0 && (
                  <TroubleshootingList
                    items={task.troubleshooting}
                    heading="Task troubleshooting"
                  />
                )}

                {task.cleanupSteps && task.cleanupSteps.length > 0 && (
                  <CleanupSection steps={task.cleanupSteps} heading="Task cleanup" />
                )}

                <div className="border-t border-border-subtle pt-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-text">
                    <input
                      type="checkbox"
                      checked={isCompleted}
                      onChange={(e) =>
                        setTaskCompleted(lab.id, task.id, e.target.checked, completionOptions)
                      }
                    />
                    Mark task complete (self-reported)
                  </label>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Lab-level structured troubleshooting */}
      {content.troubleshooting && content.troubleshooting.length > 0 && (
        <TroubleshootingList items={content.troubleshooting} heading="Troubleshooting" />
      )}

      {/* Lab-level cleanup */}
      {hasCleanup && (
        <CleanupSection
          instructions={content.cleanupInstructions}
          steps={content.cleanupSteps}
          warning={content.cleanupWarning}
          heading="Cleanup"
        />
      )}
    </div>
  );
}
