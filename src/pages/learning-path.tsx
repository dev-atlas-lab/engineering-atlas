import { Link, useParams } from 'react-router';
import { ArrowRight, BookOpen, Clock, FlaskConical, Info, Route } from 'lucide-react';
import { findDomain, findConceptLocation, findLabLocation } from '../content/registry';
import { findLearningPath, resolvePathStep } from '../content/paths';
import { NotFound } from './not-found';

export default function LearningPathPage() {
  const { pathId } = useParams();
  const learningPath = pathId ? findLearningPath(pathId) : undefined;

  if (!learningPath) return <NotFound />;

  const domain = findDomain(learningPath.domainId);
  const totalSteps = learningPath.modules.reduce((sum, mod) => sum + mod.steps.length, 0);
  const totalPlannedActivities = learningPath.modules.reduce(
    (sum, mod) => sum + mod.steps.reduce((stepSum, step) => stepSum + (step.plannedActivities?.length ?? 0), 0),
    0,
  );

  return (
    <div className="max-w-3xl space-y-8">
      <header className="space-y-3">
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
            <span className="capitalize">· {learningPath.difficulty}</span>
          )}
          {learningPath.estimatedDuration && (
            <span className="inline-flex items-center gap-1">
              · <Clock aria-hidden className="size-3" />
              {learningPath.estimatedDuration}
            </span>
          )}
        </div>

        <h1 className="text-2xl font-semibold text-text">{learningPath.title}</h1>
        <p className="text-[15px] leading-relaxed text-text-secondary">{learningPath.description}</p>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-text-muted">
          <span>{learningPath.modules.length} modules</span>
          <span>{totalSteps} concept steps</span>
          {totalPlannedActivities > 0 && (
            <span>{totalPlannedActivities} planned hands-on activities</span>
          )}
        </div>
      </header>

      {totalPlannedActivities > 0 && (
        <div className="flex items-start gap-3 rounded-lg border border-border bg-bg-subtle p-4 text-[13px] leading-relaxed text-text-secondary">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-text-muted" />
          <p>
            Concept lessons and interactive simulations linked below are{' '}
            <strong className="font-medium text-text">available today</strong>. Entries marked{' '}
            <strong className="font-medium text-text">Planned</strong> show the upcoming local labs
            and practice drills scheduled for later slices and are not yet executable.
          </p>
        </div>
      )}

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

      {learningPath.prerequisites && learningPath.prerequisites.length > 0 && (
        <section>
          <h2 className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Prerequisites
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {learningPath.prerequisites.map((prereq) => {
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
                  {prereq}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-label="Learning path modules" className="space-y-6">
        {learningPath.modules.map((mod, moduleIndex) => (
          <div key={mod.id} className="rounded-lg border border-border p-5">
            <div className="mb-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                Module {moduleIndex + 1}
              </div>
              <h2 className="mt-0.5 text-[17px] font-semibold text-text">{mod.title}</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">{mod.description}</p>
            </div>

            <ol className="space-y-3">
              {mod.steps.map((step, stepIndex) => {
                const resolved = resolvePathStep(step);
                const primaryPath = resolved.lessonPath ?? resolved.conceptLocation?.path;

                return (
                  <li
                    key={step.id}
                    className="rounded-md border border-border-subtle bg-surface p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[12px] font-medium text-text-muted">
                            {moduleIndex + 1}.{stepIndex + 1}
                          </span>
                          {primaryPath ? (
                            <Link
                              to={primaryPath}
                              className="text-[14px] font-medium text-text hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                              {step.title}
                            </Link>
                          ) : (
                            <span className="text-[14px] font-medium text-text-muted">
                              {step.title}
                            </span>
                          )}
                          <span
                            data-availability={resolved.available ? 'available' : 'planned'}
                            className={
                              resolved.available
                                ? 'rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-text-secondary'
                                : 'rounded-full border border-border-subtle bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-muted'
                            }
                          >
                            {resolved.available ? 'Available concept' : 'Unavailable'}
                          </span>
                        </div>

                        {step.summary && (
                          <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">
                            {step.summary}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {resolved.conceptLocation && (
                        <Link
                          to={primaryPath!}
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium text-accent transition-colors hover:border-accent hover:bg-bg-subtle"
                        >
                          <BookOpen aria-hidden className="size-3" />
                          <span>
                            {resolved.lesson
                              ? resolved.lesson.title
                              : resolved.conceptLocation.concept.title}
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

                      {(step.activityRefs ?? []).map((ref) => {
                        if (ref.kind !== 'lab' || ref.id === step.labId) return null;
                        const extraLabLoc = findLabLocation(ref.id);
                        if (!extraLabLoc) return null;
                        return (
                          <Link
                            key={`${ref.kind}:${ref.id}`}
                            to={extraLabLoc.labPath}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium text-text-secondary transition-colors hover:border-accent hover:bg-bg-subtle hover:text-accent"
                          >
                            <FlaskConical aria-hidden className="size-3" />
                            <span>{extraLabLoc.lab.title}</span>
                            <span className="text-[11px] text-text-muted">({extraLabLoc.lab.type})</span>
                          </Link>
                        );
                      })}
                    </div>

                    {resolved.plannedActivities.length > 0 && (
                      <ul className="mt-3 space-y-1.5 border-t border-border-subtle pt-2.5">
                        {resolved.plannedActivities.map((planned) => (
                          <li
                            key={planned.id}
                            className="flex flex-wrap items-baseline gap-2 text-[12px] text-text-muted"
                          >
                            <span
                              data-activity-status="planned"
                              className="shrink-0 rounded border border-border-subtle bg-bg-subtle px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-text-muted"
                            >
                              Planned
                            </span>
                            <span className="font-medium text-text-secondary">{planned.title}</span>
                            <span>— {planned.summary}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </section>
    </div>
  );
}
