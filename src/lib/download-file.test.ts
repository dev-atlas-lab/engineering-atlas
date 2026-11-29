import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  downloadTextFile,
  inferFileLanguage,
  sanitizeDownloadFilename,
} from './download-file';

describe('download-file utilities', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sanitizes filenames while preserving normal names and extensions', () => {
    expect(sanitizeDownloadFilename('deployment.yaml')).toBe('deployment.yaml');
    expect(sanitizeDownloadFilename('manifests/app/pod.yml')).toBe('pod.yml');
    expect(sanitizeDownloadFilename('..\\secret\\config.json')).toBe('config.json');
    expect(sanitizeDownloadFilename('..')).toBe('starter-file.txt');
  });

  it('infers CodeBlock language hints for common text-based lab formats', () => {
    expect(inferFileLanguage('pod.yaml')).toBe('yaml');
    expect(inferFileLanguage('values.yml')).toBe('yaml');
    expect(inferFileLanguage('policy.json')).toBe('json');
    expect(inferFileLanguage('setup.sh')).toBe('shell');
    expect(inferFileLanguage('verify.ps1')).toBe('shell');
    expect(inferFileLanguage('notes.txt')).toBe('text');
  });

  it('triggers a safe client-side Blob download preserving filename and revoking object URL', () => {
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const appendSpy = vi.spyOn(document.body, 'appendChild');

    const ok = downloadTextFile('manifests/pod.yaml', 'apiVersion: v1\nkind: Pod\n');
    expect(ok).toBe(true);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const createdBlob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(createdBlob).toBeInstanceOf(Blob);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const anchor = appendSpy.mock.calls[0]?.[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('pod.yaml');
    expect(anchor.href).toContain('blob:mock-url');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    vi.unstubAllGlobals();
  });

  it('returns false gracefully when URL.createObjectURL is unavailable', () => {
    vi.stubGlobal('URL', {});
    expect(downloadTextFile('token.txt', 'abc')).toBe(false);
    vi.unstubAllGlobals();
  });
});
