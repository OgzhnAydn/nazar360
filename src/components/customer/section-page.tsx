import { useState } from 'react';
import { ArrowUpRight, Download, Fingerprint, Globe, Network, ShieldCheck, Smartphone, Flag, CheckCheck, Search, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WorkspaceShell } from './workspace-shell';
import { ContextNavigation } from './context-navigation';
import { ActionsTimeline } from './actions-timeline';
import { EvidenceForm } from './evidence-form';
import { OfficialAddresses } from './official-addresses';
import { extensionGroups, openTechnicalReport, reportInfo } from '@/lib/customer-data';
import { useBrand } from '@/lib/brand';
import { yayindaMi } from '@/lib/api';
type Section = 'traces' | 'channels' | 'notifications' | 'closed' | 'reports' | 'official';
const RAPOR_ILK = 20; // ilk açılışta gösterilen adres raporu; kalanı "Daha fazla göster" ile açılır (sessiz kesme yok)
const titles = { traces: 'Ortak izler', channels: 'Mobil ve reklam', notifications: 'Başvurular', closed: 'Başvurular', reports: 'Raporlar', official: 'Resmî adresler' };
export function SectionPage({ section }: { section: Section }) {
  const { customer, observations, official, siteler } = useBrand();
  const anahtar = customer.anahtar;
  const [extension, setExtension] = useState('');
  const [channel, setChannel] = useState('Mobil uygulamalar');
  const [tumRaporlar, setTumRaporlar] = useState(false);
  const groups = extensionGroups(observations);
  return <WorkspaceShell><main className="page section-page"><div className="breadcrumb">{customer.name}<span>/</span>{titles[section]}</div><div className="page-head"><div><span className="page-kicker">MÜŞTERİ ÇALIŞMA ALANI</span><h1>{titles[section]}</h1></div></div>
    {['traces','channels'].includes(section) && <ContextNavigation section="threats" />}
    {['notifications','closed'].includes(section) && <><ActionsTimeline /></>}
    {section === 'traces' && <>
      <div className="scope-line"><span><Network size={16} /> Analiz kapsamı</span><strong>{observations.length} alan adı</strong><span>Toplam {customer.reference.total} bulunan adres</span></div>
      <div className="trace-layout"><section><div className="section-title"><h2>Alan adı uzantıları</h2><span>{groups.length} farklı uzantı</span></div><div className="trace-list">{groups.map(g => <Button key={g.name} variant="ghost" className="trace-row" aria-pressed={extension === g.name} onClick={() => setExtension(extension === g.name ? '' : g.name)}><span className="mono">{g.name}</span><progress value={g.count} max={observations.length} /><strong>{g.count}</strong></Button>)}</div><p className="data-caption">Uzantı ortaklığı tek başına aynı saldırı operasyonunu kanıtlamaz.</p></section><section><div className="section-title"><h2>{extension ? `${extension} adresleri` : 'İlişkili adresler'}</h2></div><div className="trace-domains">{(extension ? groups.find(g => g.name === extension)?.records ?? [] : observations).map(r => <div key={r.domain}><span className="mono">{r.domain}</span><b>{r.risk}<small>/100</small></b></div>)}</div></section></div>
      <div className="section-title"><h2>Teknik izler</h2><span>Hazırlanıyor</span></div><div className="technical-grid">{[{name:'Ortak IP adresleri',icon:Network},{name:'Ortak ağ (ASN)',icon:Network},{name:'Barındırma ülkesi',icon:Globe},{name:'Sertifika sağlayıcısı',icon:ShieldCheck},{name:'Ortak takip kimliği',icon:Fingerprint}].map(x => <div className="technical-item" key={x.name}><x.icon /><h3>{x.name}</h3><span>Bir sonraki raporda</span></div>)}</div>
    </>}
    {section === 'official' && <OfficialAddresses />}
    {section === 'reports' && <>
      <section className="rep-card"><div className="rep-top"><div><small>TEKNİK İNCELEME RAPORU · HER ADRES İÇİN CANLI</small><h2>{customer.name}</h2><p>Seçtiğiniz adres için rapor o anda ölçülür ve basılır: kayıt ve ağ kayıtları, gerçek tarayıcı kareleri, yönlendirme zinciri. Üretim 2–4 dakika sürer.</p></div></div>
        <dl className="rep-meta" aria-label="Rapor künyesi">
          <div><dt>Uzunluk</dt><dd>{reportInfo.pages} sayfa</dd></div>
          <div><dt>Paylaşım sınırı</dt><dd>TLP:AMBER</dd></div>
          <div><dt>Veri kesimi</dt><dd>İndirme anı (UTC)</dd></div>
          <div><dt>Adres sayısı</dt><dd>{siteler.length}</dd></div>
        </dl>
      </section>
      <section className="rep-card rep-scope"><h3>Adres raporları</h3>
        {siteler.length === 0 ? <p className="dp-muted">Bu marka için raporlanacak adres yok.</p> : <ol className="rep-sections">{(tumRaporlar ? siteler : siteler.slice(0, RAPOR_ILK)).map(s => { const d = s.temsilci.anaAlan || s.temsilci.domain; return <li key={d}><b>{yayindaMi(s.temsilci) ? 'Yayında' : 'Pasif'}</b><div><strong>{d}</strong><span>{s.temsilci.neden || s.temsilci.durum || ''}</span></div><Button className="cds-btn cds-tertiary" onClick={() => openTechnicalReport(d, anahtar)}>PDF <Download /></Button></li>; })}</ol>}
        {siteler.length > RAPOR_ILK && (
          <div className="rep-more">
            <span className="dp-muted">{tumRaporlar ? `${siteler.length} adresin tamamı gösteriliyor.` : `${siteler.length} adresten ilk ${RAPOR_ILK} tanesi gösteriliyor.`}</span>
            <Button className="cds-btn cds-tertiary" aria-expanded={tumRaporlar} onClick={() => setTumRaporlar(v => !v)}>{tumRaporlar ? 'Daha az göster' : `Daha fazla göster (${siteler.length - RAPOR_ILK})`}</Button>
          </div>
        )}
      </section>
      <section className="rep-card rep-scope"><h3>Uluslararası referanslar</h3><ul className="rep-list"><li>FIRST TLP 2.0 · paylaşım sınırları</li><li>OASIS STIX 2.1 · göstergelerin makineyle paylaşımı</li><li>IETF RFC 3339 · tarih ve saat (UTC)</li><li>NIST SP 800-150 · kaynak, paylaşım ve karar düzeni</li><li>MITRE ATT&amp;CK · yalnızca davranış kanıtına dayalı eşleme</li></ul></section>
      <section className="rep-card rep-scope"><h3>Raporun kapsamı</h3><ul className="rep-list">{reportInfo.scope.map(s => <li key={s}>{s}</li>)}</ul></section>
      <section className="rep-card rep-scope"><h3>İçindeki bölümler</h3><ol className="rep-sections">{reportInfo.sections.map(s => <li key={s.page}><b>{String(s.page).padStart(2, '0')}</b><div><strong>{s.title}</strong><span>{s.about}</span></div></li>)}</ol></section>
      <EvidenceForm />
    </>}
    {section === 'channels' && <>
      {section === 'channels' && <div className="channel-tabs" role="tablist" aria-label="Kanal">{['Mobil uygulamalar','Reklamlar'].map(c=><Button key={c} variant="ghost" role="tab" aria-selected={channel===c} onClick={()=>setChannel(c)}>{c}</Button>)}</div>}
      
      <div className="section-empty"><Smartphone /><h2>{section === 'channels' ? `${channel} taraması yakında` : 'Ayrıntılı kayıtlar bekleniyor'}</h2><p>{'Bu kanaldaki bulgular bir sonraki raporla eklenecek.'}</p></div>
    </>}
  </main></WorkspaceShell>;
}
