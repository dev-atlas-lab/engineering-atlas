// Safe browser-side text file download and filename/language helpers.
// Zero backend, zero external dependencies.

const MIME_BY_EXTENSION: Record<string, string> = {
  yaml: 'application/x-yaml;charset=utf-8',
  yml: 'application/x-yaml;charset=utf-8',
  json: 'application/json;charset=utf-8',
  sh: 'text/x-shellscript;charset=utf-8',
  bash: 'text/x-shellscript;charset=utf-8',
  ps1: 'text/plain;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
};

/** Returns a safe download filename (basename only, stripping any directory
 *  prefix or path traversal characters while preserving normal filenames). */
export function sanitizeDownloadFilename(filename: string): string {
  const normalized = filename.replace(/\\/g, '/');
  const lastSegment = normalized.split('/').filter(Boolean).pop() ?? 'starter-file.txt';
  const cleaned = lastSegment.replace(/[^\w.-]/g, '_');
  return cleaned.length > 0 && cleaned !== '.' && cleaned !== '..' ? cleaned : 'starter-file.txt';
}

/** Infers a CodeBlock language hint from a starter file's extension. */
export function inferFileLanguage(filename: string): 'yaml' | 'json' | 'shell' | 'text' {
  const lower = filename.trim().toLowerCase();
  const ext = lower.includes('.') ? lower.split('.').pop() ?? '' : '';
  if (ext === 'yaml' || ext === 'yml') return 'yaml';
  if (ext === 'json') return 'json';
  if (ext === 'sh' || ext === 'bash' || ext === 'zsh' || ext === 'ps1') return 'shell';
  return 'text';
}

/** Triggers a safe client-side browser download of a text file using Blob +
 *  URL.createObjectURL. Returns true if the download was initiated. */
export function downloadTextFile(filename: string, content: string): boolean {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  const safeName = sanitizeDownloadFilename(filename);
  const ext = safeName.includes('.') ? safeName.split('.').pop()!.toLowerCase() : 'txt';
  const mimeType = MIME_BY_EXTENSION[ext] ?? 'text/plain;charset=utf-8';

  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = safeName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } finally {
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
