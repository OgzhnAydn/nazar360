import { useSyncExternalStore } from 'react';
import type { Observation } from '@/lib/api';

/** Customer-approved takedown requests, kept in this browser only (no real submission service). */
export type Intervention = { domain: string; risk: number; requestedAt: string };
const KEY = 'mirleon-interventions';
let cache: Intervention[] | null = null;
const listeners = new Set<() => void>();
const empty: Intervention[] = [];

function read(): Intervention[] {
  if (typeof window === 'undefined') return empty;
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { cache = []; }
  return cache!;
}
function write(next: Intervention[]) {
  cache = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach(l => l());
}
export function requestIntervention(items: { domain: string; risk: number }[]) {
  const now = new Date().toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const current = read();
  const add = items.filter(it => !current.some(c => c.domain === it.domain)).map(it => ({ domain: it.domain, risk: it.risk, requestedAt: now }));
  write([...add, ...current]);
}
export function useInterventions() {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, read, () => empty);
}
/** Active addresses with risk 70+ that still wait for the customer's approval. */
export function pendingApprovals(done: Intervention[], obs: Observation[]) {
  return obs.filter(o => o.status === 'Aktif tehdit' && o.risk >= 70 && !done.some(d => d.domain === o.domain)).sort((a, b) => b.risk - a.risk);
}
