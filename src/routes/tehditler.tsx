import { createFileRoute, Link } from '@tanstack/react-router';
import { useState, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  Download,
  Eye,
  FileText,
  Info,
  LayoutGrid,
  LockKeyhole,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WorkspaceShell } from '@/components/customer/workspace-shell';
import { requestIntervention, useInterventions } from '@/lib/interventions';
import { DetailPanel } from '@/components/customer/detail-panel';
import { LiveEngineFeed } from '@/components/customer/live-engine-feed';
import { ingestUrlscan, ingestTyposquat, canliDurum, goreliZaman, yayindaMi } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { summarize, openTechnicalReport, type Status, type Observation } from '@/lib/customer-data';
import { useBrand } from '@/lib/brand';

export const Route = createFileRoute('/tehditler')({
  head: () => ({
    meta: [
      { title: 'MIRLEON | Tehdit Merkezi' },
      { name: 'description', content: 'Markanızı taklit eden alan adlarını risk sırasıyla inceleyin.' },
      { property: 'og:title', content: 'MIRLEON | Tehdit Merkezi' },
      { property: 'og:description', content: 'Öncelikli tehditler, risk gerekçeleri ve resmi adresler tek ekranda.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: Index,
});

// SEKMELER — kullanıcının NE YAPMASI gerektiğine göre; her site tam olarak BİR sekmededir.
//   bekliyor    : taklit olduğu güçlü ve işlem önerilen (durum "Aktif tehdit")
//   inceleniyor : karar henüz verilmedi (iş bizde)
//   izleniyor   : şu an zararsız (park/boş/düşük risk) — gözümüz üstünde
//   kapali      : şu an açılmayan
// "Elendi" sekme değildir: listenin altındaki tek satırdan açılır.
type Sekme = 'bekliyor' | 'inceleniyor' | 'izleniyor' | 'kapali' | 'elendi';
const SEKMELER: { id: Exclude<Sekme, 'elendi'>; ad: string; aciklama: string }[] = [
  { id: 'bekliyor', ad: 'İşlem bekliyor', aciklama: 'Markanızı taklit ettiği güçlü olan siteler. Bir siteye tıklayıp kapatma talebi gönderebilirsiniz.' },
  { id: 'inceleniyor', ad: 'İnceleniyor', aciklama: 'Henüz karar verilmemiş siteler. İnceleme bizde; sonuçlanınca ilgili sekmeye geçer.' },
  { id: 'izleniyor', ad: 'İzleniyor', aciklama: 'Şu an zararsız görünen siteler (boş, park edilmiş ya da düşük riskli). Durumu değişirse “İşlem bekliyor”a çıkar.' },
  { id: 'kapali', ad: 'Yayında değil', aciklama: 'Şu an açılmayan siteler. Yeniden yayına girerse listede yerini alır.' },
];
const sekmeMi = (o: Observation, s: Sekme) =>
  s === 'bekliyor' ? o.status === 'Aktif tehdit'
  : s === 'inceleniyor' ? o.status === 'İnceleniyor'
  : s === 'kapali' ? o.status === 'İzlemede' && o.durum === 'yayinda-degil'
  : s === 'izleniyor' ? o.status === 'İzlemede' && o.durum !== 'yayinda-degil'
  : true;
const sekmeAdi = (o: Observation) => SEKMELER.find(x => sekmeMi(o, x.id))?.ad ?? '';
const mapSpots = [[50, 14], [80, 30], [86, 64], [62, 84], [30, 82], [12, 56], [18, 24], [38, 34]];

const level = (risk: number) => (risk >= 70 ? 'high' : risk >= 50 ? 'mid' : 'low');
const statusTone = (status: Status) => (status === 'Aktif tehdit' ? 'danger' : status === 'İnceleniyor' ? 'warning' : '');

// RADYAL YERLEŞİM — SİTE bazlı; halka = risk (iç: yüksek). Halka içinde eşit açı, sonra PİKSEL düzeyinde
// çakışma giderme (etiket kutuları birbirini iter, halkaya ve merkeze mesafe korunur). Dar haritada "kompakt":
// yalnız puan rozeti, etiket üzerine gelince/seçilince.
type Nokta = { item: Observation; x: number; y: number; sol: boolean };
function radyalYerlesim(items: Observation[], W: number, kompakt: boolean): Nokta[] {
  const cx = W / 2, cy = W / 2;
  const bw = kompakt ? 40 : 176, bh = 30;             // düğüm kutusu (px)
  const halkalar = [{ r: .26, esik: (o: Observation) => o.risk >= 70 }, { r: .36, esik: (o: Observation) => o.risk >= 50 && o.risk < 70 }, { r: .46, esik: (o: Observation) => o.risk < 50 }];
  const pts: { item: Observation; x: number; y: number; tr: number }[] = [];
  halkalar.forEach((h, hi) => {
    const grup = items.filter(h.esik); const n = grup.length; if (!n) return;
    grup.forEach((item, i) => { const a = ((i + .5) / n) * Math.PI * 2 - Math.PI / 2 + hi * .5; const r = h.r * W; pts.push({ item, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, tr: r }); });
  });
  const minMerkez = 52 + bh / 2;                       // merkez rozeti (84px) + pay
  for (let it = 0; it < 120; it++) {
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i]!, b = pts[j]!; let dx = b.x - a.x, dy = b.y - a.y;
      const ox = bw - Math.abs(dx), oy = bh - Math.abs(dy);
      if (ox > 0 && oy > 0) {                          // çakışıyor → en küçük eksende it
        if (ox / bw < oy / bh) { const k = Math.sign(dx || 1) * ox / 2; a.x -= k; b.x += k; } else { const k = Math.sign(dy || 1) * oy / 2; a.y -= k; b.y += k; }
      }
    }
    for (const q of pts) {                             // halkaya hafif dön + merkezden uzak dur + sınır
      const dx = q.x - cx, dy = q.y - cy; const d = Math.hypot(dx, dy) || 1;
      const hedef = Math.max(q.tr, minMerkez); q.x += (hedef - d) * .06 * dx / d; q.y += (hedef - d) * .06 * dy / d;
      q.x = Math.min(W - bw / 2, Math.max(bw / 2, q.x)); q.y = Math.min(W - bh / 2, Math.max(bh / 2, q.y));
    }
  }
  return pts.map(q => ({ item: q.item, x: q.x / W * 100, y: q.y / W * 100, sol: q.x < cx }));
}

function Index() {
  const { customer, observations, elenenler, siteler, elenenSiteler } = useBrand();
  const anahtar = customer.anahtar;
  const qc = useQueryClient();
  // urlscan KAYNAK ingestion — marka seçilince dünyadaki taramaları süzüp gerçek taklitleri aday
  // hattına yazar (arka planda). Yeni aday yazıldıysa "Sahte adresler" listesini tazele.
  useEffect(() => {
    if (!customer.anahtar) return;
    let alive = true;
    Promise.all([ingestUrlscan(customer.anahtar), ingestTyposquat(customer.anahtar)])
      .then(([u, t]) => { if (alive && (u.kaydedilen > 0 || t.kaydedilen > 0)) qc.invalidateQueries({ queryKey: ['adaylar', customer.anahtar] }); });
    return () => { alive = false; };
  }, [customer.anahtar, qc]);
  const [selected, setSelected] = useState<Observation>({ domain: '', risk: 0, status: 'İzlemede' });
  useEffect(() => { const first = observations[0]; if (first && !observations.some(o => o.domain === selected.domain) && !elenenler.some(o => o.domain === selected.domain)) setSelected(first); }, [observations, elenenler, selected.domain]);
  const [sekme, setSekme] = useState<Sekme>('bekliyor');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'Tablo' | 'Harita'>('Tablo');
  const [sort, setSort] = useState<'yeni' | 'risk'>('yeni');
  const [modal, setModal] = useState<'report' | 'help' | 'notifications' | null>(null);
  // AYRAÇ — liste/konsol genişliği sürüklenerek ayarlanır (yüzde), tarayıcıda hatırlanır; çift tık = varsayılan.
  const VARSAYILAN_ORAN = 42;
  const [oran, setOran] = useState(VARSAYILAN_ORAN);
  const oranRef = useRef(VARSAYILAN_ORAN);
  const gridRef = useRef<HTMLDivElement>(null);
  // Harita genişliği (px) — halka kapasitesi için ölçülür.
  const haritaRef = useRef<HTMLDivElement>(null);
  const [haritaW, setHaritaW] = useState(560);
  useEffect(() => { const el = haritaRef.current; if (!el) return; const olc = () => setHaritaW(el.clientWidth || 560); olc(); const ro = new ResizeObserver(olc); ro.observe(el); return () => ro.disconnect(); }, [view]);
  useEffect(() => { try { const v = Number(localStorage.getItem('mirleon-liste-oran')); if (v >= 25 && v <= 75) { setOran(v); oranRef.current = v; } } catch { /* yoksay */ } }, []);
  const oranKaydet = (v: number) => { oranRef.current = v; setOran(v); };
  const ayracSurukle = (e: React.PointerEvent) => {
    e.preventDefault(); const g = gridRef.current; if (!g) return; const r = g.getBoundingClientRect();
    const move = (ev: PointerEvent) => oranKaydet(Math.min(75, Math.max(25, ((ev.clientX - r.left) / r.width) * 100)));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.style.cursor = ''; try { localStorage.setItem('mirleon-liste-oran', String(Math.round(oranRef.current))); } catch { /* yoksay */ } };
    document.body.style.cursor = 'col-resize'; window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const ayracKlavye = (e: React.KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); oranKaydet(Math.min(75, Math.max(25, oranRef.current + (e.key === 'ArrowLeft' ? -2 : 2)))); } };

  // TEK SAYI KAYNAĞI: bağlamdaki SİTE listesi (brand.tsx `grupla`). Sekme sayıları aynı listeden sayılır.
  const q = query.trim().toLowerCase();
  const say = (s: Sekme) => siteler.filter(g => sekmeMi(g.temsilci, s)).length;
  const kaynakSiteler = sekme === 'elendi' ? elenenSiteler : siteler;
  // Arama sekmeden bağımsızdır: aranan adres hangi sekmedeyse bulunur (satırda sekmesi yazar).
  const eslesen = kaynakSiteler.filter(({ temsilci: o, uyeler }) => (q ? uyeler.some(u => u.domain.toLowerCase().includes(q)) : sekme === 'elendi' || sekmeMi(o, sekme)));
  const gruplar = [...eslesen].sort((a, b) => (sort === 'risk' ? b.temsilci.risk - a.temsilci.risk : (b.temsilci.zaman ?? 0) - (a.temsilci.zaman ?? 0)));
  const filtered = gruplar.flatMap(g => g.uyeler);
  // Marka değişince ilk sekmeye dön; "İşlem bekliyor" boşsa dolu olan ilk sekmeyi aç (boş ekranla karşılamayalım).
  useEffect(() => { setSekme('bekliyor'); setQuery(''); }, [customer.anahtar]);
  useEffect(() => {
    if (sekme !== 'bekliyor' || !siteler.length || say('bekliyor') > 0) return;
    const ilk = (['inceleniyor', 'izleniyor', 'kapali'] as const).find(x => say(x) > 0);
    if (ilk) setSekme(ilk);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.anahtar, siteler.length]);
  // Sekme değişince sağdaki ayrıntı o sekmenin ilk sitesine geçsin (başka sekmenin sitesi açık kalmasın).
  useEffect(() => {
    const ilk = gruplar[0]?.temsilci;
    if (ilk && !gruplar.some(g => g.uyeler.some(u => u.domain === selected.domain))) setSelected(ilk);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sekme, gruplar.length]);
  // TELEFON: ayrıntı listenin altında değil, dokununca tam ekran açılır (yalnız kullanıcı dokunuşuyla; sekme
  // değişince otomatik seçim açmaz). Masaüstünde bu durumun görsel etkisi yoktur.
  const [mobilDetay, setMobilDetay] = useState(false);
  useEffect(() => { setMobilDetay(false); }, [sekme, customer.anahtar]);
  useEffect(() => {
    if (!mobilDetay) return;
    const dar = window.matchMedia('(max-width: 700px)').matches;
    if (!dar) return;
    const eski = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = eski; };
  }, [mobilDetay]);
  const loaded = summarize(observations);
  const done = useInterventions();
  const tone = level(selected.risk);
  const secGrup = [...siteler, ...elenenSiteler].find(g => g.uyeler.some(u => u.domain === selected.domain));
  const altAdresler = (secGrup?.uyeler ?? []).filter(u => u.domain !== selected.domain).map(u => u.domain);
  // BUGÜN ÖZETİ — genel bakışla AYNI referans sayıları (site bazlı).
  const ref = customer.reference;
  const gonderilen = ref.reported + done.filter(d => observations.some(o => o.domain === d.domain && !o.bildirildi)).length;
  const yayindaSite = gruplar.filter(g => g.uyeler.some(yayindaMi)).length;
  const parkSay = gruplar.filter(g => !g.uyeler.some(yayindaMi) && (g.temsilci.durum === 'park' || (g.temsilci.durum !== 'yayinda-degil' && g.temsilci.access))).length;
  const kapanmisSay = gruplar.filter(g => g.temsilci.durum === 'yayinda-degil').length;
  const inc = selected.inceleme;
  const incKaynak = inc?.kaynak === 'operator' ? 'uzman onayı' : 'otomatik inceleme';
  const note = inc?.karar === 'TAKLIT'
    ? { tone: 'danger', title: `Taklit doğrulandı (${incKaynak})`, text: inc.gerekce || `Bu adres ${customer.name} markasını taklit ediyor. Başvuru paketi hazır.` }
    : inc?.karar === 'ILGISIZ'
    ? { tone: '', title: `Taklit değil (${incKaynak})`, text: inc.gerekce || 'İnceleme bu adreste markanıza yönelik bir taklit bulmadı; listeden düşürüldü.' }
    : selected.status === 'Elendi'
    ? { tone: '', title: 'Tesadüfi benzerlik', text: `Marka adı yalnız başka bir kelimenin içinde geçiyor; ${customer.name} taklidi sayılmadı. Kayıt arşivde kalır.` }
    : selected.access
    ? { tone: 'danger', title: 'Erişim kısıtlı', text: 'Sunucu ziyaretçileri reddediyor (HTTP 403). İçerik doğrulanamadığı için öncelikli inceleme gerekir.' }
    : selected.status === 'Aktif tehdit'
      ? { tone: 'danger', title: 'Markayı taklit ediyor', text: `Alan adı ${customer.name} adını kullanıyor ve aktif tehdit olarak sınıflandırıldı.` }
      : selected.status === 'İnceleniyor'
        ? { tone: 'warning', title: 'İnceleme sürüyor', text: 'Kayıt şu anda değerlendiriliyor; sonuç bekleniyor.' }
        : { tone: '', title: 'Takipte', text: 'Şu an düşük risk. Değişiklik olursa öncelik yükselir.' };
  const nextStep = inc?.karar === 'ILGISIZ' ? 'İşlem gerekmiyor' : inc?.karar === 'TAKLIT' || selected.risk >= 70 ? 'Bildirim taslağı hazırlayın' : selected.status === 'İnceleniyor' ? 'İnceleme sonucunu bekleyin' : 'İzlemeye devam edin';

  return (
    <WorkspaceShell>
        <main className="page">
          <div className="breadcrumb">{customer.name} <ChevronRight size={14} /><span>Sahte siteler</span></div>

          <div className="tm-sekmeler" role="tablist" aria-label="Sahte siteler">
            {SEKMELER.map(x => (
              <button key={x.id} role="tab" type="button" aria-selected={sekme === x.id} className={`tm-sekme ${sekme === x.id ? 'on' : ''} ${x.id === 'bekliyor' ? 'danger' : ''}`} onClick={() => { setSekme(x.id); setQuery(''); }}>{x.ad}<strong>{say(x.id)}</strong></button>
            ))}
          </div>
          <p className="tm-summary">
            {q ? <>“{query.trim()}” için tüm sekmelerde {gruplar.length} site bulundu.</>
              : sekme === 'elendi' ? <>Adında markanız geçen ama taklit olmadığı anlaşılan adresler. <button type="button" className="tm-link" onClick={() => setSekme('bekliyor')}>Listeye dön</button></>
              : <>{SEKMELER.find(x => x.id === sekme)?.aciklama}{ref.new > 0 && <> Bugün <b>{ref.new}</b> yeni site bulundu.</>}{gonderilen > 0 && <> <b>{gonderilen}</b> kapatma talebi gönderildi.</>}</>}
          </p>
          <div className={`tm-grid two ${mobilDetay ? 'detay-acik' : ''}`} ref={gridRef} style={{ gridTemplateColumns: `minmax(0,${oran}fr) 18px minmax(0,${100 - oran}fr)` }}>
            <section className="tm-panel" aria-labelledby="map-title">
              <header className="tm-head"><h2 id="map-title">{view==='Tablo'?(sekme === 'elendi' ? 'Elenen adresler' : SEKMELER.find(x => x.id === sekme)?.ad ?? 'Sahte siteler'):'Risk haritası'}</h2>
                <div className="tm-legend"><i className="danger"/>Yayında<i className="warning"/>Park / kısıtlı<i className="ok"/>Yayında değil</div>
              </header>
              <div className="tm-tools">
                <label className="table-search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Alan adı ara" aria-label="Alan adı ara"/></label>
                <select className="tm-sirala" value={sort} onChange={e => setSort(e.target.value as 'yeni' | 'risk')} aria-label="Sıralama">
                  <option value="yeni">En yeni önce</option>
                  <option value="risk">En riskli önce</option>
                </select>
                <div className="switcher" role="group" aria-label="Görünüm">
                  {(['Tablo','Harita'] as const).map(v => <Button key={v} variant="ghost" className="switch-btn" aria-pressed={view===v} onClick={()=>setView(v)}>{v==='Tablo'?'Liste':'Harita'}</Button>)}
                </div>
              </div>
              {view === 'Harita' ? (
                <div className={`tm-radial ${haritaW < 620 ? 'kompakt' : ''}`} ref={haritaRef}>
                  <div className="tm-ring r1"><em>Yüksek risk</em></div><div className="tm-ring r2"><em>Orta</em></div><div className="tm-ring r3"><em>Düşük</em></div>
                  {(() => { const kompakt = haritaW < 620; const noktalar = radyalYerlesim(gruplar.map(g => g.temsilci), haritaW, kompakt); return (<>
                  <svg viewBox="0 0 100 100" aria-hidden="true">
                    {noktalar.map(n => <line key={n.item.domain} x1="50" y1="50" x2={n.x} y2={n.y}/>)}
                  </svg>
                  <div className="tm-core"><strong>{customer.name}</strong><small>Korunan marka</small></div>
                  {noktalar.map(({ item, x, y, sol }) => { const g = gruplar.find(q => q.temsilci.domain === item.domain); const ek = g && g.uyeler.length > 1 ? ` +${g.uyeler.length - 1}` : ''; return (
                    <button key={item.domain} className={`tm-node ${level(item.risk)} ${sol?'left':''} ${selected.domain===item.domain?'active':''}`} style={{left:`${x}%`,top:`${y}%`}} onClick={()=>{ setSelected(item); setMobilDetay(true); }} aria-label={`${item.domain}, risk ${item.risk}`} title={item.domain + ek}>
                      <b>{item.risk}</b><span>{item.domain}{ek}</span>
                    </button>); })}
                  </>); })()}
                  {gruplar.length===0 && <div className="empty-state">Kayıt bulunamadı.</div>}
                </div>
              ) : (
                <div className="tm-list sade">
                  <div className="tm-list-head"><span/><span>Site</span><span>Şu an</span></div>
                  {gruplar.map(({ temsilci: item, uyeler }) => {
                    const cd = canliDurum(item);
                    const gonderildi = done.some(d=>d.domain===item.domain) || !!item.bildirildi;
                    // Satırda düğme yok: tek ana eylem sağdaki ayrıntıdadır. Satır yalnız "ne, neden, ne zaman" der.
                    const bulundu = item.zaman ? `${goreliZaman(item.zaman)} bulundu` : `${goreliZaman(item.sonKontrol)} kontrol edildi`;
                    return (
                    <div key={item.domain} role="button" tabIndex={0} className={`tm-list-row ${selected.domain===item.domain?'on':''}`} onClick={()=>{ setSelected(item); setMobilDetay(true); }} onKeyDown={e=>{ if (e.key==='Enter'||e.key===' ') { e.preventDefault(); setSelected(item); setMobilDetay(true); } }}>
                      <i className={`dot ${cd.tone || 'none'}`}/>
                      <span className="tm-addr">
                        <span className="mono">{item.domain}{uyeler.length>1 && <em> ve {uyeler.length-1} alt adres</em>}</span>
                        <small title={item.neden}>{gonderildi && <span className="tm-islem ok"><CheckCheck size={12}/> Talep gönderildi · </span>}{q && sekme !== 'elendi' && sekmeAdi(item) ? `${sekmeAdi(item)} · ` : ''}<span className="tm-kontrol" title={item.sonKontrol ? `Son kontrol ${goreliZaman(item.sonKontrol)}` : undefined}>{bulundu}</span>{item.neden ? ` · ${item.neden}` : ''}</small>
                      </span>
                      <span className={`tm-durum ${cd.tone}`}>{cd.etiket}</span>
                    </div>); })}
                  {gruplar.length===0 && <div className="empty-state">{q ? 'Bu aramayla eşleşen site yok.' : sekme === 'bekliyor' ? 'Şu an işlem bekleyen site yok.' : 'Bu sekmede site yok.'}</div>}
                </div>
              )}
              <div className="tm-foot">
                <span>Gösterilen <b>{gruplar.length}</b> site · {filtered.length} adres</span>
                {sekme !== 'elendi' && elenenSiteler.length > 0 && <button type="button" className="tm-link" onClick={() => { setSekme('elendi'); setQuery(''); }}>{elenenSiteler.length} adres taklit olmadığı için elendi · Gör</button>}
                <span className="tm-foot-ek">Ayrıca: <Link to="/ortak-izler">Ortak izler</Link> · <Link to="/mobil-reklam">Mobil ve reklam</Link></span>
              </div>
            </section>

            <div className="tm-splitter" role="separator" aria-orientation="vertical" aria-label="Liste ve konsol genişliği" aria-valuenow={Math.round(oran)} aria-valuemin={25} aria-valuemax={75} tabIndex={0} onPointerDown={ayracSurukle} onDoubleClick={() => { oranKaydet(VARSAYILAN_ORAN); try { localStorage.removeItem('mirleon-liste-oran'); } catch { /* yoksay */ } }} onKeyDown={ayracKlavye} title="Sürükleyin · çift tık: varsayılan"><span className="tm-grip" aria-hidden="true"><b>‹</b><b>›</b></span><i /></div>
            <DetailPanel o={selected} altAdresler={altAdresler} onReport={()=>setModal('report')} onDownload={() => openTechnicalReport(selected.domain, anahtar)} onGeri={() => setMobilDetay(false)} />
          </div>
          <LiveEngineFeed />
        </main>

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <section className="modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-title">
              <div><span>{modal === 'report' ? selected.domain : 'MIRLEON'}</span><h2>{modal === 'report' ? 'Müdahale talebi' : modal === 'help' ? 'Yardım' : 'Bildirimler'}</h2></div>
              <Button variant="ghost" size="icon" onClick={() => setModal(null)} aria-label="Kapat"><X /></Button>
            </div>
            <div className="modal-body">
              <p>{modal === 'report' ? 'Onaylarsanız bu adres için bildirim ve kapatma talebi başlatılır; ilerleyişi Başvurular sayfasında görürsünüz.' : modal === 'help' ? 'Bu bir tasarım önizlemesidir; gerçek destek hizmeti bağlı değildir.' : 'Referans ekranda 10 yeni gözlem bulunuyor. Canlı bildirim akışı bağlı değildir.'}</p>
            </div>
            {modal === 'report' && (
              <div className="modal-actions">
                <Button className="cds-btn cds-secondary" onClick={() => setModal(null)}>Vazgeç</Button>
                <Button className="cds-btn cds-primary" onClick={() => { requestIntervention([{ domain: selected.domain, risk: selected.risk }]); setModal(null); }}>Onayla <ArrowRight /></Button>
              </div>
            )}
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
