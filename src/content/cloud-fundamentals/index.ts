// Cloud Fundamentals domain entry & backward-compatible registry re-exports.
// New code should import shared lookups (`domains`, `findDomain`, `findConcept`,
// etc.) from `../registry`. This module stays metadata-only (ADR-007) and has
// zero circular dependencies: `domain.ts` -> `../registry.ts` -> `index.ts`.

export { cloudFundamentals } from './domain';
export {
  domains,
  findDomain,
  findCategory,
  findConcept,
  findConceptById,
  findConceptLocation,
  findLessonMeta,
  findLabMeta,
  findLabLocation,
  type ConceptStatus,
  type Domain,
  type Category,
  type ConceptMeta,
  type LessonMeta,
  type LabMeta,
  type ConceptLocation,
  type LabLocation,
} from '../registry';
