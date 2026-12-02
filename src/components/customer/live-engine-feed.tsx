import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCtAkis, type CtAkisSatir } from '@/lib/api';
import { useBrand } from '@/lib/brand';

type Satir = CtAkisSatir & { _new?: boolean };
const key = (s: CtAkisSatir) => `${s.i}-${s.domain}`;

const fmtBig = (n?: number) => {
  if (n == null) return '—';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
};

/**
 * CANLI TESPİT — sertifika motoru akışı (CertStream firehose). Motor dünyadaki her yeni TLS
 * sertifikasını tarar: yeşil [YÜKLENDİ] yeni gelen, mavi [KONTROL] kontrol edilip temiz çıkan,
 * KIRMIZI [YAKALANDI] markanızı taklit eden gerçek adres. Veri canlı backend (/api/ct-akis).
 */
export function LiveEngineFeed() {
  const { customer } = useBrand();
  const marka = customer.name.trim().toLocaleLowerCase('tr');
  const { data } = useQuery({ queryKey: ['ct-akis'], queryFn: fetchCtAkis, refetchInterval: 4000, staleTime: 2000, retry: 0 });
  const [rows, setRows] = useState<Satir[]>([]);
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    const akis = data?.akis ?? [];
    if (!akis.length) return;
    const yeni = akis.filter(s => !seen.current.has(key(s)));
    if (!yeni.length) return;
    for (const s of yeni) seen.current.add(key(s));
    setRows(prev => [...yeni.map(s => ({ ...s, _new: true })), ...prev.map(s => ({ ...s, _new: false }))].slice(0, 50));
  }, [data]);

  const benim = (s: Satir) => !!s.marka && s.marka.trim().toLocaleLowerCase('tr') === marka;
  const yakalanan = rows.filter(benim).length;

  return (
    <section className="tm-panel feed engine" aria-labelledby="engine-title">
      <header className="feed-head">
        <div>
          <h2 id="engine-title"><i className="feed-dot" />Canlı Tespit</h2>
          <p><span className="t-load">[YÜKLENDİ]</span> <span className="t-check">[KONTROL]</span> <span className="t-hit">[YAKALANDI]</span> · yalnız {customer.name} markası</p>
        </div>
        <div className="feed-stats">
          <div><strong>{fmtBig(data?.toplam)}</strong><small>taranan sertifika</small></div>
          <div><strong className="hit">{yakalanan}</strong><small>akışta yakalanan</small></div>
        </div>
      </header>
      <div className="feed-rows">
        {rows.map(s => {
          const tur = benim(s) ? 'hit' : s._new ? 'load' : 'check';
          const etiket = tur === 'hit' ? '[YAKALANDI]' : tur === 'load' ? '[YÜKLENDİ]' : '[KONTROL]';
          const etiketCls = tur === 'hit' ? 't-hit' : tur === 'load' ? 't-load' : 't-check';
          return (
            <div key={key(s)} className={`feed-row ${tur}`}>
              <span className={etiketCls}>{etiket}</span>
              <span className="dom">{s.domain}</span>
              {benim(s) && <span className="chip">{customer.name}</span>}
            </div>
          );
        })}
        {rows.length === 0 && <div className="feed-row empty">Motor başlatılıyor; sertifika akışı birazdan görünecek…</div>}
      </div>
      <p className="feed-legend"><span className="t-load">Yeşil</span> yeni yüklenen sertifika, <span className="t-check">mavi</span> kontrol edilip temiz çıkan; motor sürekli çalışır. <span className="t-hit">Kırmızı</span> satır markanızı taklit eden gerçek bir adresin yakalandığı andır.</p>
    </section>
  );
}
