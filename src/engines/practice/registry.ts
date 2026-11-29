import type { PracticeExercise } from './types';

// Domain-neutral Practice Exercise registry and lazy loader factory.
// Keeps practice definitions completely decoupled from lesson bodies and
// independent of any specific learning domain (Cloud, Kubernetes, Docker, etc.).

export type PracticeExerciseLoader = () => Promise<PracticeExercise | undefined>;

export interface PracticeRegistry {
  has(exerciseId: string): boolean;
  load(exerciseId: string): Promise<PracticeExercise | undefined>;
  peek(exerciseId: string): PracticeExercise | undefined;
  listIds(): readonly string[];
}

/** Merges multiple domain practice loader maps into one flat lookup table,
 *  rejecting duplicate exercise IDs across domains. */
export function mergePracticeLoaders(
  ...maps: readonly Record<string, PracticeExerciseLoader>[]
): Record<string, PracticeExerciseLoader> {
  const merged: Record<string, PracticeExerciseLoader> = {};
  for (const map of maps) {
    for (const [id, loader] of Object.entries(map)) {
      if (Object.prototype.hasOwnProperty.call(merged, id)) {
        throw new Error(`Duplicate practice exercise loader registered for id "${id}".`);
      }
      merged[id] = loader;
    }
  }
  return merged;
}

/** Creates a lazy, cached PracticeRegistry backed by dynamic import thunks.
 *  Concurrent requests for the same exercise ID share one in-flight load;
 *  failed loads are not cached so retries work cleanly. */
export function createPracticeRegistry(
  loaders: Record<string, PracticeExerciseLoader>,
): PracticeRegistry {
  const resolved = new Map<string, PracticeExercise>();
  const pending = new Map<string, Promise<PracticeExercise | undefined>>();

  return {
    has(exerciseId) {
      return Object.prototype.hasOwnProperty.call(loaders, exerciseId);
    },
    peek(exerciseId) {
      return resolved.get(exerciseId);
    },
    listIds() {
      return Object.keys(loaders);
    },
    load(exerciseId) {
      const cached = resolved.get(exerciseId);
      if (cached) return Promise.resolve(cached);
      const inFlight = pending.get(exerciseId);
      if (inFlight) return inFlight;

      const loader = loaders[exerciseId];
      if (!loader) return Promise.resolve(undefined);

      const promise = loader().then(
        (exercise) => {
          pending.delete(exerciseId);
          if (exercise) resolved.set(exerciseId, exercise);
          return exercise;
        },
        (error: unknown) => {
          pending.delete(exerciseId);
          throw error;
        },
      );
      pending.set(exerciseId, promise);
      return promise;
    },
  };
}
