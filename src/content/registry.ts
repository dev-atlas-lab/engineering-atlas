// Domain-neutral eager content registry (ADR-011 / ADR-007).
// Holds domain/category/concept metadata only — never imports concept bodies
// or simulations. Per-concept content loads on demand through ./loaders.ts.

import type {
  ActivityRef,
  Category,
  ConceptMeta,
  Domain,
  LabMeta,
  LessonMeta,
} from './types';
import { cloudFundamentals } from './cloud-fundamentals/domain';
import { kubernetesFundamentals } from './kubernetes-fundamentals';
import { networkingFundamentals } from './networking-fundamentals/domain';

export type { ConceptStatus, Domain, Category, ConceptMeta, LessonMeta, LabMeta } from './types';

export interface ConceptLocation {
  readonly domain: Domain;
  readonly category: Category;
  readonly concept: ConceptMeta;
  readonly path: string;
}

export interface LabLocation extends ConceptLocation {
  readonly lab: LabMeta;
  readonly labPath: string;
}

export interface RegistryValidationIssue {
  readonly code:
    | 'duplicate-domain-id'
    | 'duplicate-category-id'
    | 'duplicate-concept-id'
    | 'duplicate-lesson-id'
    | 'duplicate-lab-id'
    | 'lesson-lab-id-collision'
    | 'duplicate-activity-ref-id'
    | 'unknown-activity-lab-ref';
  readonly message: string;
  readonly id: string;
}

export interface ContentRegistry {
  readonly domains: readonly Domain[];
  findDomain(domainId: string): Domain | undefined;
  findCategory(domainId: string, categoryId: string): Category | undefined;
  findConcept(domainId: string, categoryId: string, conceptId: string): ConceptMeta | undefined;
  findConceptById(conceptId: string): ConceptMeta | undefined;
  findConceptLocation(conceptId: string): ConceptLocation | undefined;
  findLessonMeta(concept: ConceptMeta, lessonId: string): LessonMeta | undefined;
  findLabMeta(concept: ConceptMeta, labId: string): LabMeta | undefined;
  findLabLocation(labId: string): LabLocation | undefined;
}

export function validateRegistry(domainList: readonly Domain[]): RegistryValidationIssue[] {
  const issues: RegistryValidationIssue[] = [];
  const domainIds = new Set<string>();
  const conceptIds = new Set<string>();
  const lessonIds = new Set<string>();
  const labIds = new Set<string>();

  for (const domain of domainList) {
    if (domainIds.has(domain.id)) {
      issues.push({
        code: 'duplicate-domain-id',
        id: domain.id,
        message: `Duplicate domain id "${domain.id}".`,
      });
    }
    domainIds.add(domain.id);

    const categoryIds = new Set<string>();
    for (const category of domain.categories) {
      if (categoryIds.has(category.id)) {
        issues.push({
          code: 'duplicate-category-id',
          id: category.id,
          message: `Duplicate category id "${category.id}" in domain "${domain.id}".`,
        });
      }
      categoryIds.add(category.id);

      for (const concept of category.concepts) {
        if (conceptIds.has(concept.id)) {
          issues.push({
            code: 'duplicate-concept-id',
            id: concept.id,
            message: `Duplicate concept id "${concept.id}" across domains.`,
          });
        }
        conceptIds.add(concept.id);

        for (const lesson of concept.lessons ?? []) {
          if (lessonIds.has(lesson.id)) {
            issues.push({
              code: 'duplicate-lesson-id',
              id: lesson.id,
              message: `Duplicate lesson id "${lesson.id}".`,
            });
          }
          lessonIds.add(lesson.id);
        }

        for (const lab of concept.labs ?? []) {
          if (labIds.has(lab.id)) {
            issues.push({
              code: 'duplicate-lab-id',
              id: lab.id,
              message: `Duplicate lab id "${lab.id}".`,
            });
          }
          labIds.add(lab.id);
        }
      }
    }
  }

  for (const labId of labIds) {
    if (lessonIds.has(labId)) {
      issues.push({
        code: 'lesson-lab-id-collision',
        id: labId,
        message: `Activity id "${labId}" is used by both a lesson and a lab.`,
      });
    }
  }

  return issues;
}

export function createContentRegistry(domainList: readonly Domain[]): ContentRegistry {
  const domainById = new Map<string, Domain>();
  const conceptLocationById = new Map<string, ConceptLocation>();
  const labLocationById = new Map<string, LabLocation>();

  for (const domain of domainList) {
    if (!domainById.has(domain.id)) {
      domainById.set(domain.id, domain);
    }
    for (const category of domain.categories) {
      for (const concept of category.concepts) {
        const conceptPath = `/${domain.id}/${category.id}/${concept.id}`;
        const location: ConceptLocation = { domain, category, concept, path: conceptPath };
        if (!conceptLocationById.has(concept.id)) {
          conceptLocationById.set(concept.id, location);
        }
        for (const lab of concept.labs ?? []) {
          if (!labLocationById.has(lab.id)) {
            labLocationById.set(lab.id, {
              ...location,
              lab,
              labPath: `${conceptPath}/labs/${lab.id}`,
            });
          }
        }
      }
    }
  }

  function findDomain(domainId: string): Domain | undefined {
    return domainById.get(domainId);
  }

  function findCategory(domainId: string, categoryId: string): Category | undefined {
    return findDomain(domainId)?.categories.find((c) => c.id === categoryId);
  }

  function findConcept(domainId: string, categoryId: string, conceptId: string): ConceptMeta | undefined {
    return findCategory(domainId, categoryId)?.concepts.find((c) => c.id === conceptId);
  }

  function findConceptById(conceptId: string): ConceptMeta | undefined {
    return conceptLocationById.get(conceptId)?.concept;
  }

  function findConceptLocation(conceptId: string): ConceptLocation | undefined {
    return conceptLocationById.get(conceptId);
  }

  function findLessonMeta(concept: ConceptMeta, lessonId: string): LessonMeta | undefined {
    return concept.lessons?.find((l) => l.id === lessonId);
  }

  function findLabMeta(concept: ConceptMeta, labId: string): LabMeta | undefined {
    return concept.labs?.find((l) => l.id === labId);
  }

  function findLabLocation(labId: string): LabLocation | undefined {
    return labLocationById.get(labId);
  }

  return {
    domains: domainList,
    findDomain,
    findCategory,
    findConcept,
    findConceptById,
    findConceptLocation,
    findLessonMeta,
    findLabMeta,
    findLabLocation,
  };
}

/** Validates activity references attached to a lesson or path step.
 *  Checks reference ID uniqueness within the list and verifies that any
 *  lab reference resolves to a registered lab (unimplemented practice,
 *  visualization, and knowledge-check IDs are tolerated until their engines
 *  and registries ship in later slices). */
export function validateActivityRefs(
  refs: readonly ActivityRef[],
  registry: ContentRegistry = defaultRegistry,
): RegistryValidationIssue[] {
  const issues: RegistryValidationIssue[] = [];
  const seen = new Set<string>();

  for (const ref of refs) {
    const key = `${ref.kind}:${ref.id}`;
    if (seen.has(key)) {
      issues.push({
        code: 'duplicate-activity-ref-id',
        id: ref.id,
        message: `Duplicate ${ref.kind} activity reference "${ref.id}".`,
      });
    }
    seen.add(key);

    if (ref.kind === 'lab') {
      const location = registry.findLabLocation(ref.id);
      if (!location) {
        issues.push({
          code: 'unknown-activity-lab-ref',
          id: ref.id,
          message: `Lab activity reference "${ref.id}" does not resolve to a registered lab.`,
        });
      } else if (ref.conceptId && location.concept.id !== ref.conceptId) {
        issues.push({
          code: 'unknown-activity-lab-ref',
          id: ref.id,
          message: `Lab activity reference "${ref.id}" specifies concept "${ref.conceptId}" but is owned by "${location.concept.id}".`,
        });
      }
    }
  }

  return issues;
}

export const domains: Domain[] = [cloudFundamentals, kubernetesFundamentals, networkingFundamentals];

export const defaultRegistry = createContentRegistry(domains);

export const {
  findDomain,
  findCategory,
  findConcept,
  findConceptById,
  findConceptLocation,
  findLessonMeta,
  findLabMeta,
  findLabLocation,
} = defaultRegistry;
