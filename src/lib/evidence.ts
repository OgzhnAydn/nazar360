import { useEffect, useState } from 'react';
import { z } from 'zod';

export const evidenceFields = [
  { key: 'screenshot', label: 'Ekran görüntüsü', hint: 'Sitenin zaman damgalı görüntüsü (PNG/JPG, en fazla 2 MB).' },
  { key: 'finalUrl', label: 'Son yönlendirme adresi', hint: 'Ziyaretçinin en son ulaştığı tam adres.' },
  { key: 'registrar', label: 'Kayıt firması', hint: 'Alan adını satan kayıt firması (RDAP/WHOIS).' },
  { key: 'registeredAt', label: 'Kayıt tarihi', hint: 'Alan adının ilk kayıt edildiği tarih.' },
] as const;
export type EvidenceKey = (typeof evidenceFields)[number]['key'];

const meta = { source: z.string().trim().min(1, 'Kaynak gerekli').max(120, 'En fazla 120 karakter'), detectedAt: z.string().min(1, 'Tespit zamanı gerekli') };
export const evidenceSchemas = {
  screenshot: z.object({ value: z.string().startsWith('data:image/', 'Görsel dosyası seçin').max(2_800_000, 'Dosya 2 MB’tan büyük'), ...meta }),
  finalUrl: z.object({ value: z.string().trim().url('Geçerli bir adres girin (https://…)').max(500), ...meta }),
  registrar: z.object({ value: z.string().trim().min(2, 'Kayıt firması gerekli').max(120), ...meta }),
  registeredAt: z.object({ value: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçerli bir tarih seçin'), ...meta }),
};
export type EvidenceEntry = { value: string; source: string; detectedAt: string };
export type EvidenceState = Partial<Record<EvidenceKey, EvidenceEntry>>;

const KEY = 'mirleon-evidence-MLR-TR-2026-01';
export function missingEvidence(s: EvidenceState) { return evidenceFields.filter(f => !s[f.key]).map(f => f.key); }

export function useEvidence() {
  const [state, setState] = useState<EvidenceState>({});
  useEffect(() => { try { setState(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* ignore */ } }, []);
  const save = (next: EvidenceState) => { setState(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* quota */ } };
  return {
    state,
    set: (k: EvidenceKey, e: EvidenceEntry) => save({ ...state, [k]: e }),
    clear: (k: EvidenceKey) => { const n = { ...state }; delete n[k]; save(n); },
  };
}
