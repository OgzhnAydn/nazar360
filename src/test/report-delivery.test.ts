import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// CSV fields may contain delimiters; parse quoted cells rather than splitting blindly.
function cells(line: string) {
  const values: string[] = [];
  let value = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') { value += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === ';' && !quoted) { values.push(value); value = ''; }
    else value += char;
  }
  values.push(value);
  return values;
}
describe('International evidence delivery rules', () => {
  const lines = readFileSync('public/reports/mirleon-ioc-MLR-TR-2026-01.csv', 'utf8')
    .replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const header = cells(lines[0] ?? '');
  const records = lines.slice(1).map(line => Object.fromEntries(cells(line).map((v, i) => [header[i], v])));
  it('keeps the source cutoff distinct from unknown first and last observation times', () => {
    expect(records).toHaveLength(7);
    expect(records[0]?.source_cutoff_utc).toBe('2026-10-08T07:17:00Z');
    expect(records.every(r => r.observed_utc === '' && r.first_seen_utc === '' && r.last_seen_utc === '')).toBe(true);
  });
  it('never recommends blocking shared IP, ASN or network ranges', () => {
    const shared = records.filter(r => ['ipv4', 'asn', 'cidr'].includes(r.type));
    expect(shared).toHaveLength(4);
    expect(shared.every(r => r.block_recommended === 'hayır')).toBe(true);
    expect(records.find(r => r.type === 'domain')?.block_recommended).toBe('değerlendir');
  });
  it('delivers every record with the complete CSV field set', () => {
    expect(header).toHaveLength(12);
    for (const line of lines.slice(1)) expect(cells(line)).toHaveLength(12);
  });
});