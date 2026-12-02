import { describe, expect, it } from 'vitest';
import { customer, observations, summarize, extensionGroups, raporUrl, reportInfo } from '@/lib/customer-data';
describe('Customer observation scope', () => {
  it('keeps the reference 49 observation summary separate from 8 supplied records', () => {
    expect(customer.reference.total).toBe(49);
    expect(summarize(observations)).toEqual({ total: 8, active: 4, review: 1, watch: 3, highest: 100 });
  });
  it('does not add new, reported and closed counts to observation lifecycle totals', () => {
    expect(customer.reference.active + customer.reference.review + customer.reference.watch).toBe(49);
    expect(summarize(observations).total).toBe(8);
  });
  it('counts unique domains for extension distribution', () => {
    const groups = extensionGroups([...observations, ...observations]);
    expect(groups.find(g => g.name === '.sbs')?.count).toBe(3);
    expect(groups.reduce((total,g) => total + g.count,0)).toBe(8);
  });
  it('does not treat HTTP 403 as a closed observation', () => {
    expect(observations.find(r => r.access === 'HTTP 403')?.status).toBe('Aktif tehdit');
  });
  it('builds the dynamic report URL for a given address and brand', () => {
    expect(raporUrl('basvuru-toki.com', 'toki')).toMatch(/\/api\/editoryal-rapor\?domain=basvuru-toki\.com&marka=toki$/);
  });
  it('describes the dynamic report structure without brand-specific values', () => {
    expect(reportInfo.pages).toBe(13);
    expect(reportInfo.sections.length).toBeGreaterThanOrEqual(8);
    expect(reportInfo.sections[0]?.title).toBe('Yönetici özeti');
  });
});
import { analyzeObservation } from '@/lib/customer-data';
describe('Selected address analysis', () => {
  const o = { domain: 'toki-basvurubilgisistem.click', risk: 100, status: 'Aktif tehdit' as const, access: 'HTTP 403' };
  it('detects brand name on a non-official domain', () => {
    const a = analyzeObservation(o, {});
    expect(a.brandInName).toBe(true); expect(a.isOfficial).toBe(false);
  });
  it('keeps unknown maturity stages unknown', () => {
    const a = analyzeObservation(o, {});
    expect(a.current).toBe(-1); expect(a.stages.every(s => s.done === null)).toBe(true);
  });
  it('current stage is the last confirmed one', () => {
    expect(analyzeObservation(o, { registered: '2025-11-14', dns: true, tls: true, live: true, brandAssets: true, loginForm: false }).current).toBe(4);
  });
  it('computes domain age from registration date', () => {
    expect(analyzeObservation(o, { registered: '2025-11-14' }, '2026-10-09').ageDays).toBe(329);
  });
  it('official subdomains are not flagged', () => {
    expect(analyzeObservation({ domain: 'talep.toki.gov.tr', risk: 0, status: 'İzlemede' }, {}).evidence).toHaveLength(0);
  });
});
