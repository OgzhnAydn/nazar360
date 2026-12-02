import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowRight, ArrowUpRight, ShieldAlert, Eye, SearchCheck, Download, ShieldCheck, Flag, CheckCheck, Network, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WorkspaceShell } from '@/components/customer/workspace-shell';
import { summarize, extensionGroups, pageHead } from '@/lib/customer-data';
import { useBrand } from '@/lib/brand';
import { canliDurum } from '@/lib/api';
export const Route = createFileRoute('/')({ head: () => pageHead('Bugün', 'Marka koruma özeti, öncelikli tehditler ve işlem durumları.'), component: Overview });
function Overview() {
  const { customer, observations, siteler, official } = useBrand();
  // TEK SAYI KAYNAĞI: customer.reference SİTE bazlıdır (alt adresler tek kayıt) — Sahte adresler sayfasıyla birebir aynı.
  const summary = customer.reference;
  const loaded = summarize(observations);
  const priority = siteler.slice(0, 5); // liste sırasıyla aynı: yayında → risk → en yeni
  const takip = summary.watch + summary.review; // izlenen = izlemede + inceleniyor
  const distribution = [{ label: 'İşlem bekliyor', value: summary.active, tone: 'danger' }, { label: 'İzleniyor', value: summary.watch, tone: 'watch' }, { label: 'İnceleniyor', value: summary.review, tone: 'warning' }];
  const extensions = extensionGroups(siteler.map(s => s.temsilci)).slice(0,4);
  let offset = 0;
  return <WorkspaceShell><main className="page overview-page">
    <div className="breadcrumb">Müşteri çalışma alanı <span>/</span> Bugün</div>
    <div className="page-head overview-head"><div><span className="page-kicker">MARKA KORUMA ÖZETİ</span><h1>{customer.name} <span>Bugün</span></h1><p>Markanızın durumu ve öncelikli incelemeler.</p></div><Link to="/raporlar" className="cds-btn cds-tertiary">Raporlar <Download /></Link></div>
    <section className="dash-hero">
      <div className="dash-verdict"><span className="dash-pulse"/><div><small>MARKA DURUMU</small><h2>{summary.yayinda > 0 ? 'Dikkat gerekiyor' : summary.total > 0 ? 'Takipte' : 'Temiz'}</h2><p><b>{summary.yayinda}</b> sahte site şu an yayında, <b>{summary.active}</b>'i aktif tehdit. En riskli olanlardan başlamanızı öneriyoruz.</p></div></div>
      <Button asChild className="cds-btn cds-primary"><Link to="/tehditler">Sahte siteleri incele <ArrowRight/></Link></Button>
    </section>
    <h2 className="month-title">Durum özeti <span style={{ fontSize: '0.7em', fontWeight: 400, opacity: 0.7 }}>· {summary.total} site, {summary.adres} adres{summary.new > 0 ? ` · bugün ${summary.new} yeni` : ''}</span></h2>
    <section className="dash-pipeline" aria-label="Durum özeti">
      {[{n:'1',t:'Tespit · aktif tehdit',v:summary.active,d:'yüksek riskli — işlem önerilir',to:'/tehditler',tone:'danger'},{n:'2',t:'Takip',v:takip,d:'izleniyor — düşük/orta risk',to:'/tehditler',tone:'warning'},{n:'3',t:'Pasif',v:summary.closed,d:'erişimi sonlanan',to:'/kapatilanlar',tone:'ok'}].map(s=><Link key={s.n} to={s.to} className={`dash-step ${s.tone}`}><span className="dash-step-n">{s.n}</span><small>{s.t}</small><strong>{s.v}</strong><span className="dash-step-d">{s.d}</span><ArrowUpRight className="dash-step-go"/></Link>)}
    </section>
    <div className="overview-main-grid">
      <section className="priority-section"><div className="section-title"><div><h2>En kritik adresler</h2><p>Risk sırasına göre ilk {priority.length}</p></div><Button asChild variant="link"><Link to="/tehditler">Tümünü gör <ArrowUpRight/></Link></Button></div>
        <div className="priority-columns"><span>SİTE</span><span>DURUM</span></div>
        {priority.map(({ temsilci: r, uyeler },i)=>{ const cd = canliDurum(r); const karar = r.inceleme?.karar; return <Button asChild variant="ghost" className="priority-record" key={r.domain}><Link to="/tehditler"><span className="priority-index">0{i+1}</span><span className="priority-domain"><strong>{r.domain}{uyeler.length > 1 && <em className="priority-alt"> +{uyeler.length-1} alt adres</em>}</strong><small>{karar === 'TAKLIT' ? 'Taklit doğrulandı' : r.karaListe ? `Kara listede: ${r.karaListe}` : r.neden ?? r.status}</small></span><span className={`priority-durum ${cd.tone}`}>{cd.etiket}</span><ArrowUpRight/></Link></Button>; })}
        
      </section>
      <section className="distribution-section"><div className="section-title"><div><h2>Durum dağılımı</h2><p>{summary.total} site · {summary.adres} adres{summary.elenen > 0 ? ` · ${summary.elenen} site incelendi, taklit değil` : ''}</p></div></div>
        <div className="distribution-chart"><svg viewBox="0 0 200 200" role="img" aria-label={`${summary.active} aktif tehdit, ${summary.watch} izlemede, ${summary.review} inceleniyor`}><circle className="chart-track" cx="100" cy="100" r="78" fill="none" strokeWidth="12"/>{distribution.map(d=>{ const length=d.value/summary.total*100; const current=offset; offset+=length; return <circle key={d.label} className={`chart-arc ${d.tone}`} cx="100" cy="100" r="78" fill="none" strokeWidth="12" pathLength="100" strokeDasharray={`${length} ${100-length}`} strokeDashoffset={-current}/>; })}</svg><div><strong>{summary.total}</strong><span>Toplam site</span></div></div>
        <div className="distribution-legend">{distribution.map(d=><div key={d.label}><i className={d.tone}/><span>{d.label}</span><strong>{d.value}</strong></div>)}</div>
      </section>
    </div>
    <div className="overview-bottom-grid">
      <section><div className="section-title"><h2>İşlem özeti</h2></div><div className="action-summary">
        <Button asChild variant="ghost"><Link to="/bildirimler"><Flag/><span><strong>USOM bildirimleri</strong><small>Resmi kurumlara iletilen</small></span><b>{summary.reported}</b><ArrowRight/></Link></Button>
        <Button asChild variant="ghost"><Link to="/kapatilanlar"><CheckCheck/><span><strong>Kapatılan kayıtlar</strong><small>Erişimi sonlanan adresler</small></span><b>{summary.closed}</b><ArrowRight/></Link></Button>
      </div></section>
      <section><div className="section-title"><h2>En sık görülen uzantılar</h2><Button asChild variant="link"><Link to="/ortak-izler">Analiz <ArrowUpRight/></Link></Button></div><div className="overview-extensions">{extensions.map(g=><div key={g.name}><span>{g.name}</span><progress value={g.count} max={loaded.total}/><strong>{g.count}</strong></div>)}</div></section>
      <section><div className="section-title"><h2>Korunan marka</h2><ShieldCheck className="brand-verified"/></div><div className="brand-summary"><Building2/><div><strong>{customer.name}</strong><span>{official.length} resmi alan adı</span></div></div><div className="brand-domain mono">{official[0]?.domain}</div><Button asChild variant="link" className="brand-link"><Link to="/resmi-adresler">Resmi adresleri gör <ArrowRight/></Link></Button></section>
    </div>
  </main></WorkspaceShell>;
}
