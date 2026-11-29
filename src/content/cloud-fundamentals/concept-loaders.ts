// Backward-compatible re-exports for per-concept content loading.
// New code should import from `../loaders` directly. Re-exporting the exact
// `conceptLoaders` and `conceptContentLoader` bindings preserves lazy loading
// and reference identity for existing imports and tests.

export {
  conceptLoaders,
  conceptContentLoader,
  createConceptContentLoader,
  assembleConcept,
  ContentLoadError,
  mergeConceptLoaders,
  type ConceptModuleLoader,
  type LoadedConcept,
  type ContentLoadErrorKind,
  type ConceptContentLoader,
} from '../loaders';
