import { describe, it, expect } from 'vitest';
import { evidenceSchemas, missingEvidence } from '@/lib/evidence';

describe('Evidence entry', () => {
  it('marks all four evidence items missing when nothing is entered', () => {
    expect(missingEvidence({})).toEqual(['screenshot', 'finalUrl', 'registrar', 'registeredAt']);
  });
  it('requires a source and detection time for every entry', () => {
    expect(evidenceSchemas.registrar.safeParse({ value: 'DotPH', source: '', detectedAt: '' }).success).toBe(false);
    expect(evidenceSchemas.registrar.safeParse({ value: 'DotPH', source: 'RDAP', detectedAt: '2026-10-11T10:00' }).success).toBe(true);
  });
  it('rejects a final redirect that is not a valid address', () => {
    expect(evidenceSchemas.finalUrl.safeParse({ value: 'not a url', source: 'urlscan', detectedAt: '2026-10-11T10:00' }).success).toBe(false);
  });
});
