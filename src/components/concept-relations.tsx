import { Link } from 'react-router';
import { ArrowRight, BookMarked, Compass } from 'lucide-react';
import { findConceptLocation, type ConceptLocation } from '../content/registry';
import { normalizeConceptStatus } from '../content/status';

interface ConceptRelationsProps {
  prerequisites?: readonly string[];
  relatedConcepts?: readonly string[];
  resolveLocation?: (conceptId: string) => ConceptLocation | undefined;
}

function resolveValidLocations(
  ids: readonly string[] | undefined,
  resolveLocation: (conceptId: string) => ConceptLocation | undefined,
): ConceptLocation[] {
  if (!ids || ids.length === 0) return [];
  const seen = new Set<string>();
  const resolved: ConceptLocation[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const location = resolveLocation(id);
    if (!location) continue;
    seen.add(id);
    resolved.push(location);
  }
  return resolved;
}

function RelationList({
  title,
  icon: Icon,
  items,
}: {
  title: string;
  icon: typeof BookMarked;
  items: readonly ConceptLocation[];
}) {
  return (
    <div>
      <h2 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-text-muted">
        <Icon aria-hidden className="size-3.5" />
        {title}
      </h2>
      <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
        {items.map((loc) => {
          const status = normalizeConceptStatus(loc.concept.status);
          return (
            <li key={loc.concept.id}>
              <Link
                to={loc.path}
                className="group flex items-center justify-between gap-2 rounded-md border border-border-subtle px-3 py-2 transition-colors hover:border-accent hover:bg-bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-text group-hover:text-accent">
                    {loc.concept.title}
                  </div>
                  <div className="truncate text-[11px] text-text-muted">
                    {loc.category.title}
                    {status !== 'available' && ' · Planned'}
                  </div>
                </div>
                <ArrowRight
                  aria-hidden
                  className="size-3.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Contextual navigation for a concept's prerequisites and related concepts.
 *  Resolves IDs against the domain-neutral registry and silently skips any
 *  unregistered ID so broken routes are never rendered. */
export function ConceptRelations({
  prerequisites,
  relatedConcepts,
  resolveLocation = findConceptLocation,
}: ConceptRelationsProps) {
  const validPrerequisites = resolveValidLocations(prerequisites, resolveLocation);
  const prereqIds = new Set(validPrerequisites.map((loc) => loc.concept.id));
  const validRelated = resolveValidLocations(relatedConcepts, resolveLocation).filter(
    (loc) => !prereqIds.has(loc.concept.id),
  );

  if (validPrerequisites.length === 0 && validRelated.length === 0) return null;

  return (
    <nav
      aria-label="Concept relationships"
      className="mt-8 space-y-6 border-t border-border-subtle pt-6"
    >
      {validPrerequisites.length > 0 && (
        <RelationList title="Prerequisites" icon={BookMarked} items={validPrerequisites} />
      )}
      {validRelated.length > 0 && (
        <RelationList title="Related Concepts" icon={Compass} items={validRelated} />
      )}
    </nav>
  );
}
