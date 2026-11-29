// Minimal, zero-dependency line tokenizer for YAML, JSON, shell, and plain text.
// Produces pure token arrays rendered as React <span> elements (never HTML strings).
// See docs/decisions/ADR-005-frontend-dependency-strategy.md (Slice B gate).

export type CodeTokenKind =
  | 'plain'
  | 'comment'
  | 'key'
  | 'string'
  | 'number'
  | 'keyword'
  | 'flag'
  | 'punctuation';

export interface CodeToken {
  readonly kind: CodeTokenKind;
  readonly text: string;
}

export type SupportedCodeLanguage = 'yaml' | 'json' | 'shell' | 'text';

export function normalizeCodeLanguage(language?: string): SupportedCodeLanguage {
  const lower = (language ?? '').trim().toLowerCase();
  if (lower === 'yaml' || lower === 'yml') return 'yaml';
  if (lower === 'json') return 'json';
  if (lower === 'sh' || lower === 'bash' || lower === 'shell' || lower === 'zsh' || lower === 'powershell') {
    return 'shell';
  }
  return 'text';
}

export function formatLanguageLabel(language?: string): string {
  const lower = (language ?? '').trim().toLowerCase();
  if (!lower) return 'TEXT';
  if (lower === 'yml' || lower === 'yaml') return 'YAML';
  if (lower === 'json') return 'JSON';
  if (lower === 'sh' || lower === 'bash' || lower === 'shell') return 'SHELL';
  return lower.toUpperCase();
}

function tokenizeYamlValue(raw: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const trimmed = raw.trim();
  if (!trimmed) return [{ kind: 'plain', text: raw }];

  // Leading whitespace
  const leadLen = raw.length - raw.trimStart().length;
  if (leadLen > 0) tokens.push({ kind: 'plain', text: raw.slice(0, leadLen) });

  // Split trailing inline comment (# preceded by whitespace and outside quotes)
  let body = raw.slice(leadLen);
  let comment = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i]!;
    if (quote) {
      if (ch === quote && body[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#' && (i === 0 || /\s/.test(body[i - 1]!))) {
      comment = body.slice(i);
      body = body.slice(0, i);
      break;
    }
  }

  const bodyTrim = body.trim();
  if (bodyTrim) {
    if (/^(true|false|null|~)$/i.test(bodyTrim)) {
      tokens.push({ kind: 'keyword', text: body });
    } else if (/^-?\d+(\.\d+)?$/.test(bodyTrim)) {
      tokens.push({ kind: 'number', text: body });
    } else if (
      (bodyTrim.startsWith('"') && bodyTrim.endsWith('"')) ||
      (bodyTrim.startsWith("'") && bodyTrim.endsWith("'"))
    ) {
      tokens.push({ kind: 'string', text: body });
    } else if (bodyTrim.startsWith('{') || bodyTrim.startsWith('[')) {
      tokens.push({ kind: 'plain', text: body });
    } else {
      tokens.push({ kind: 'string', text: body });
    }
  } else if (body) {
    tokens.push({ kind: 'plain', text: body });
  }

  if (comment) tokens.push({ kind: 'comment', text: comment });
  return tokens;
}

function tokenizeYamlLine(line: string): CodeToken[] {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) {
    return [{ kind: 'comment', text: line }];
  }
  if (trimmed === '---' || trimmed === '...') {
    return [{ kind: 'punctuation', text: line }];
  }

  // Match optional indent + optional list dash + mapping key + colon
  const keyMatch = /^(\s*(?:-\s+)?)([A-Za-z0-9_.-]+)(:)([\s\S]*)$/.exec(line);
  if (keyMatch) {
    const [, prefix, key, colon, rest] = keyMatch;
    const tokens: CodeToken[] = [];
    if (prefix) tokens.push({ kind: 'punctuation', text: prefix });
    tokens.push({ kind: 'key', text: key! });
    tokens.push({ kind: 'punctuation', text: colon! });
    if (rest) tokens.push(...tokenizeYamlValue(rest));
    return tokens;
  }

  // Plain list item (`  - value`)
  const listMatch = /^(\s*-\s+)([\s\S]*)$/.exec(line);
  if (listMatch) {
    return [
      { kind: 'punctuation', text: listMatch[1]! },
      ...tokenizeYamlValue(listMatch[2]!),
    ];
  }

  return [{ kind: 'plain', text: line }];
}

function tokenizeJsonLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const re =
    /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],:])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: 'plain', text: line.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      if (match[2] !== undefined) {
        tokens.push({ kind: 'key', text: match[1] });
        tokens.push({ kind: 'punctuation', text: match[2] });
      } else {
        tokens.push({ kind: 'string', text: match[1] });
      }
    } else if (match[3] !== undefined) {
      tokens.push({ kind: 'number', text: match[3] });
    } else if (match[4] !== undefined) {
      tokens.push({ kind: 'keyword', text: match[4] });
    } else if (match[5] !== undefined) {
      tokens.push({ kind: 'punctuation', text: match[5] });
    }
    lastIndex = re.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ kind: 'plain', text: line.slice(lastIndex) });
  }
  return tokens.length > 0 ? tokens : [{ kind: 'plain', text: '' }];
}

function tokenizeShellLine(line: string): CodeToken[] {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) {
    return [{ kind: 'comment', text: line }];
  }

  const tokens: CodeToken[] = [];
  const re = /("(?:\\.|[^"\\])*"|'[^']*')|(\s+#.*$)|(--?[A-Za-z0-9][A-Za-z0-9_-]*(?:=[^\s]+)?)|(\s+)|([^\s"']+)/g;
  let match: RegExpExecArray | null;
  let seenWord = false;

  while ((match = re.exec(line)) !== null) {
    if (match[1] !== undefined) {
      tokens.push({ kind: 'string', text: match[1] });
      seenWord = true;
    } else if (match[2] !== undefined) {
      tokens.push({ kind: 'comment', text: match[2] });
    } else if (match[3] !== undefined) {
      tokens.push({ kind: 'flag', text: match[3] });
      seenWord = true;
    } else if (match[4] !== undefined) {
      tokens.push({ kind: 'plain', text: match[4] });
    } else if (match[5] !== undefined) {
      const word = match[5];
      if (!seenWord) {
        tokens.push({ kind: 'key', text: word });
        seenWord = true;
      } else if (word === '|' || word === '&&' || word === '||' || word === ';') {
        tokens.push({ kind: 'punctuation', text: word });
        seenWord = false;
      } else {
        tokens.push({ kind: 'plain', text: word });
      }
    }
  }

  return tokens.length > 0 ? tokens : [{ kind: 'plain', text: '' }];
}

export function tokenizeCode(code: string, language?: string): CodeToken[][] {
  const lang = normalizeCodeLanguage(language);
  const lines = code.split('\n');
  return lines.map((line) => {
    switch (lang) {
      case 'yaml':
        return tokenizeYamlLine(line);
      case 'json':
        return tokenizeJsonLine(line);
      case 'shell':
        return tokenizeShellLine(line);
      case 'text':
        return [{ kind: 'plain', text: line }];
    }
  });
}
