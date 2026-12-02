import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { evidenceFields, evidenceSchemas, missingEvidence, useEvidence, type EvidenceKey } from '@/lib/evidence';

const fmt = (v: string) => { const d = new Date(v); return isNaN(+d) ? v : d.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }); };

function Field({ k, label, hint, onSave }: { k: EvidenceKey; label: string; hint: string; onSave: (e: { value: string; source: string; detectedAt: string }) => void }) {
  const [value, setValue] = useState(''); const [source, setSource] = useState(''); const [detectedAt, setDetectedAt] = useState(''); const [err, setErr] = useState('');
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const r = evidenceSchemas[k].safeParse({ value, source, detectedAt });
    if (!r.success) { setErr(r.error.issues[0]?.message ?? 'Geçersiz'); return; }
    setErr(''); onSave(r.data);
  };
  const onFile = (f?: File) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { setErr('Dosya 2 MB’tan büyük'); return; }
    const rd = new FileReader(); rd.onload = () => setValue(String(rd.result)); rd.readAsDataURL(f);
  };
  return (
    <form className="ev-form" onSubmit={submit} aria-label={label}>
      <p className="ev-hint">{hint}</p>
      <label><span>{label}</span>
        {k === 'screenshot' ? <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => onFile(e.target.files?.[0])} />
          : k === 'registeredAt' ? <input type="date" value={value} onChange={e => setValue(e.target.value)} />
          : <input type={k === 'finalUrl' ? 'url' : 'text'} maxLength={k === 'finalUrl' ? 500 : 120} placeholder={k === 'finalUrl' ? 'https://…' : 'Örn. firma adı'} value={value} onChange={e => setValue(e.target.value)} />}
      </label>
      <div className="ev-row">
        <label><span>Kaynak</span><input type="text" maxLength={120} placeholder="Örn. RDAP, urlscan, analist" value={source} onChange={e => setSource(e.target.value)} /></label>
        <label><span>Tespit zamanı</span><input type="datetime-local" value={detectedAt} onChange={e => setDetectedAt(e.target.value)} /></label>
      </div>
      {err && <p className="ev-err" role="alert">{err}</p>}
      <Button type="submit" className="cds-btn cds-secondary">Kanıtı kaydet</Button>
    </form>
  );
}

export function EvidenceForm() {
  const { state, set, clear } = useEvidence();
  const missing = missingEvidence(state);
  return (
    <section className="rep-card rep-scope ev">
      <div className="ev-head"><h3>Kanıt girişi</h3><span className={`ev-count ${missing.length ? 'miss' : 'ok'}`}>{missing.length ? `${missing.length}/${evidenceFields.length} kanıt eksik` : 'Tüm kanıtlar girildi'}</span></div>
      <p className="dp-muted">Kaldırma talebi için kayıt firmalarının istediği asgari kanıtlar. Girdiğiniz bilgiler yalnız bu tarayıcıda saklanır; rapora otomatik eklenmez.</p>
      <ol className="ev-list">
        {evidenceFields.map(f => {
          const e = state[f.key];
          return (
            <li key={f.key} className={e ? 'has' : 'miss'}>
              <div className="ev-title">{e ? <CheckCircle2 /> : <AlertTriangle />}<strong>{f.label}</strong><em>{e ? 'Girildi' : 'Eksik kanıt'}</em></div>
              {e ? (
                <div className="ev-done">
                  {f.key === 'screenshot' ? <img src={e.value} alt="Kanıt ekran görüntüsü" /> : <code>{f.key === 'registeredAt' ? new Date(e.value).toLocaleDateString('tr-TR') : e.value}</code>}
                  <dl><div><dt>Kaynak</dt><dd>{e.source}</dd></div><div><dt>Tespit zamanı</dt><dd>{fmt(e.detectedAt)}</dd></div></dl>
                  <Button variant="ghost" className="cds-btn cds-tertiary" onClick={() => clear(f.key)}>Kaldır <Trash2 size={16} /></Button>
                </div>
              ) : <Field k={f.key} label={f.label} hint={f.hint} onSave={v => set(f.key, v)} />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
