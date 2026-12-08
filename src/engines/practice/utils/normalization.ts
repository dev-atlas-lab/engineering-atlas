// Deterministic normalization, path resolution, field-rule evaluation, and
// safe CLI tokenization helpers. Zero eval, zero Function, zero shell exec.

import type { PracticeFeedback, PracticeFieldRule } from '../types';

export interface TextNormalizationOptions {
  readonly caseSensitive?: boolean;
  readonly trimWhitespace?: boolean;
  readonly collapseWhitespace?: boolean;
}

export function normalizeText(raw: string, options: TextNormalizationOptions = {}): string {
  const { caseSensitive = true, trimWhitespace = true, collapseWhitespace = false } = options;
  let value = raw;
  if (trimWhitespace) value = value.trim();
  if (collapseWhitespace) value = value.replace(/\s+/g, ' ');
  if (!caseSensitive) value = value.toLowerCase();
  return value;
}

/** Parses a dot + bracket path like `spec.containers[0].ports[0].containerPort`
 *  into segments `['spec', 'containers', 0, 'ports', 0, 'containerPort']`. */
export function parseFieldPath(path: string): (string | number)[] {
  const segments: (string | number)[] = [];
  const tokenRe = /([^.[\]]+)|\[(\d+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(path)) !== null) {
    if (match[1] !== undefined) segments.push(match[1]);
    else if (match[2] !== undefined) segments.push(Number(match[2]));
  }
  return segments;
}

export function resolveFieldPath(root: unknown, path: string): { found: boolean; value: unknown } {
  const segments = parseFieldPath(path);
  if (segments.length === 0) return { found: false, value: undefined };

  let current: unknown = root;
  for (const segment of segments) {
    if (current === null || current === undefined) return { found: false, value: undefined };
    if (typeof segment === 'number') {
      if (!Array.isArray(current) || segment < 0 || segment >= current.length) {
        return { found: false, value: undefined };
      }
      current = current[segment];
    } else {
      if (typeof current !== 'object' || Array.isArray(current)) {
        return { found: false, value: undefined };
      }
      const record = current as Record<string, unknown>;
      if (!Object.prototype.hasOwnProperty.call(record, segment)) {
        return { found: false, value: undefined };
      }
      current = record[segment];
    }
  }
  return { found: true, value: current };
}

export function deepEqualJson(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEqualJson(item, b[idx]));
  }
  if (Array.isArray(a) || Array.isArray(b)) return false;
  if (typeof a === 'object' && typeof b === 'object') {
    const aObj = a as Record<string, unknown>;
    const bObj = b as Record<string, unknown>;
    const aKeys = Object.keys(aObj);
    const bKeys = Object.keys(bObj);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every((k) => Object.prototype.hasOwnProperty.call(bObj, k) && deepEqualJson(aObj[k], bObj[k]));
  }
  return false;
}

function checkFieldRule(root: unknown, rule: PracticeFieldRule): boolean {
  const { found, value } = resolveFieldPath(root, rule.path);
  switch (rule.operator) {
    case 'exists':
      return found && value !== null && value !== undefined && value !== '';
    case 'equals':
      return found && deepEqualJson(value, rule.expected);
    case 'one-of':
      return found && Array.isArray(rule.expected) && rule.expected.some((item) => deepEqualJson(value, item));
    case 'contains':
      if (!found) return false;
      if (typeof value === 'string' && typeof rule.expected === 'string') return value.includes(rule.expected);
      if (Array.isArray(value)) return value.some((item) => deepEqualJson(item, rule.expected));
      return false;
    case 'number-min':
      return found && typeof value === 'number' && typeof rule.expected === 'number' && value >= rule.expected;
    case 'number-max':
      return found && typeof value === 'number' && typeof rule.expected === 'number' && value <= rule.expected;
    case 'matches-regex':
      if (!found || typeof value !== 'string' || typeof rule.expected !== 'string') return false;
      try {
        return new RegExp(rule.expected).test(value);
      } catch {
        return false;
      }
    case 'type-is':
      if (!found || typeof rule.expected !== 'string') return false;
      if (rule.expected === 'array') return Array.isArray(value);
      if (rule.expected === 'object') return typeof value === 'object' && value !== null && !Array.isArray(value);
      return typeof value === rule.expected;
    case 'custom':
      if (typeof rule.predicate !== 'function') return false;
      try {
        return Boolean(rule.predicate(root));
      } catch {
        return false;
      }
  }
}

export function evaluateFieldRules(
  root: unknown,
  rules: readonly PracticeFieldRule[],
): { passedCount: number; totalCount: number; feedback: PracticeFeedback[] } {
  const feedback: PracticeFeedback[] = [];
  let passedCount = 0;

  for (const rule of rules) {
    const passed = checkFieldRule(root, rule);
    if (passed) {
      passedCount += 1;
      feedback.push({
        severity: 'pass',
        path: rule.path,
        message: rule.message,
      });
    } else {
      feedback.push({
        severity: 'error',
        path: rule.path,
        message: rule.message,
      });
    }
  }

  return { passedCount, totalCount: rules.length, feedback };
}

export interface TokenizeResult {
  readonly ok: true;
  readonly tokens: readonly string[];
}

export interface TokenizeError {
  readonly ok: false;
  readonly error: string;
}

/** Pure, deterministic CLI command tokenizer supporting single and double quotes
 *  and backslash escapes inside double quotes. Never executes anything. */
export function tokenizeShellCommand(input: string): TokenizeResult | TokenizeError {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return { ok: true, tokens: [] };
  }

  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let tokenStarted = false;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i]!;

    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (quote === '"') {
      if (ch === '\\' && i + 1 < trimmed.length) {
        const next = trimmed[i + 1]!;
        if (next === '"' || next === '\\') {
          current += next;
          i += 1;
          continue;
        }
      }
      if (ch === '"') {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      tokenStarted = true;
      continue;
    }

    if (/\s/.test(ch)) {
      if (tokenStarted) {
        tokens.push(current);
        current = '';
        tokenStarted = false;
      }
      continue;
    }

    current += ch;
    tokenStarted = true;
  }

  if (quote !== null) {
    return { ok: false, error: `Unclosed ${quote === '"' ? 'double' : 'single'} quote in command.` };
  }

  if (tokenStarted) {
    tokens.push(current);
  }

  return { ok: true, tokens };
}
