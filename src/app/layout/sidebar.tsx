import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { ChevronRight, PanelLeft, PanelLeftClose, Route, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { domains } from '../../content/registry';
import { learningPaths } from '../../content/paths';
import type { Category, Domain } from '../../content/types';

export type SidebarMode = 'expanded' | 'rail';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  mode: SidebarMode;
  onToggleMode: () => void;
}

interface ActiveNavigation {
  activeDomainId?: string;
  activeCategoryId?: string;
  activeConceptId?: string;
  activeModuleKey?: string;
  activePathId?: string;
}

interface AccordionOverrides {
  domains: Record<string, boolean>;
  modules: Record<string, boolean>;
  collapsedActiveDomain?: { domainId: string; routeKey: string };
  collapsedActiveModule?: { moduleKey: string; routeKey: string };
}

const KNOWN_DOMAIN_IDS = new Set(domains.map((domain) => domain.id));

function parseActiveNavigation(pathname: string): ActiveNavigation {
  const segments = pathname.split('/').filter(Boolean);
  if (segments[0] === 'paths') {
    return { activePathId: segments[1] };
  }

  const activeDomainId = segments[0] && KNOWN_DOMAIN_IDS.has(segments[0]) ? segments[0] : undefined;
  if (!activeDomainId) {
    return {};
  }

  const activeCategoryId = segments[1];
  const activeConceptId = segments[2];
  const activeModuleKey = activeCategoryId ? `${activeDomainId}/${activeCategoryId}` : undefined;

  return {
    activeDomainId,
    activeCategoryId,
    activeConceptId,
    activeModuleKey,
  };
}

interface SidebarModuleItemProps {
  domainId: string;
  category: Category;
  expanded: boolean;
  isActiveModule: boolean;
  activeConceptId?: string;
  onToggle: (moduleKey: string) => void;
  onNavigate: () => void;
}

function SidebarModuleItem({
  domainId,
  category,
  expanded,
  isActiveModule,
  activeConceptId,
  onToggle,
  onNavigate,
}: SidebarModuleItemProps) {
  const moduleKey = `${domainId}/${category.id}`;
  const panelId = `sidebar-module-panel-${domainId}-${category.id}`;
  const isModuleRouteActive = isActiveModule && !activeConceptId;

  return (
    <li>
      <button
        type="button"
        onClick={() => onToggle(moduleKey)}
        aria-expanded={expanded}
        aria-controls={panelId}
        title={category.title}
        className={cn(
          'flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors',
          'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
          isModuleRouteActive
            ? 'bg-bg-subtle font-medium text-accent'
            : isActiveModule
              ? 'font-medium text-text hover:bg-bg-subtle'
              : 'text-text-secondary hover:bg-bg-subtle hover:text-text',
        )}
      >
        <ChevronRight
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 text-text-muted transition-transform duration-150 motion-reduce:transition-none',
            expanded && 'rotate-90 text-text-secondary',
          )}
        />
        <span className="min-w-0 flex-1 truncate">{category.title}</span>
      </button>

      <div
        id={panelId}
        aria-hidden={!expanded}
        className={cn(
          'grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-out motion-reduce:transition-none',
          expanded ? 'visible grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <ul className="space-y-0.5 py-0.5 pl-5">
            {category.concepts.map((concept) => {
              const isActiveConcept = isActiveModule && activeConceptId === concept.id;
              return (
                <li key={concept.id}>
                  <Link
                    to={`/${domainId}/${category.id}/${concept.id}`}
                    onClick={onNavigate}
                    title={concept.title}
                    aria-current={isActiveConcept ? 'page' : undefined}
                    className={cn(
                      'block truncate rounded-md px-2.5 py-1.5 text-[12.5px] leading-snug transition-colors',
                      'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
                      isActiveConcept
                        ? 'bg-bg-subtle font-medium text-accent shadow-[inset_2px_0_0_0_var(--color-accent)]'
                        : 'text-text-secondary hover:bg-bg-subtle hover:text-text',
                    )}
                  >
                    {concept.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </li>
  );
}

interface SidebarDomainItemProps {
  domain: Domain;
  isFirst: boolean;
  expanded: boolean;
  isActiveDomain: boolean;
  activeCategoryId?: string;
  activeConceptId?: string;
  isModuleExpanded: (moduleKey: string) => boolean;
  onToggleDomain: (domainId: string) => void;
  onToggleModule: (moduleKey: string) => void;
  onNavigate: () => void;
}

function SidebarDomainItem({
  domain,
  isFirst,
  expanded,
  isActiveDomain,
  activeCategoryId,
  activeConceptId,
  isModuleExpanded,
  onToggleDomain,
  onToggleModule,
  onNavigate,
}: SidebarDomainItemProps) {
  const panelId = `sidebar-domain-panel-${domain.id}`;

  return (
    <div className={isFirst ? 'pt-2' : 'pt-3'}>
      <button
        type="button"
        onClick={() => onToggleDomain(domain.id)}
        aria-expanded={expanded}
        aria-controls={panelId}
        title={domain.title}
        className={cn(
          'flex w-full items-center gap-1.5 rounded-md px-2 py-2 text-left text-[13px] font-semibold transition-colors',
          'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
          isActiveDomain
            ? 'text-text hover:bg-bg-subtle'
            : 'text-text-secondary hover:bg-bg-subtle hover:text-text',
        )}
      >
        <ChevronRight
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 text-text-muted transition-transform duration-150 motion-reduce:transition-none',
            expanded && 'rotate-90 text-text-secondary',
          )}
        />
        <span className="min-w-0 flex-1 truncate">{domain.title}</span>
        <span className="shrink-0 text-[11px] font-medium tabular-nums text-text-muted">
          {domain.categories.length}
        </span>
      </button>

      <div
        id={panelId}
        aria-hidden={!expanded}
        className={cn(
          'grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-out motion-reduce:transition-none',
          expanded ? 'visible grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <ul className="space-y-0.5 py-0.5 pl-3">
            {domain.categories.map((category) => {
              const moduleKey = `${domain.id}/${category.id}`;
              return (
                <SidebarModuleItem
                  key={category.id}
                  domainId={domain.id}
                  category={category}
                  expanded={isModuleExpanded(moduleKey)}
                  isActiveModule={isActiveDomain && activeCategoryId === category.id}
                  activeConceptId={activeConceptId}
                  onToggle={onToggleModule}
                  onNavigate={onNavigate}
                />
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Nested 3-level domain navigation (Domain -> Module -> Lesson).
 * Parent domain and module for the active route auto-expand without blocking
 * manual accordion toggling. Learning Paths remain top-level track links.
 */
export function Sidebar({ open, onClose, mode, onToggleMode }: SidebarProps) {
  const location = useLocation();
  const { activeDomainId, activeCategoryId, activeConceptId, activeModuleKey, activePathId } =
    parseActiveNavigation(location.pathname);

  const [overrides, setOverrides] = useState<AccordionOverrides>({
    domains: {},
    modules: {},
  });

  const isDomainExpanded = (domainId: string): boolean => {
    if (domainId === activeDomainId) {
      return !(
        overrides.collapsedActiveDomain?.domainId === domainId &&
        overrides.collapsedActiveDomain.routeKey === location.pathname
      );
    }
    return Boolean(overrides.domains[domainId]);
  };

  const isModuleExpanded = (moduleKey: string): boolean => {
    if (moduleKey === activeModuleKey) {
      return !(
        overrides.collapsedActiveModule?.moduleKey === moduleKey &&
        overrides.collapsedActiveModule.routeKey === location.pathname
      );
    }
    return Boolean(overrides.modules[moduleKey]);
  };

  const handleToggleDomain = (domainId: string) => {
    const currentlyExpanded = isDomainExpanded(domainId);
    setOverrides((prev) => {
      if (domainId === activeDomainId) {
        return {
          ...prev,
          collapsedActiveDomain: currentlyExpanded
            ? { domainId, routeKey: location.pathname }
            : undefined,
        };
      }
      return {
        ...prev,
        domains: {
          ...prev.domains,
          [domainId]: !currentlyExpanded,
        },
      };
    });
  };

  const handleToggleModule = (moduleKey: string) => {
    const currentlyExpanded = isModuleExpanded(moduleKey);
    setOverrides((prev) => {
      if (moduleKey === activeModuleKey) {
        return {
          ...prev,
          collapsedActiveModule: currentlyExpanded
            ? { moduleKey, routeKey: location.pathname }
            : undefined,
        };
      }
      return {
        ...prev,
        modules: {
          ...prev.modules,
          [moduleKey]: !currentlyExpanded,
        },
      };
    });
  };

  const isRail = mode === 'rail';

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={onClose} />}

      <aside
        className={cn(
          'fixed top-(--height-header) z-50 flex h-[calc(100dvh-var(--height-header))] w-(--width-sidebar) flex-col border-r border-border bg-surface transition-transform duration-200',
          'lg:translate-x-0',
          isRail ? 'lg:w-(--width-sidebar-rail)' : 'lg:w-(--width-sidebar)',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between px-4 py-3 lg:hidden">
          <span className="text-[13px] font-medium text-text-muted">Navigation</span>
          <button
            onClick={onClose}
            aria-label="Close navigation"
            className="flex size-7 items-center justify-center rounded-md text-text-secondary hover:bg-bg-subtle"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="hidden items-center justify-end gap-2 border-b border-border-subtle px-3 py-3 lg:flex">
          <button
            onClick={onToggleMode}
            aria-label={isRail ? 'Expand navigation' : 'Collapse navigation'}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-text-secondary hover:bg-bg-subtle hover:text-text"
          >
            {isRail ? <PanelLeft className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>

        <nav aria-label="Domain navigation" className="flex-1 overflow-y-auto px-2 pb-4">
          {isRail ? (
            <ul className="space-y-1 pt-3">
              {domains.map((domain) => {
                const isActiveDomain = activeDomainId === domain.id;
                return (
                  <li key={domain.id}>
                    <Link
                      to={`/${domain.id}`}
                      onClick={onClose}
                      title={domain.title}
                      aria-label={domain.title}
                      aria-current={isActiveDomain && !activeCategoryId ? 'page' : undefined}
                      className={cn(
                        'flex items-center justify-center rounded-md px-2 py-2 text-[13px] transition-colors',
                        'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
                        isActiveDomain
                          ? 'bg-bg-subtle font-medium text-accent'
                          : 'text-text-secondary hover:bg-bg-subtle hover:text-text',
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium',
                          isActiveDomain ? 'border-accent/40 text-accent' : 'border-border-subtle',
                        )}
                      >
                        {domain.title.charAt(0)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            domains.map((domain, index) => (
              <SidebarDomainItem
                key={domain.id}
                domain={domain}
                isFirst={index === 0}
                expanded={isDomainExpanded(domain.id)}
                isActiveDomain={activeDomainId === domain.id}
                activeCategoryId={activeCategoryId}
                activeConceptId={activeConceptId}
                isModuleExpanded={isModuleExpanded}
                onToggleDomain={handleToggleDomain}
                onToggleModule={handleToggleModule}
                onNavigate={onClose}
              />
            ))
          )}

          {learningPaths.length > 0 && (
            <div className="mt-6 border-t border-border-subtle pt-4">
              {!isRail && (
                <div className="mb-1 px-2 text-[12px] font-semibold uppercase tracking-wider text-text-muted">
                  Learning Paths
                </div>
              )}
              <ul className="space-y-0.5 pt-1">
                {learningPaths.map((path) => {
                  const isActive = activePathId === path.id;
                  return (
                    <li key={path.id}>
                      <Link
                        to={`/paths/${path.id}`}
                        onClick={onClose}
                        title={isRail ? path.title : undefined}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-2 rounded-md px-2 py-2 text-[13px] transition-colors',
                          isActive
                            ? 'bg-bg-subtle font-medium text-accent'
                            : 'text-text-secondary hover:bg-bg-subtle hover:text-text',
                          isRail && 'justify-center',
                        )}
                      >
                        <Route aria-hidden className="size-4 shrink-0 text-text-muted" />
                        {!isRail && <span className="truncate">{path.title}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </nav>
      </aside>
    </>
  );
}
