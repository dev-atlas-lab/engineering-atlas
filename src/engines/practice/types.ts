// Domain-neutral Practice Engine contracts (ADR-010 Slice B).
// Pure TypeScript — zero React, zero domain coupling, zero runtime side effects.

export type PracticeDifficulty = 'beginner' | 'intermediate' | 'advanced';

export type PracticeExerciseType =
  | 'choice'
  | 'ordering'
  | 'matching'
  | 'fill-blank'
  | 'yaml-config'
  | 'json-config'
  | 'cli-command'
  | 'debugging'
  | 'scenario-decision';

export type PracticeValidationStatus = 'correct' | 'incorrect' | 'partially-correct';

export type PracticeLifecycleState =
  | 'UNANSWERED'
  | 'IN_PROGRESS'
  | 'SUBMITTED';

export interface PracticeHint {
  readonly id: string;
  readonly label: string;
  readonly text: string;
}

export interface PracticeFeedback {
  readonly severity: 'pass' | 'error' | 'info';
  readonly path?: string;
  readonly message: string;
}

export interface PracticeSyntaxError {
  readonly message: string;
  readonly line?: number;
  readonly column?: number;
}

export interface PracticeValidationResult {
  readonly exerciseId: string;
  readonly status: PracticeValidationStatus;
  readonly score: number; // normalized in [0, 1]
  readonly mode: 'client-deterministic';
  readonly summary: string;
  readonly feedback: readonly PracticeFeedback[];
  readonly syntaxError?: PracticeSyntaxError;
}

export interface PracticeExerciseBase {
  readonly id: string; // globally unique stable ID
  readonly title: string;
  readonly instructions: string;
  readonly difficulty: PracticeDifficulty;
  readonly learningObjective: string;
  readonly hints: readonly PracticeHint[];
  readonly explanation: string;
}

// --- 1. Choice (single-choice & multi-select) ----------------------------

export interface ChoiceOption {
  readonly id: string;
  readonly label: string;
  readonly correct: boolean;
  readonly explanation: string;
}

export interface ChoiceExercise extends PracticeExerciseBase {
  readonly type: 'choice';
  readonly selectionMode: 'single' | 'multiple';
  readonly options: readonly ChoiceOption[];
  /** When true (default for multiple selection), selecting a non-empty strict
   *  subset of the correct options with zero wrong selections yields
   *  `partially-correct` with score = matchedCorrect / totalCorrect. */
  readonly allowPartialCredit?: boolean;
}

// --- 2. Ordering ---------------------------------------------------------

export interface OrderingItem {
  readonly id: string;
  readonly label: string;
}

export interface OrderingExercise extends PracticeExerciseBase {
  readonly type: 'ordering';
  /** Items presented in initial (shuffled) display order. */
  readonly items: readonly OrderingItem[];
  /** One or more valid complete orderings of item IDs. */
  readonly acceptedOrders: readonly (readonly string[])[];
}

// --- 3. Matching ---------------------------------------------------------

export interface MatchingPromptItem {
  readonly id: string;
  readonly label: string;
}

export interface MatchingTargetOption {
  readonly id: string;
  readonly label: string;
}

export interface MatchingExercise extends PracticeExerciseBase {
  readonly type: 'matching';
  readonly prompts: readonly MatchingPromptItem[];
  readonly targets: readonly MatchingTargetOption[];
  /** Map of promptId -> expected targetId. */
  readonly expectedPairs: Readonly<Record<string, string>>;
}

// --- 4. Fill in the blank ------------------------------------------------

export interface FillBlankSlot {
  readonly id: string;
  readonly label: string;
  readonly placeholder?: string;
  readonly acceptedValues: readonly string[];
  readonly caseSensitive?: boolean; // default true
  readonly trimWhitespace?: boolean; // default true
  readonly collapseWhitespace?: boolean; // default false
}

export interface FillBlankExercise extends PracticeExerciseBase {
  readonly type: 'fill-blank';
  /** Template using `{{blankId}}` placeholders for display. */
  readonly template: string;
  readonly language?: 'yaml' | 'json' | 'shell' | 'text';
  readonly blanks: readonly FillBlankSlot[];
}

// --- Shared declarative field rules for YAML & JSON ----------------------

export type FieldRuleOperator =
  | 'exists'
  | 'equals'
  | 'one-of'
  | 'contains'
  | 'number-min'
  | 'number-max'
  | 'matches-regex'
  | 'type-is'
  | 'custom';

export interface PracticeFieldRule {
  readonly id: string;
  /** Dot + bracket path, e.g. `spec.containers[0].ports[0].containerPort`. */
  readonly path: string;
  readonly operator: FieldRuleOperator;
  readonly expected?: unknown;
  /** Pure deterministic cross-field predicate used when `operator === 'custom'`. */
  readonly predicate?: (root: unknown) => boolean;
  readonly message: string;
}

export interface PracticeTestCase {
  readonly id: string;
  readonly description: string;
  readonly input: PracticeSubmission;
  readonly expectedStatus: PracticeValidationStatus;
}

// --- 5. YAML configuration -----------------------------------------------

export interface YamlConfigExercise extends PracticeExerciseBase {
  readonly type: 'yaml-config';
  readonly starterYaml: string;
  readonly rules: readonly PracticeFieldRule[];
}

// --- 6. JSON configuration -----------------------------------------------

export interface JsonConfigExercise extends PracticeExerciseBase {
  readonly type: 'json-config';
  readonly starterJson: string;
  readonly rules: readonly PracticeFieldRule[];
}

// --- 7. CLI command ------------------------------------------------------

export interface CliFlagRequirement {
  /** Allowed flag aliases, e.g. `['-f', '--filename']`. */
  readonly names: readonly string[];
  /** If omitted, flag is treated as a boolean flag with no value. */
  readonly acceptedValues?: readonly string[];
  readonly caseSensitiveValue?: boolean; // default true
  readonly description: string;
}

export interface CliCommandSpec {
  readonly executable: string;
  readonly subcommands?: readonly string[];
  readonly requiredFlags?: readonly CliFlagRequirement[];
  readonly forbiddenFlags?: readonly string[];
  readonly requiredArgs?: readonly string[];
  readonly orderedArgs?: boolean; // default true
  readonly allowExtraFlags?: boolean; // default false
  readonly allowExtraArgs?: boolean; // default false
}

export interface CliCommandExercise extends PracticeExerciseBase {
  readonly type: 'cli-command';
  readonly starterCommand?: string;
  readonly placeholder?: string;
  readonly spec: CliCommandSpec;
}

// --- 8. Debugging --------------------------------------------------------

export interface DebuggingArtifact {
  readonly language: 'yaml' | 'json' | 'shell' | 'text';
  readonly code: string;
  readonly caption?: string;
}

export type DebuggingFixSpec =
  | {
      readonly kind: 'yaml-config';
      readonly starterCode: string;
      readonly rules: readonly PracticeFieldRule[];
    }
  | {
      readonly kind: 'json-config';
      readonly starterCode: string;
      readonly rules: readonly PracticeFieldRule[];
    }
  | {
      readonly kind: 'cli-command';
      readonly starterCode?: string;
      readonly spec: CliCommandSpec;
    };

export interface DebuggingExercise extends PracticeExerciseBase {
  readonly type: 'debugging';
  readonly artifact: DebuggingArtifact;
  readonly diagnosisPrompt: string;
  readonly diagnosisOptions: readonly ChoiceOption[];
  readonly fix?: DebuggingFixSpec;
}

// --- 9. Scenario decision ------------------------------------------------

export interface ScenarioDecisionOption {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly correct: boolean;
  readonly reasoning: string;
}

export interface ScenarioDecisionExercise extends PracticeExerciseBase {
  readonly type: 'scenario-decision';
  readonly scenario: string;
  readonly constraints: readonly string[];
  readonly options: readonly ScenarioDecisionOption[];
}

// --- Discriminated Unions ------------------------------------------------

export type PracticeExercise =
  | ChoiceExercise
  | OrderingExercise
  | MatchingExercise
  | FillBlankExercise
  | YamlConfigExercise
  | JsonConfigExercise
  | CliCommandExercise
  | DebuggingExercise
  | ScenarioDecisionExercise;

export type PracticeSubmission =
  | { readonly type: 'choice'; readonly selectedIds: readonly string[] }
  | { readonly type: 'ordering'; readonly orderedIds: readonly string[] }
  | { readonly type: 'matching'; readonly pairs: Readonly<Record<string, string>> }
  | { readonly type: 'fill-blank'; readonly values: Readonly<Record<string, string>> }
  | { readonly type: 'yaml-config'; readonly content: string }
  | { readonly type: 'json-config'; readonly content: string }
  | { readonly type: 'cli-command'; readonly command: string }
  | { readonly type: 'debugging'; readonly diagnosisId: string; readonly fixInput?: string }
  | { readonly type: 'scenario-decision'; readonly selectedOptionId: string };
