import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, Copy, Check, Download, ShieldCheck, ShieldAlert, AlertTriangle, Info, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { fetchResmiSaglik, goreliZaman, type VarlikSaglik } from '@/lib/api';
import { useBrand } from '@/lib/brand';

// RESMİ ADRESLER — tasarım aynı (scope-line + official-grid); kullanışlılık eklendi:
//  • her adresin SAĞLIĞI (DNS + sertifika + kara liste; dürüst "doğrulanamadı")
//  • sertifikaya kalan gün + veren, son kontrol zamanı
//  • tek tık kopyala / listeyi kopyala / .txt indir (müşteri listeyi çalışanlarına dağıtır)
//  • keşfedilen (onay bekleyen) adresler ayrı blokta
//  • "bu adresleri taklit eden N site yayında" → Sahte adresler bağlantısı
const DURUM: Record<VarlikSaglik['durum'], { etiket: string; tone: 'ok' | 'warning' | 'danger' | ''; Icon: typeof ShieldCheck }> = {
  saglikli: { etiket: 'Ayakta', tone: 'ok', Icon: ShieldCheck },
  dikkat: { etiket: 'Dikkat', tone: 'warning', Icon: AlertTriangle },
  dogrulanamadi: { etiket: 'Doğrulanamadı', tone: '', Icon: Info },
  sorunlu: { etiket: 'Sorunlu', tone: 'danger', Icon: ShieldAlert },
};

const ZAMAN_ASIMI_MS = 25_000;

function kopyala(metin: string): Promise<boolean> {
  try { return navigator.clipboard.writeText(metin).then(() => true, () => false); } catch { return Promise.resolve(false); }
}
function indir(ad: string, metin: string) {
  const b = new Blob(['﻿' + metin], { type: 'text/plain;charset=utf-8' });
  const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
}

function KopyaTus({ metin, etiket = 'Kopyala' }: { metin: string; etiket?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Button variant="ghost" size="sm" className="of-copy" onClick={async (e) => { e.preventDefault(); e.stopPropagation(); if (await kopyala(metin)) { setOk(true); setTimeout(() => setOk(false), 1600); } }} aria-label={`${metin} kopyala`}>
      {ok ? <Check /> : <Copy />}<span>{ok ? 'Kopyalandı' : etiket}</span>
    </Button>
  );
}

export function OfficialAddresses() {
  const { customer, official, observations } = useBrand();
  const { data, isLoading: sorguSuruyor, isFetching, refetch } = useQuery({ queryKey: ['resmi-saglik', customer.anahtar], queryFn: () => fetchResmiSaglik(customer.anahtar), enabled: !!customer.anahtar, staleTime: 300_000, retry: 0 });
  // Zaman aşımı: sağlık servisi yavaşsa "Kontrol ediliyor…" sonsuza kadar kalmasın. 25 sn sonra dürüstçe
  // "tamamlanamadı" deriz ve yeniden deneme tuşu sunarız. Her yeni denemede sayaç baştan başlar.
  const [zamanAsimi, setZamanAsimi] = useState(false);
  const [deneme, setDeneme] = useState(0);
  const bekliyor = isFetching && !data;
  useEffect(() => {
    setZamanAsimi(false);
    if (!bekliyor) return;
    const t = setTimeout(() => setZamanAsimi(true), ZAMAN_ASIMI_MS);
    return () => clearTimeout(t);
  }, [bekliyor, deneme, customer.anahtar]);
  const yenidenDene = () => { setDeneme(n => n + 1); void refetch(); };
  const isLoading = sorguSuruyor && !zamanAsimi;
  const saglik = new Map((data?.varliklar ?? []).map(v => [v.domain, v]));
  const yayinda = observations.filter(o => o.durum === 'aktif-tuzak' || o.durum === 'canli').length;
  const listeMetni = official.map(o => `https://${o.domain}`).join('\n');
  const ozet = data?.ozet;

  return <>
    <div className="scope-line">
      <ShieldCheck size={16} /><strong>{official.length} resmi adres</strong><span>{customer.name}</span>
      {ozet && ozet.toplam > 0 && <span className="of-ozet">
        <i className="dot ok" /> {ozet.saglikli} ayakta
        {ozet.dikkat > 0 && <><i className="dot warning" /> {ozet.dikkat} dikkat / doğrulanamadı</>}
        {ozet.sorunlu > 0 && <><i className="dot danger" /> {ozet.sorunlu} sorunlu</>}
        {data?.guncelleme && <span className="of-zaman">· kontrol {goreliZaman(data.guncelleme)}</span>}
      </span>}
      {isLoading && <span className="of-zaman">sağlık kontrol ediliyor…</span>}
      {zamanAsimi && !data && <span className="of-zaman of-asim">Kontrol tamamlanamadı (zaman aşımı) —
        <Button variant="ghost" size="sm" className="of-copy" onClick={yenidenDene}><RotateCw /><span>Yeniden dene</span></Button>
      </span>}
      <span className="of-actions">
        <KopyaTus metin={listeMetni} etiket="Listeyi kopyala" />
        <Button variant="ghost" size="sm" className="of-copy" onClick={() => indir(`${customer.anahtar}-resmi-adresler.txt`, `${customer.name} — resmî adresler (MirLeon doğrulamalı)\n\n${listeMetni}\n\nBu listede olmayan her "${customer.name}" adresi şüphelidir.`)}><Download /><span>Liste indir</span></Button>
      </span>
    </div>

    <div className="official-grid">
      {official.map(r => {
        const v = saglik.get(r.domain);
        const d = v ? DURUM[v.durum] : null;
        const Icon = d?.Icon ?? Info;
        return (
          <div key={r.domain} className="of-card">
            <span className="tag verified">{r.label === 'Resmi' ? 'Resmi' : `Resmi · ${r.label}`}</span>
            <span className="mono">{r.domain}</span>
            <span className={`of-durum ${d?.tone ?? ''}`} title={v?.not}>
              <Icon size={13} />{d ? d.etiket : isLoading ? 'Kontrol ediliyor…' : zamanAsimi ? 'Kontrol tamamlanamadı (zaman aşımı)' : 'Sağlık verisi yok'}
            </span>
            {v && <span className="of-detay">
              {v.certGun !== null ? `Sertifika ${v.certGun <= 0 ? 'süresi dolmuş' : `${v.certGun} gün geçerli`}${v.certVeren ? ` · ${v.certVeren}` : ''}` : 'Sertifika okunamadı'}
            </span>}
            <span className="of-card-actions">
              <KopyaTus metin={`https://${r.domain}`} />
              <a href={`https://${r.domain}`} target="_blank" rel="noreferrer" aria-label={`${r.domain} adresini yeni sekmede aç`}>Aç <ArrowUpRight /></a>
            </span>
          </div>
        );
      })}
    </div>

    {(data?.kesfedilen?.length ?? 0) > 0 && <section className="of-sec">
      <div className="section-title"><div><h2>Keşfedilen adresler</h2><p>Sertifika ve DNS kayıtlarında size ait görünen, listeye eklenmemiş adresler. Onayınızla resmî listeye girer.</p></div></div>
      <div className="official-grid">
        {data!.kesfedilen.map(k => <div key={k.domain} className="of-card"><span className="tag">Onay bekliyor</span><span className="mono">{k.domain}</span><span className="of-detay">{k.aciklama}</span></div>)}
      </div>
    </section>}

    <section className="of-sec of-note">
      <div>
        <h3>Bu listeyi çalışanlarınızla ve müşterilerinizle paylaşın</h3>
        <p>Listede olmayan her “{customer.name}” adresi şüphelidir. Şu an bu adresleri taklit eden <Link to="/tehditler"><b>{yayinda} site yayında</b></Link>.</p>
      </div>
      <p className="dp-muted">Sağlık kontrolü bizim erişim noktamızdan yapılır; resmî sitenin bize 403/404 vermesi “çökmüş” anlamına gelmez, bu yüzden en fazla “doğrulanamadı” deriz. Listeye adres eklemek ya da çıkarmak için MirLeon ekibine yazın.</p>
    </section>
  </>;
}
