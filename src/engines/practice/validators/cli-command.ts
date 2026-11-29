import type {
  CliCommandExercise,
  CliCommandSpec,
  PracticeFeedback,
  PracticeValidationResult,
} from '../types';
import { normalizeText, tokenizeShellCommand } from '../utils/normalization';
import {
  makeEmptySubmissionResult,
  makeInvalidExerciseResult,
  makeValidationResult,
} from '../utils/validation-errors';

interface ParsedCli {
  executable: string;
  flags: Map<string, string | true>;
  positionals: string[];
}

function parseTokens(tokens: readonly string[], valueFlags: ReadonlySet<string>): ParsedCli {
  const executable = tokens[0] ?? '';
  const flags = new Map<string, string | true>();
  const positionals: string[] = [];

  for (let i = 1; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    if (token.startsWith('-') && token.length > 1) {
      const eqIdx = token.indexOf('=');
      if (eqIdx > 0) {
        const flagName = token.slice(0, eqIdx);
        const flagVal = token.slice(eqIdx + 1);
        flags.set(flagName, flagVal);
      } else if (valueFlags.has(token) && i + 1 < tokens.length) {
        flags.set(token, tokens[i + 1]!);
        i += 1;
      } else {
        flags.set(token, true);
      }
    } else {
      positionals.push(token);
    }
  }

  return { executable, flags, positionals };
}

/** Validates a learner-submitted CLI command purely by safe structural tokenization.
 *  Never executes commands or invokes a shell. */
export function validateCliAgainstSpec(
  exerciseId: string,
  rawCommand: string,
  spec: CliCommandSpec,
): PracticeValidationResult {
  if (!spec.executable.trim()) {
    return makeInvalidExerciseResult(exerciseId, 'CLI command exercise defines no executable.');
  }

  if (rawCommand.trim().length === 0) {
    return makeEmptySubmissionResult(exerciseId, 'Enter a CLI command before checking your answer.');
  }

  const tokenized = tokenizeShellCommand(rawCommand);
  if (!tokenized.ok) {
    return makeValidationResult({
      exerciseId,
      status: 'incorrect',
      score: 0,
      summary: tokenized.error,
      feedback: [{ severity: 'error', path: 'syntax', message: tokenized.error }],
      syntaxError: { message: tokenized.error },
    });
  }

  const tokens = tokenized.tokens;
  const requiredFlags = spec.requiredFlags ?? [];
  const valueFlags = new Set<string>();
  const allowedFlagNames = new Set<string>();
  for (const req of requiredFlags) {
    for (const name of req.names) {
      allowedFlagNames.add(name);
      if (req.acceptedValues && req.acceptedValues.length > 0) {
        valueFlags.add(name);
      }
    }
  }

  const parsed = parseTokens(tokens, valueFlags);
  const feedback: PracticeFeedback[] = [];
  let totalChecks = 0;
  let passedChecks = 0;

  // 1. Executable
  totalChecks += 1;
  if (parsed.executable === spec.executable) {
    passedChecks += 1;
    feedback.push({ severity: 'pass', path: 'executable', message: `Uses \`${spec.executable}\`.` });
  } else {
    feedback.push({
      severity: 'error',
      path: 'executable',
      message: `Expected executable \`${spec.executable}\`, got \`${parsed.executable}\`.`,
    });
  }

  // 2. Ordered subcommands
  const subcommands = spec.subcommands ?? [];
  const submittedSubcommands = parsed.positionals.slice(0, subcommands.length);
  const remainingPositionals = parsed.positionals.slice(subcommands.length);

  for (let i = 0; i < subcommands.length; i += 1) {
    totalChecks += 1;
    const expectedSub = subcommands[i]!;
    const actualSub = submittedSubcommands[i];
    if (actualSub === expectedSub) {
      passedChecks += 1;
      feedback.push({ severity: 'pass', path: `subcommand-${i + 1}`, message: `Includes subcommand \`${expectedSub}\`.` });
    } else {
      feedback.push({
        severity: 'error',
        path: `subcommand-${i + 1}`,
        message: actualSub
          ? `Expected subcommand \`${expectedSub}\`, got \`${actualSub}\`.`
          : `Missing required subcommand \`${expectedSub}\`.`,
      });
    }
  }

  // 3. Required flags (alias-aware & flag-order-independent)
  for (const req of requiredFlags) {
    totalChecks += 1;
    const matchedName = req.names.find((n) => parsed.flags.has(n));
    if (!matchedName) {
      feedback.push({
        severity: 'error',
        path: req.names[0],
        message: `Missing required flag (${req.description}).`,
      });
      continue;
    }

    const actualVal = parsed.flags.get(matchedName);
    if (!req.acceptedValues || req.acceptedValues.length === 0) {
      if (actualVal === true) {
        passedChecks += 1;
        feedback.push({ severity: 'pass', path: matchedName, message: `Flag \`${matchedName}\` is present.` });
      } else {
        feedback.push({
          severity: 'error',
          path: matchedName,
          message: `Flag \`${matchedName}\` does not take a value.`,
        });
      }
      continue;
    }

    if (typeof actualVal !== 'string' || actualVal.trim().length === 0) {
      feedback.push({
        severity: 'error',
        path: matchedName,
        message: `Flag \`${matchedName}\` requires a value (${req.description}).`,
      });
      continue;
    }

    const normOpts = { caseSensitive: req.caseSensitiveValue ?? true, trimWhitespace: true };
    const submittedNorm = normalizeText(actualVal, normOpts);
    const valOk = req.acceptedValues.some((v) => normalizeText(v, normOpts) === submittedNorm);
    if (valOk) {
      passedChecks += 1;
      feedback.push({
        severity: 'pass',
        path: matchedName,
        message: `Flag \`${matchedName}\` has the expected value.`,
      });
    } else {
      feedback.push({
        severity: 'error',
        path: matchedName,
        message: `Value \`${actualVal}\` for \`${matchedName}\` is not expected (${req.description}).`,
      });
    }
  }

  // 4. Forbidden & unexpected flags
  let hasDisallowedFlag = false;
  const forbidden = new Set(spec.forbiddenFlags ?? []);
  for (const flagName of parsed.flags.keys()) {
    if (forbidden.has(flagName)) {
      hasDisallowedFlag = true;
      feedback.push({
        severity: 'error',
        path: flagName,
        message: `Flag \`${flagName}\` should not be used in this command.`,
      });
    } else if (!spec.allowExtraFlags && !allowedFlagNames.has(flagName)) {
      hasDisallowedFlag = true;
      feedback.push({
        severity: 'error',
        path: flagName,
        message: `Unexpected flag \`${flagName}\`.`,
      });
    }
  }

  // 5. Required positional arguments
  const requiredArgs = spec.requiredArgs ?? [];
  if (requiredArgs.length > 0) {
    if (spec.orderedArgs !== false) {
      for (let i = 0; i < requiredArgs.length; i += 1) {
        totalChecks += 1;
        const expectedArg = requiredArgs[i]!;
        const actualArg = remainingPositionals[i];
        if (actualArg === expectedArg) {
          passedChecks += 1;
          feedback.push({ severity: 'pass', path: `arg-${i + 1}`, message: `Includes argument \`${expectedArg}\`.` });
        } else {
          feedback.push({
            severity: 'error',
            path: `arg-${i + 1}`,
            message: actualArg
              ? `Expected argument \`${expectedArg}\`, got \`${actualArg}\`.`
              : `Missing required argument \`${expectedArg}\`.`,
          });
        }
      }
    } else {
      const remainingSet = new Set(remainingPositionals);
      for (const expectedArg of requiredArgs) {
        totalChecks += 1;
        if (remainingSet.has(expectedArg)) {
          passedChecks += 1;
          feedback.push({ severity: 'pass', path: expectedArg, message: `Includes argument \`${expectedArg}\`.` });
        } else {
          feedback.push({
            severity: 'error',
            path: expectedArg,
            message: `Missing required argument \`${expectedArg}\`.`,
          });
        }
      }
    }
  }

  let hasExtraArgs = false;
  if (!spec.allowExtraArgs && remainingPositionals.length > requiredArgs.length) {
    hasExtraArgs = true;
    const extras = remainingPositionals.slice(requiredArgs.length).join(' ');
    feedback.push({
      severity: 'error',
      path: 'args',
      message: `Unexpected extra argument(s): \`${extras}\`.`,
    });
  }

  if (passedChecks === totalChecks && !hasDisallowedFlag && !hasExtraArgs) {
    return makeValidationResult({
      exerciseId,
      status: 'correct',
      score: 1,
      summary: 'Correct — command structure and flags match (static client-side check; nothing was executed).',
      feedback,
    });
  }

  if (passedChecks > 0) {
    const score = Math.max(0.1, passedChecks / (totalChecks + (hasDisallowedFlag ? 1 : 0) + (hasExtraArgs ? 1 : 0)));
    return makeValidationResult({
      exerciseId,
      status: 'partially-correct',
      score,
      summary: `Partially correct — ${passedChecks} of ${totalChecks} command checks passed.`,
      feedback,
    });
  }

  return makeValidationResult({
    exerciseId,
    status: 'incorrect',
    score: 0,
    summary: 'Incorrect — review the command feedback and retry.',
    feedback,
  });
}

export function validateCliCommandExercise(
  exercise: CliCommandExercise,
  command: string,
): PracticeValidationResult {
  return validateCliAgainstSpec(exercise.id, command, exercise.spec);
}
