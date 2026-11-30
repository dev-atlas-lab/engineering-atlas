import { Link, useParams } from 'react-router';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  FlaskConical,
  Info,
  Lock,
  Play,
  Route,
  Sparkles,
} from 'lucide-react';
import { findDomain, findConceptLocation } from '../content/registry';
import { findLearningPath } from '../content/paths';
import { computePathProgress, type PathStepState, type StepUnitState } from '../content/path-progress';
import { useProgressStore } from '../stores/progress-store';
import { NotFound } from './not-found';
import { cn } from '../lib/utils';

function StepStatusBadge({
  status,
  executable,
}: {
  status: StepUnitState;
  executable: boolean;
}) {
  if (!executable) {
    return (
      <span
        data-testid="status-planned"
        className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-bg-subtle px-2.5 py-0.5 text-[11px] font-medium text-text-muted"
      >
        Planned
      </span>
    );
  }

  switch (status) {
    case 'completed':
      return (
        <span
          data-testid="status-completed"
          className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
        >
          <CheckCircle2 aria-hidden className="size-3" />
          Completed
        </span>
      );
    case 'in-progress':
      return (
        <span
          data-testid="status-in-progress"
          className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[11px] font-medium text-accent"
        >
          <Play aria-hidden className="size-3 fill-accent" />
          In Progress
        </span>
      );
    case 'locked':
      return (
        <span
          data-testid="status-locked"
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-bg-subtle px-2.5 py-0.5 text-[11px] font-medium text-text-muted"
        >
          <Lock aria-hidden className="size-3" />
          Locked
        </span>
      );
    case 'available':
    default:
      return (
        <span
          data-testid="status-available"
          className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-[11px] font-medium text-text-secondary"
        >
          <Compass aria-hidden className="size-3" />
          Available
        </span>
      );
  }
}

function NextRecommendedStepBanner({
  summary,
}: {
  summary: ReturnType<typeof computePathProgress>;
}) {
  if (summary.isCompleted) {
    return (
      <div
        data-testid="path-completed-banner"
        className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 shadow-xs"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 aria-hidden className="mt-1 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <h2 className="text-[16px] font-semibold text-text">Path Completed!</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">
              You have completed all {summary.executableSteps} executable units in this learning path. All core hands-on labs and simulations have been mastered.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const nextStep = summary.nextRecommendedStep;
  if (!nextStep) return null;

  const { stepState, rationale } = nextStep;
  const isResume = rationale.reason === 'in-progress';

  return (
    <div
      data-testid="next-recommended-step-card"
      className="rounded-xl border border-border bg-surface p-5 shadow-xs transition-colors hover:border-accent/40"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-text-muted">
              {isResume ? (
                <>
                  <Play aria-hidden className="size-3 fill-accent text-accent" />
                  <span>Resume In-Progress Step</span>
                </>
              ) : (
                <>
                  <Sparkles aria-hidden className="size-3 text-accent" />
                  <span>Next Recommended Step</span>
                </>
              )}
            </span>
            <StepStatusBadge status={stepState.status} executable={stepState.executable} />
          </div>

          <h3 className="text-[17px] font-semibold text-text">
            {stepState.step.title}
          </h3>

          <p className="text-[13px] leading-relaxed text-text-secondary">
            {rationale.detail}
          </p>

          {stepState.prerequisites.length > 0 && (
            <div className="pt-1 text-[12px] text-text-muted">
              <span className="font-medium text-text-secondary">Dependencies: </span>
              {stepState.prerequisites.map((p) => (
                <span
                  key={p.id}
                  className={cn(
                    'mr-2 inline-flex items-center gap-1',
                    p.met ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400',
                  )}
                >
                  {p.met ? '✓' : '○'} {p.title}
                </span>
              ))}
            </div>
          )}
        </div>

        <Link
          to={stepState.targetUrl}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-[13px] font-medium text-accent-text shadow-xs transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span>{isResume ? 'Resume Unit' : 'Start Unit'}</span>
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </div>
  );
}

function StepCard({
  stepState,
  moduleIndex,
  stepIndex,
}: {
  stepState: PathStepState;
  moduleIndex: number;
  stepIndex: number;
}) {
  const { step, resolved, status, executable, isLocked, targetUrl } = stepState;
  const isSelfPrereqBlocked = isLocked;

  return (
    <li
      data-testid={`step-card-${step.id}`}
      className={cn(
        'rounded-lg border p-4 transition-colors',
        isLocked
          ? 'border-border-subtle bg-bg-subtle/40'
          : 'border-border bg-surface hover:border-accent/30',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-medium text-text-muted">
              {moduleIndex + 1}.{stepIndex + 1}
            </span>

            {isLocked ? (
              <span className="text-[14px] font-medium text-text-muted">
                {step.title}
              </span>
            ) : (
              <Link
                to={targetUrl}
                className="text-[14px] font-medium text-text hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {step.title}
              </Link>
            )}

            <StepStatusBadge status={status} executable={executable} />
          </div>

          {step.summary && (
            <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">
              {step.summary}
            </p>
          )}

          {stepState.prerequisites.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
              <span className="text-text-muted">Prerequisites:</span>
              {stepState.prerequisites.map((prereq) => {
                if (prereq.met) {
                  return (
                    <span
                      key={prereq.id}
                      className="inline-flex items-center gap-1 rounded bg-bg-subtle px-1.5 py-0.5 text-text-secondary"
                    >
                      <CheckCircle2 aria-hidden className="size-3 text-emerald-600 dark:text-emerald-400" />
                      {prereq.title}
                    </span>
                  );
                }

                if (prereq.path) {
                  return (
                    <Link
                      key={prereq.id}
                      to={prereq.path}
                      className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-medium text-amber-700 hover:underline dark:text-amber-400"
                    >
                      <Lock aria-hidden className="size-3" />
                      {prereq.title} (Incomplete)
                    </Link>
                  );
                }

                return (
                  <span
                    key={prereq.id}
                    className="inline-flex items-center gap-1 rounded border border-border-subtle bg-bg-subtle px-1.5 py-0.5 text-text-muted"
                  >
                    <Lock aria-hidden className="size-3" />
                    {prereq.title} (Pending)
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {isSelfPrereqBlocked ? (
          <span className="inline-flex items-center gap-1.5 text-[12px] text-text-muted">
            <Lock aria-hidden className="size-3" />
            Complete prerequisites above to unlock
          </span>
        ) : (
          <>
            {resolved.conceptLocation && (
              <Link
                to={targetUrl}
                className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium text-accent transition-colors hover:border-accent hover:bg-bg-subtle"
              >
                <BookOpen aria-hidden className="size-3" />
                <span>
                  {resolved.lesson ? resolved.lesson.title : resolved.conceptLocation.concept.title}
                </span>
                <ArrowRight aria-hidden className="size-3" />
              </Link>
            )}

            {resolved.lab && resolved.labPath && (
              <Link
                to={resolved.labPath}
                className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium text-text-secondary transition-colors hover:border-accent hover:bg-bg-subtle hover:text-accent"
              >
                <FlaskConical aria-hidden className="size-3" />
                <span>{resolved.lab.title}</span>
                <span className="text-[11px] text-text-muted">({resolved.lab.type})</span>
              </Link>
            )}
          </>
        )}
      </div>

      {stepState.plannedActivities.length > 0 && (
        <div className="mt-3 space-y-1.5 border-t border-border-subtle pt-2.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
            Planned Activities
          </div>
          {stepState.plannedActivities.map((planned) => (
            <div
              key={planned.id}
              data-testid="badge-planned-activity"
              className="flex items-start gap-2 rounded-md bg-bg-subtle px-2.5 py-1.5 text-[12px] text-text-muted"
            >
              <span className="shrink-0 rounded-full border border-border-subtle bg-surface px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
                Planned
              </span>
              <div className="min-w-0">
                <span className="font-medium text-text-secondary">{planned.title}</span>
                {planned.summary && (
                  <p className="mt-0.5 text-[11px] leading-relaxed text-text-muted">
                    {planned.summary}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </li>
  );
}

export default function LearningPathPage() {
  const { pathId } = useParams();
  const learningPath = pathId ? findLearningPath(pathId) : undefined;
  const progressState = useProgressStore((state) => state);

  if (!learningPath) return <NotFound />;

  const domain = findDomain(learningPath.domainId);
  const summary = computePathProgress(learningPath, progressState);

  return (
    <div className="max-w-3xl space-y-8">
      {/* Header & Hero Progress Summary */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-text-muted">
          <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 font-medium text-text-secondary">
            <Route aria-hidden className="size-3" />
            Learning Path
          </span>
          {domain && (
            <Link
              to={`/${domain.id}`}
              className="font-medium text-accent hover:text-accent-hover"
            >
              {domain.title}
            </Link>
          )}
          {learningPath.difficulty && (
            <span className="capitalize">&middot; {learningPath.difficulty}</span>
          )}
          {learningPath.estimatedDuration && (
            <span className="inline-flex items-center gap-1">
              &middot; <Clock aria-hidden className="size-3" />
              {learningPath.estimatedDuration}
            </span>
          )}
        </div>

        <div>
          <h1 className="text-2xl font-semibold text-text">{learningPath.title}</h1>
          <p className="mt-1 text-[15px] leading-relaxed text-text-secondary">
            {learningPath.description}
          </p>
        </div>

        {/* Aggregate Progress Card */}
        <div
          data-testid="hero-progress-section"
          className="rounded-xl border border-border bg-surface p-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="font-semibold text-text">
              {summary.completedSteps} of {summary.executableSteps} steps completed ({summary.percentComplete}%)
            </span>
            <div className="flex items-center gap-3 text-text-muted">
              {summary.inProgressSteps > 0 && (
                <span className="text-accent font-medium">
                  {summary.inProgressSteps} in progress
                </span>
              )}
              <span>{summary.executableSteps - summary.completedSteps} remaining</span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-valuenow={summary.percentComplete}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={`${summary.percentComplete}% complete, ${summary.completedSteps} of ${summary.executableSteps} steps completed`}
            className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-bg-subtle"
          >
            <div
              className="h-full bg-accent transition-all duration-300"
              style={{ width: `${summary.percentComplete}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-muted">
            <span>{learningPath.modules.length} modules</span>
            <span>{summary.executableSteps} executable labs</span>
            {summary.totalPlannedActivities > 0 && (
              <span>{summary.totalPlannedActivities} planned activities</span>
            )}
          </div>
        </div>
      </header>

      {/* Next Recommended Step Banner */}
      <NextRecommendedStepBanner summary={summary} />

      {/* Planned Activities Info */}
      {summary.plannedSteps > 0 && (
        <div className="flex items-start gap-3 rounded-lg border border-border bg-bg-subtle p-4 text-[13px] leading-relaxed text-text-secondary">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-text-muted" />
          <p>
            Steps 1–12 and Step 14 include <strong className="font-medium text-text">executable local cluster labs or simulations</strong>. Steps marked <strong className="font-medium text-text">Planned</strong> represent upcoming track modules scheduled for later slices and are excluded from the completion meter.
          </p>
        </div>
      )}

      {/* Path Objectives */}
      {learningPath.learningObjectives && learningPath.learningObjectives.length > 0 && (
        <section>
          <h2 className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Path Objectives
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] text-text-secondary">
            {learningPath.learningObjectives.map((objective) => (
              <li key={objective}>{objective}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Prerequisites */}
      {learningPath.prerequisites && learningPath.prerequisites.length > 0 && (
        <section>
          <h2 className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Track Prerequisites
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {learningPath.prerequisites.map((prereq) => {
              const displayTitle = prereq.replace(/^advisory[:\-_]\s*/i, '').trim();
              const loc = findConceptLocation(prereq);
              if (loc) {
                return (
                  <li key={prereq}>
                    <Link
                      to={loc.path}
                      className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-[13px] font-medium text-accent transition-colors hover:border-accent hover:bg-bg-subtle"
                    >
                      <BookOpen aria-hidden className="size-3.5" />
                      {loc.concept.title}
                    </Link>
                  </li>
                );
              }
              return (
                <li
                  key={prereq}
                  className="inline-flex items-center rounded-md border border-border-subtle bg-bg-subtle px-2.5 py-1 text-[13px] text-text-secondary"
                >
                  {displayTitle}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Module Breakdown */}
      <section aria-label="Learning path modules" className="space-y-6">
        {summary.modules.map((modProgress) => (
          <div key={modProgress.module.id} className="rounded-xl border border-border p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                  Module {modProgress.moduleIndex + 1}
                </div>
                <h2 className="mt-0.5 text-[17px] font-semibold text-text">
                  {modProgress.module.title}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">
                  {modProgress.module.description}
                </p>
              </div>

              {modProgress.executableSteps > 0 && (
                <span className="rounded-full border border-border px-2.5 py-0.5 text-[12px] font-medium text-text-secondary">
                  {modProgress.completedSteps} / {modProgress.executableSteps} completed
                </span>
              )}
            </div>

            <ol className="space-y-3">
              {modProgress.stepStates.map((stepState) => (
                <StepCard
                  key={stepState.step.id}
                  stepState={stepState}
                  moduleIndex={modProgress.moduleIndex}
                  stepIndex={stepState.stepIndex}
                />
              ))}
            </ol>
          </div>
        ))}
      </section>
    </div>
  );
}
