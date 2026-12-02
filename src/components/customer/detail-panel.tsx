import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Download, Info, LockKeyhole, CheckCircle2, Circle, HelpCircle, ChevronDown, ChevronLeft, Package, X, Maximize2, MonitorPlay } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { analyzeObservation, intel, type Observation } from '@/lib/customer-data';
import { useBrand } from '@/lib/brand';
import { tekillestir } from '@/lib/tekillestir';
import { useQuery } from '@tanstack/react-query';
import IzoleTarayici from './izole-tarayici';
import { fetchIzleme, fetchOsint, fetchMatris, fetchEngel, fetchAlanKimlik, fetchIzoleBaglanti, enYakinResmi, farkParcalari, canliDurum, goreliZaman, yayindaMi, type OsintAlan, type MatrisProfil, type KatmanErkenlik } from '@/lib/api';

// İNCELEME KONSOLU (müşteri): sıra = başlık + karar + tuş → GÖRÜNTÜLER (masaüstü, telefon, Türkiye, yurt dışı)
// → neden riskli + gerçek/sahte → TEKNİK BİLGİLER (gruplu) → değerlendirme (katlı) → müdahale → izleme geçmişi.
// Dürüstlük: her görüntü nereden alındığını söyler; Türkiye çıkışı yoksa "yapılandırılmamış" der, uydurmaz.

const level = (r: number) => (r >= 70 ? 'high' : r >= 50 ? 'mid' : 'low');
const levelText = (r: number) => (r >= 90 ? 'Kritik risk' : r >= 70 ? 'Yüksek risk' : r >= 50 ? 'Orta risk' : 'Düşük risk');
const hideImg = (e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.display = 'none'; };
const b64 = (b?: string) => (b ? `data:image/jpeg;base64,${b}` : '');

// Bekleme sayacı: GERÇEKTEN geçen süre. Sunucu beş kareyi tek yanıtta döner; hangi tarayıcının bittiği bilinmez,
// o yüzden tarayıcı başına "bitti/sürüyor" gösterilmez (uydurma olurdu) — yalnız geçen süre ve bekleyen çerçeveler.
function Gecen() {
  const [sn, setSn] = useState(0);
  useEffect(() => { const t = setInterval(() => setSn(s => s + 1), 1000); return () => clearInterval(t); }, []);
  return <>{sn} sn</>;
}

function Bolum({ baslik, alt, children, acik = true, sayi }: { baslik: string; alt?: string | undefined; children: React.ReactNode; acik?: boolean; sayi?: React.ReactNode }) {
  return (
    <details className="dp-bolum" open={acik}>
      <summary><span className="dp-bolum-b">{baslik}{alt && <small>{alt}</small>}</span>{sayi && <span className="dp-bolum-s">{sayi}</span>}<ChevronDown /></summary>
      <div className="dp-bolum-i">{children}</div>
    </details>
  );
}

// TEKNİK BİLGİ GRUPLARI — derin analiz alanları müşteri için 4 başlıkta toplanır; eşleşmeyen "Diğer"e düşer.
const GRUPLAR: { ad: string; alanlar: RegExp }[] = [
  { ad: 'Kimlik ve kayıt sahibi', alanlar: /^(Kayıt firması|Kayıt tarihi|Kayıt bilgisi|Domain yaşı|Alan adı yaşı|Şikayet adresi|Registrar durumu)/i },
  { ad: 'Altyapı', alanlar: /^(IP adresi|Sunucu ülkesi|Barındırma|Ağ \(ASN\)|Altyapı tipi|Aynı IP|E-posta \(MX\)|Ad sunucusu|Yönlendirme|CDN|Son yönlendirme|SPF)/i },
  { ad: 'Sertifika ve alt alanlar', alanlar: /^(SSL|Sertifika|En yeni sertifika|CT |Güvenli bağlantı|Keşfedilen alt alanlar)/i },
  { ad: 'İtibar ve IP geçmişi', alanlar: /^(Kara liste|VirusTotal|Engelleme durumu|Taklit uyarısı|USOM|IP itibarı|GreyNoise|Google Safe Browsing|Popülerlik)/i },
];
function grupla(alanlar: OsintAlan[]): { ad: string; satirlar: OsintAlan[] }[] {
  const out = GRUPLAR.map(g => ({ ad: g.ad, satirlar: [] as OsintAlan[] })); const diger: OsintAlan[] = [];
  for (const al of alanlar) { const g = GRUPLAR.findIndex(x => x.alanlar.test(al.ad)); if (g >= 0) out[g]!.satirlar.push(al); else diger.push(al); }
  if (diger.length) out.push({ ad: 'Diğer', satirlar: diger });
  return out.filter(g => g.satirlar.length);
}

// TARAYICI KARELERİ — her satır GERÇEKTE neyle açıldığını söyler (motor + ölçü). Etiket, olandan fazlasını iddia etmez:
// Edge karesi Chromium motorunda Edge kimliğiyle, iPhone karesi WebKit motorunda iPhone ölçüsüyle alınır (fiziksel cihaz değil).
const TARAYICILAR = [
  { id: 'chrome', ad: 'Chrome', motor: 'Chromium motoru', tel: false },
  { id: 'edge', ad: 'Edge', motor: 'Chromium motoru, Edge kimliği', tel: false },
  { id: 'firefox', ad: 'Firefox', motor: 'Gecko motoru', tel: false },
  { id: 'iosSafari', ad: 'iPhone · Safari', motor: 'WebKit motoru, iPhone 14 ölçüsü', tel: true },
  { id: 'androidChrome', ad: 'Android · Chrome', motor: 'Chromium motoru, Pixel 7 ölçüsü', tel: true },
] as const;
const BOLGE: Record<string, string> = { fra: 'Almanya', ams: 'Hollanda', cdg: 'Fransa', lhr: 'İngiltere', waw: 'Polonya', otp: 'Romanya' };
const durumMetni = (s?: number | null) => (!s || s < 400 ? '' : s === 403 ? 'Site bu bağlantıyı reddetti (403)' : s === 404 ? 'Sayfa bulunamadı (404)' : s >= 500 ? `Sunucu hata verdi (${s})` : `Site hata döndürdü (${s})`);
const hataMetni = (h?: string) => {
  const x = h ?? '';
  if (/NAME_NOT_RESOLVED|ENOTFOUND/i.test(x)) return 'Alan adı çözülmüyor';
  if (/CONNECTION_REFUSED/i.test(x)) return 'Site bağlantıyı reddetti';
  if (/CONNECTION_(RESET|CLOSED)|EMPTY_RESPONSE/i.test(x)) return 'Site bağlantıyı kesti';
  if (/SSL|CERT/i.test(x)) return 'Güvenli bağlantı kurulamadı';
  if (/timeout|TIMED_OUT|süre/i.test(x)) return 'Site süresinde cevap vermedi';
  return 'Bu tarayıcıda açılamadı';
};
// Süreyi insan diliyle yazar (alt sınır olduğu için aşağı yuvarlanır): 45 dk, 6 saat, 2 gün.
const sureMetni = (ms: number) => { const dk = Math.floor(ms / 60000); return dk < 60 ? `${Math.max(1, dk)} dakika` : dk < 2880 ? `${Math.floor(dk / 60)} saat` : `${Math.floor(dk / 1440)} gün`; };
const erkenlikMetni = (e?: KatmanErkenlik | null) => !e ? '' : e.tur === 'zaten-engelli' ? 'Biz bulduğumuzda zaten engelliyordu.' : e.tur === 'sonra-engelledi' ? `Biz bulduktan en az ${sureMetni(e.enAzMs)} sonra engelledi.` : `Biz bulduktan ${sureMetni(e.ms)} sonra bile engellemiyordu.`;
const hostOf = (u?: string) => { try { return new URL(u ?? '').hostname.replace(/^www\./, ''); } catch { return ''; } };
const kareDolu = (p?: MatrisProfil): p is MatrisProfil => !!p?.shotB64 && (p.len ?? 0) >= 500 && (!p.status || p.status < 400);

type Gorsel = { ad: string; kaynak: string; src: string; baslik?: string; adres?: string; vurgu?: boolean };

export function DetailPanel({ o, altAdresler = [], onReport, onDownload, onGeri }: { o: Observation; altAdresler?: string[]; onReport: () => void; onDownload: () => void; onGeri?: (() => void) | undefined }) {
  const { customer, official, siteler } = useBrand();
  const d = intel[o.domain] ?? {};
  const a = analyzeObservation(o, d, undefined, customer.name, official.map(x => x.domain));
  const { data: kimlik } = useQuery({ queryKey: ['alan-kimlik', o.domain], queryFn: () => fetchAlanKimlik(o.domain), enabled: !!o.domain, staleTime: 3600_000, retry: 0 });
  const { data: osint, isLoading: osintLoading } = useQuery({ queryKey: ['osint', o.domain], queryFn: () => fetchOsint(o.domain), enabled: !!o.domain, staleTime: 600_000, retry: 0 });
  const [konum, setKonum] = useState<'yurtdisi' | 'tr'>('yurtdisi');
  const { data: matris, isLoading: matrisYuk } = useQuery({ queryKey: ['matris', o.domain], queryFn: () => fetchMatris(o.domain), enabled: !!o.domain, staleTime: 900_000, retry: 0 });
  // Türkiye çıkışı yalnız kullanıcı o sekmeyi açınca kullanılır (sınırlı trafik boşa harcanmaz).
  const { data: matrisTr, isLoading: matrisTrYuk } = useQuery({ queryKey: ['matris-tr', o.domain], queryFn: () => fetchMatris(o.domain, true), enabled: !!o.domain && !!matris?.trVar && konum === 'tr', staleTime: 900_000, retry: 0 });
  const { data: engel, isLoading: engelYuk } = useQuery({ queryKey: ['engel', o.domain], queryFn: () => fetchEngel(o.domain), enabled: !!o.domain, staleTime: 120_000, retry: 0 });
  const { data: izleme } = useQuery({ queryKey: ['izleme', o.domain], queryFn: () => fetchIzleme(o.domain), enabled: !!o.domain, staleTime: 60_000 });
  const [buyuk, setBuyuk] = useState<Gorsel | null>(null);
  const [izole, setIzole] = useState(false); // adrese tıklanınca: site sunucudaki izole tarayıcıda açılır
  useEffect(() => { setBuyuk(null); setKonum('yurtdisi'); setIzole(false); }, [o.domain]);

  const hamKanit = [...(o.sinyaller ?? []), ...(osint?.bulgular ?? [])];
  const evidence = tekillestir(hamKanit.length ? hamKanit : a.evidence);
  const kategoriler = osint?.kategoriler ?? [];
  const assessedCount = kategoriler.filter(k => k.seviye && k.seviye !== 'Yok').length;
  const asamalar = osint?.asamalar ?? [];
  const asama = osint?.asama ?? -1;
  const alanlar = osint?.alanlar ?? [];
  const dedektif = osint?.dedektif;
  const registrarAlan = alanlar.find(al => al.ad === 'Kayıt firması')?.deger;
  const abuseAlan = alanlar.find(al => al.ad === 'Şikayet adresi (abuse)')?.deger;
  const kardesler = [...new Set([...(osint?.dna?.eslesenler ?? []), ...(osint?.takip?.eslesenler ?? [])])].filter(x => x && x !== o.domain);
  const iliski = osint?.iliski;
  const guclu = (iliski?.guclu ?? []).filter((g, i, arr) => g?.domain && g.domain !== o.domain && arr.findIndex(x => x.domain === g.domain) === i);
  const altyapi = [...new Set(iliski?.altyapi ?? [])].filter(x => x && x !== o.domain && !guclu.some(g => g.domain === x));
  const karaListe = [alanlar.find(al => al.ad === 'Kara liste')?.deger, o.karaListe].filter(Boolean).join(', ') || undefined;
  const usomlu = /USOM/i.test(karaListe ?? '');
  const engelDurum = karaListe
    ? { tone: 'danger', text: usomlu ? `USOM resmî listesi dâhil bilinen-kötü kaynaklarda: ${karaListe}. Devlet tarafından engelli/biliniyor.` : `Bilinen dolandırıcılık/zararlı listelerinde: ${karaListe}. Doğrulanmış tehdit.` }
    : o.access ? { tone: 'warning', text: `Erişim kısıtlı (${o.access}) — sunucu ziyaretçileri reddediyor.` }
    : { tone: '', text: 'Henüz bilinen-kötü listelerde kayıt yok (USOM/OpenPhish vb.).' };
  const cd = osint?.durum;
  const now = cd?.durum === 'park'
    ? { tone: '', icon: Package, title: 'Otoparkta — aktif içerik yok', text: cd.etiket || 'Kayıtlı ama şu an reklam otoparkına yönlendiriyor; aktif sahte sayfa yayınlamıyor.' }
    : cd?.durum === 'aktif-tuzak' ? { tone: 'danger', icon: AlertTriangle, title: 'Aktif tuzak', text: cd.etiket || 'Canlı sayfada bilgi/giriş formu var.' }
    : cd?.durum === 'yayinda-degil' ? { tone: '', icon: Info, title: 'Yayında değil', text: cd.etiket || 'Alan adı çözülüyor ama içerik yayınlamıyor.' }
    : cd?.durum === 'canli' ? { tone: 'danger', icon: AlertTriangle, title: 'Yayında', text: cd.etiket || 'Site şu anda içerik gösteriyor.' }
    : o.access ? { tone: 'danger', icon: LockKeyhole, title: `Erişim kısıtlı (${o.access})`, text: 'Sunucu ayakta ama ziyaretçileri reddediyor.' }
    : d.live ? { tone: 'danger', icon: AlertTriangle, title: 'Yayında', text: 'Site şu anda içerik gösteriyor.' }
    : { tone: canliDurum(o).tone === 'danger' ? 'danger' : '', icon: canliDurum(o).tone === 'danger' ? AlertTriangle : Info, title: canliDurum(o).etiket, text: o.sonKontrol ? `Son kontrol ${goreliZaman(o.sonKontrol)}.` : 'Canlılık kontrolü sonucu henüz yok.' };
  const inc = o.inceleme;
  const incKaynak = inc?.kaynak === 'operator' ? 'Uzman onayı' : 'Otomatik inceleme';
  const incGuven = inc?.guven === 'yuksek' ? 'yüksek güven' : inc?.guven === 'orta' ? 'orta güven' : inc?.guven === 'dusuk' ? 'düşük güven' : null;
  const incZaman = inc ? new Date(inc.zaman).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  const incGorunum = inc?.karar === 'TAKLIT'
    ? { tone: 'danger', baslik: 'Taklit doğrulandı', metin: inc.gerekce || `Bu adres ${customer.name} markasını taklit ediyor.` }
    : inc?.karar === 'ILGISIZ' ? { tone: '', baslik: 'Taklit değil', metin: inc.gerekce || 'İnceleme bu adreste markanıza yönelik taklit bulmadı.' }
    : inc?.karar === 'BELIRSIZ' ? { tone: 'warning', baslik: 'Belirsiz — uzman bakacak', metin: inc.gerekce || 'Otomatik inceleme kesin karar veremedi; uzman değerlendirmesine alındı.' }
    : o.status === 'Elendi' ? { tone: '', baslik: 'Tesadüfi benzerlik — elendi', metin: `Marka adı yalnız başka bir kelimenin içinde geçiyor; ${customer.name} taklidi sayılmadı.` }
    : null;
  const act = inc?.karar === 'TAKLIT' || (inc?.karar !== 'ILGISIZ' && o.risk >= 70);
  const next = inc?.karar === 'ILGISIZ' ? 'İşlem gerekmiyor' : act ? 'Müdahale önerilir' : o.status === 'İnceleniyor' ? 'İnceleme sürüyor' : 'İzlemede kalsın';
  const nextText = inc?.karar === 'ILGISIZ' ? 'İnceleme bu adresi taklit saymadı. Kayıt izlemede kalır; içerik değişirse yeniden değerlendirilir.'
    : inc?.karar === 'TAKLIT' ? 'Taklit doğrulandı; kanıt ve başvuru kanalı hazır. Bildirim ve kapatma talebi başlatmanızı öneriyoruz.'
    : act ? 'Bu adres markanızı taklit ediyor. Bildirim ve kapatma talebi başlatmanızı öneriyoruz.' : o.status === 'İnceleniyor' ? 'Analiz tamamlanınca size bildirilecek.' : 'Şu an acil bir işlem gerekmiyor; değişiklik olursa uyarılırsınız.';
  const assessed = a.crimes.filter(c => c.level);
  const stagesKnown = a.stages.some(s => s.done !== undefined && s.done !== null);
  const Now = now.icon;
  const yakin = enYakinResmi(o.domain, official.map(x => x.domain));
  const parcalar = farkParcalari(o.domain, yakin);
  const farklar = parcalar.filter(p => p.fark && p.t !== '-').map(p => p.t);
  const gruplar = grupla(alanlar);
  const alanDeger = (ad: string) => alanlar.find(x => x.ad.toLowerCase() === ad.toLowerCase())?.deger?.trim() || '';
  const kayitTarihi = alanDeger('Kayıt tarihi') || kimlik?.rdap?.kayit || '';
  const kayitFirmasi = alanDeger('Kayıt firması') || kimlik?.rdap?.kayitFirmasi || '';
  const sertifikaOz = [alanDeger('SSL veren (CA)') || (kimlik?.ct?.sertifikalar[0]?.veren ?? ''), alanDeger('Sertifika başlangıcı') || (kimlik?.ct?.sertifikalar[0]?.baslangic ?? '')].filter(Boolean).join(' · ');
  const engelOz = [o.karaListe ? 'Bilinen listede' : '', alanDeger('Engelleme durumu').split('→')[0]?.trim() || ''].filter(Boolean).join(' · ');
  const benzerler = siteler.map(st => st.temsilci).filter(t => (t.anaAlan || t.domain) !== (o.anaAlan || o.domain));
  const ekSayi = (kimlik?.rdap ? 3 : 0) + (kimlik?.ct?.hostlar.length ? 1 : 0) + 1;

  // GÖRÜNTÜLER — her kare, altında yazan tarayıcı motorundan, yazan konumdan ve yazan saatte alınır. Başka kaynak
  // (eski tarama karesi vb.) bu ızgaraya KARIŞTIRILMAZ: kullanıcı kendi açtığında ne göreceğini buradan okur.
  const m = konum === 'tr' ? matrisTr : matris;
  const mYuk = konum === 'tr' ? matrisTrYuk : matrisYuk;
  const trVar = !!matris?.trVar;
  const bolge = BOLGE[matris?.sunucuBolge ?? ''];
  const yerAdi = konum === 'tr' ? 'Türkiye çıkışı' : `yurt dışındaki sunucu${bolge ? ` (${bolge})` : ''}`;
  const kare = (id: string): MatrisProfil | undefined => m?.profiller?.[id];
  const alinan = TARAYICILAR.map(t => kare(t.id)).filter((p): p is MatrisProfil => !!p?.shotB64);
  const redKodu = alinan.length > 0 && alinan.every(p => (p.status ?? 0) >= 400) ? alinan[0]!.status : null;
  const masaP = kare('chrome');
  const telP = [kare('iosSafari'), kare('androidChrome')].find(kareDolu);
  const telFarkli = kareDolu(masaP) && !!telP && !!hostOf(masaP.finalUrl) && !!hostOf(telP.finalUrl) && hostOf(masaP.finalUrl) !== hostOf(telP.finalUrl);
  const disP = matris?.profiller?.['chrome'], trP = matrisTr?.profiller?.['chrome'];
  const trFarkli = kareDolu(disP) && kareDolu(trP) && !!hostOf(disP.finalUrl) && !!hostOf(trP.finalUrl) && hostOf(disP.finalUrl) !== hostOf(trP.finalUrl);
  const kareCiz = (t: (typeof TARAYICILAR)[number]) => {
    const p = kare(t.id);
    const durum = durumMetni(p?.status);
    const alt = (
      <span className="dp-kare-alt">
        <b>{t.ad}</b>
        <small>{t.motor} · {yerAdi}{p?.zaman ? ` · ${fmt(Date.parse(p.zaman))}` : ''}</small>
        {durum && <em>{durum}</em>}
        {p?.kareErken && <small>Sayfa kilitlendi; yüklenirken alınan kare gösteriliyor.</small>}
      </span>
    );
    if (!p?.shotB64) return <div key={t.id} className={`dp-kare bos ${t.tel ? 'tel' : ''}`}><span className="dp-kare-bos">{p ? hataMetni(p.hata || p.not) : 'Bu tarayıcı için sonuç yok'}</span>{alt}</div>;
    return (
      <button type="button" key={t.id} className={`dp-kare ${t.tel ? 'tel' : ''}`} onClick={() => setBuyuk({ ad: t.ad, kaynak: `${t.motor} · ${yerAdi}`, src: b64(p.shotB64), ...(p.finalUrl ? { adres: p.finalUrl } : {}) })} aria-label={`${t.ad} görüntüsünü büyüt`}>
        <span className="dp-cerceve"><img src={b64(p.shotB64)} alt={`${t.ad} görünümü`} loading="lazy" onError={hideImg} /></span>
        {alt}
      </button>
    );
  };
  // Yüklenirken: hangi beş görüntünün hazırlandığı çerçeve çerçeve görünür (ad + motor + konum), içi hareketli dolgu.
  const kareBekle = (t: (typeof TARAYICILAR)[number]) => (
    <div key={t.id} className={`dp-kare bos ${t.tel ? 'tel' : ''}`}>
      <span className="dp-kare-bos yuk">açılıyor…</span>
      <span className="dp-kare-alt"><b>{t.ad}</b><small>{t.motor} · {yerAdi}</small></span>
    </div>
  );
  const kareler = izleme?.kareler ?? [];
  const olaylar = izleme?.olaylar ?? [];
  const fmt = (t: number) => new Date(t).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <aside className="tm-panel detail dp konsol" aria-label="İnceleme konsolu">
      {/* TELEFON: tam ekran açılan ayrıntıdan listeye dönüş (masaüstünde gizli) */}
      {onGeri && <button type="button" className="dp-geri" onClick={onGeri}><ChevronLeft />Listeye dön</button>}
      {/* BAŞLIK: tek etiket + adres + şu an + tuşlar */}
      <div className={`dp-verdict ${level(o.risk)}`}>
        <div className="dp-verdict-top">
          <div className="dp-ring" style={{ ['--p' as string]: o.risk }}><strong>{o.risk}</strong><small>/100</small></div>
          <div className="dp-verdict-id">
            <span className="dp-label">{inc?.karar === 'TAKLIT' ? 'Taklit doğrulandı' : inc?.karar === 'ILGISIZ' ? 'Taklit değil' : o.karaListe ? `Kara listede: ${o.karaListe}` : levelText(o.risk)} · {o.status}</span>
            <h3 className="dp-domain"><button type="button" className="dp-domain-ac" onClick={() => setIzole(true)} title="Site bilgisayarınızda değil, sunucumuzdaki izole tarayıcıda açılır">{o.domain}</button></h3>
            <span className={`dp-now ${now.tone}`}><Now />{now.title}{altAdresler.length > 0 && <em className="dp-alt"> · +{altAdresler.length} alt adres</em>}</span>
          </div>
        </div>
        <div className="dp-head-actions">
          <Button className="cds-btn cds-primary" onClick={onReport} disabled={inc?.karar === 'ILGISIZ'}>Kapatma talebi gönder <ArrowRight /></Button>
          <Button className="cds-btn cds-secondary" onClick={onDownload}>Rapor <Download /></Button>
          <Button className="cds-btn cds-secondary" onClick={() => setIzole(true)} title="Site bilgisayarınızda değil, sunucumuzdaki izole tarayıcıda açılır">Siteyi güvenli aç <MonitorPlay /></Button>
        </div>
      </div>

      {/* KARAR */}
      {incGorunum ? (
        <div className={`dp-decision ${incGorunum.tone}`} style={incGorunum.tone === 'danger' ? { borderLeftColor: 'var(--destructive)' } : incGorunum.tone === 'warning' ? { borderLeftColor: 'var(--warning)' } : undefined}>
          <strong>{incGorunum.baslik}</strong><p>{incGorunum.metin}</p>
          <p style={{ marginTop: 4, fontSize: 11 }}>{incKaynak}{incGuven ? ` · ${incGuven}` : ''}{incZaman ? ` · ${incZaman}` : ''}</p>
        </div>
      ) : (
        <div className="dp-decision"><strong>{next}</strong><p>{nextText} Uzman kararı henüz yok.</p></div>
      )}

      {/* GÖRÜNTÜLER — ilk açılan bölüm */}
      <Bolum baslik="Görüntüler" alt="Her kare, altında yazan tarayıcıdan ve konumdan alındı" sayi={mYuk ? <span className="dp-yuk"><i className="dp-spin" aria-hidden="true" />5 görüntü hazırlanıyor · <Gecen key={`${o.domain}-${konum}`} /></span> : undefined}>
        <div className="dp-konum" role="tablist" aria-label="Görüntünün alındığı konum">
          <button type="button" role="tab" aria-selected={konum === 'yurtdisi'} className={konum === 'yurtdisi' ? 'sec' : ''} onClick={() => setKonum('yurtdisi')}>Yurt dışından</button>
          <button type="button" role="tab" aria-selected={konum === 'tr'} className={konum === 'tr' ? 'sec' : ''} onClick={() => setKonum('tr')} disabled={!trVar}>Türkiye’den</button>
          {!!matris && !trVar && <small>Türkiye çıkışı tanımlı değil; Türkiye’den görünüm gösterilemiyor.</small>}
        </div>
        {mYuk && (
          <div role="status" aria-label="Beş tarayıcı görüntüsü hazırlanıyor">
            <div className="dp-masa">{TARAYICILAR.filter(t => !t.tel).map(kareBekle)}</div>
            <div className="dp-teller">{TARAYICILAR.filter(t => t.tel).map(kareBekle)}</div>
            <p className="dp-muted">Site bu beş tarayıcıda sırayla açılıyor; bir dakikaya kadar sürebilir. Görüntüler, hepsi bitince birlikte gelir.</p>
          </div>
        )}
        {!mYuk && !m && <p className="dp-muted">Tarayıcı servisi yanıt vermedi; şu an görüntü gösterilemiyor.</p>}
        {m && (
          <>
            <div className="dp-masa">{TARAYICILAR.filter(t => !t.tel).map(kareCiz)}</div>
            <div className="dp-teller">{TARAYICILAR.filter(t => t.tel).map(kareCiz)}</div>
          </>
        )}
        {m && redKodu && (
          <div className="dp-decision" style={{ borderLeftColor: 'var(--warning)' }}>
            <strong>Site bu konumdan gelen bağlantıyı reddediyor ({redKodu})</strong>
            <p>{konum === 'tr'
              ? 'Türkiye çıkışından da aynı yanıt geldi.'
              : trVar
                ? 'Bu kareler yurt dışındaki sunucudan alındı. Türkiye’den görünüm için “Türkiye’den” sekmesini açın.'
                : 'Bu kareler yurt dışındaki sunucudan alındı. Türkiye’den açan biri farklı bir sayfa görebilir; Türkiye çıkışı tanımlı olmadığı için o görünümü gösteremiyoruz.'}</p>
          </div>
        )}
        {telFarkli && masaP && telP && (
          <div className="dp-decision" style={{ borderLeftColor: 'var(--destructive)' }}>
            <strong style={{ color: 'var(--destructive)' }}>Telefonda ve bilgisayarda farklı adres açılıyor</strong>
            <p>Bilgisayarda {hostOf(masaP.finalUrl)}, telefonda {hostOf(telP.finalUrl)} açıldı.</p>
          </div>
        )}
        {trFarkli && disP && trP && (
          <div className="dp-decision" style={{ borderLeftColor: 'var(--destructive)' }}>
            <strong style={{ color: 'var(--destructive)' }}>Türkiye’den girene farklı adres açılıyor</strong>
            <p>Yurt dışından {hostOf(disP.finalUrl)}, Türkiye’den {hostOf(trP.finalUrl)} açıldı.</p>
          </div>
        )}
        {m && <p className="dp-muted">Kareler yalıtılmış bir sunucuda, gerçek tarayıcı motorlarıyla alınır. iPhone ve Android kareleri o cihazların ekran ölçüsünde açılır; fiziksel telefon değildir. Kendi cihazınızda yazı tipi gibi küçük farklar olabilir.</p>}
        {kareler.length > 1 && (
          <div className="dp-kareler">
            <small>Zaman içinde</small>
            <div>{kareler.slice().reverse().slice(0, 8).map(k => (
              <button type="button" key={k.t} onClick={() => setBuyuk({ ad: fmt(k.t), kaynak: k.durum ?? '', src: k.ekran })} aria-label={`${fmt(k.t)} görüntüsünü büyyüt`}>
                <img src={k.ekran} alt="" loading="lazy" onError={hideImg} /><small>{fmt(k.t)}</small>
              </button>))}</div>
          </div>
        )}
      </Bolum>

      {/* NEDEN RİSKLİ + GERÇEK/SAHTE */}
      <Bolum baslik="Neden riskli?" sayi={`${evidence.length} bulgu`}>
        <ol className="dp-evidence">{evidence.map((e, i) => <li key={i}><b>{String(i + 1).padStart(2, '0')}</b><span>{e}</span></li>)}</ol>
        {evidence.length === 0 && <p className="dp-muted">{osintLoading ? 'Derin analiz yapılıyor…' : 'Güçlü sinyal yok.'}</p>}
        <h4 className="dp-h4">Gerçek ve sahte</h4>
        <div className="dp-vs">
          <div className="real"><small>Sizin adresiniz</small><code>{yakin ?? '—'}</code></div>
          <div className="fake"><small>Taklit adres</small><code>{parcalar.map((p, i) => p.fark ? <mark key={i} className="fark">{p.t}</mark> : <span key={i}>{p.t}</span>)}</code></div>
        </div>
        <p className="dp-muted">{farklar.length ? `Kırmızı kısımlar resmî adreste yok: ${farklar.join(', ')}.` : 'Adres resmî adresinizin parçalarını farklı dizilimle kullanıyor.'}{parcalar.some(p => p.fark && p.t === '-') ? ' Noktalar yerine tire kullanılmış.' : ''}</p>
        {altAdresler.length > 0 && (
          <details className="dp-more">
            <summary>Alt adresler <span>{altAdresler.length} adres aynı sitede</span><ChevronDown /></summary>
            <ol className="dp-evidence">{altAdresler.slice(0, 20).map(x => <li key={x}><b>·</b><code style={{ fontSize: 12 }}>{x}</code></li>)}</ol>
            <p className="dp-muted">Aynı sunucunun alt adresleri (posta, panel vb.). Tek kapatma talebi hepsini kapsar.</p>
          </details>
        )}
      </Bolum>

      {/* TEKNİK BİLGİLER — önce 6 öz bilgi, ayrıntılar katlı */}
      <Bolum baslik="Teknik bilgiler" alt="Önce özet; tüm kayıtlar aşağıda" sayi={alanlar.length ? `${alanlar.length + ekSayi} bilgi` : osintLoading ? 'yükleniyor…' : 'tarama bekleniyor'}>
        {alanlar.length || kimlik ? (<>
          <div className="dp-oz6">
            <div><small>Kayıt</small><b className={kayitTarihi ? '' : 'na'}>{kayitTarihi || 'Veri yok'}</b>{alanDeger('Domain yaşı') && <span>{alanDeger('Domain yaşı')}</span>}</div>
            <div><small>Kayıt firması</small><b className={kayitFirmasi ? '' : 'na'}>{kayitFirmasi || 'Veri yok'}</b>{kimlik?.rdap && <span>{kimlik.rdap.sahipOrg || kimlik.rdap.sahip || (kimlik.rdap.gizlilik === true ? 'Sahip gizlenmiş (gizlilik servisi / redaksiyon)' : 'Sahip bilgisi yok')}</span>}</div>
            <div><small>Sunucu</small><b className={alanDeger('IP adresi') ? '' : 'na'}>{alanDeger('IP adresi') || 'Çözülmedi'}</b>{alanDeger('Sunucu ülkesi') && <span>{alanDeger('Sunucu ülkesi')}</span>}</div>
            <div><small>Barındırma</small><b className={alanDeger('Barındırma') ? '' : 'na'}>{alanDeger('Barındırma') || 'Veri yok'}</b>{alanDeger('Ağ (ASN)') && <span>{alanDeger('Ağ (ASN)')}</span>}</div>
            <div><small>Sertifika</small><b className={sertifikaOz ? '' : 'na'}>{sertifikaOz || 'Veri yok'}</b>{kimlik?.ct && <span>{kimlik.ct.sertifikalar.length} sertifika · {kimlik.ct.hostlar.length} alan</span>}</div>
            <div><small>Engel / itibar</small><b className={engelOz ? '' : 'na'}>{engelOz || 'Kayıt yok'}</b>{alanDeger('VirusTotal') && <span>VirusTotal: {alanDeger('VirusTotal')}</span>}</div>
          </div>
          <details className="dp-detay">
            <summary>Tüm kayıtlar ({alanlar.length + ekSayi})</summary>
            <div className="dp-gruplar">
              {gruplar.map(g => (
                <section key={g.ad} className="dp-grup">
                  <h5>{g.ad}</h5>
                  <dl className="dp-facts">
                    {g.ad === 'Kimlik ve kayıt sahibi' && kimlik?.rdap && (<>
                      <div><dt>Kayıt sahibi</dt><dd className={kimlik.rdap.sahip || kimlik.rdap.sahipOrg ? '' : 'na'}>{kimlik.rdap.sahipOrg || kimlik.rdap.sahip || (kimlik.rdap.gizlilik ? 'Gizlenmiş: gizlilik servisi ya da ICANN redaksiyonu' : 'Açıklanmadı')}</dd></div>
                      <div><dt>Gizlilik</dt><dd>{kimlik.rdap.gizlilik === true ? 'Var · sahip adı açıklanmıyor' : kimlik.rdap.gizlilik === false ? 'Yok · sahip açık' : 'Belirlenemedi'}</dd></div>
                      {kimlik.rdap.bitis && <div><dt>Bitiş tarihi</dt><dd>{kimlik.rdap.bitis}</dd></div>}
                      {kimlik.rdap.guncelleme && <div><dt>Son güncelleme</dt><dd>{kimlik.rdap.guncelleme}</dd></div>}
                      {kimlik.rdap.durumlar.length > 0 && <div><dt>Kayıt durumu</dt><dd>{kimlik.rdap.durumlar.join(', ')}</dd></div>}
                      <div><dt>Geçmiş sahipler</dt><dd className="na">Geçmiş WHOIS kaynağı bağlı değil</dd></div>
                    </>)}
                    {g.satirlar.map((al, i) => <div key={i}><dt>{al.ad}</dt><dd>{al.deger}</dd></div>)}
                  </dl>
                  {g.ad === 'Sertifika ve alt alanlar' && kimlik?.ct && (<>
                    {kimlik.ct.hostlar.length > 0 ? <div className="dp-chips">{kimlik.ct.hostlar.slice(0, 24).map(h => <code key={h} className={h === o.domain ? 'ana' : ''}>{h}</code>)}{kimlik.ct.hostlar.length > 24 && <code>+{kimlik.ct.hostlar.length - 24}</code>}</div> : <p className="dp-muted">Sertifika günlüğünde alt alan görülmedi.</p>}
                    {kimlik.ct.wildcard && <p className="dp-muted">Joker (*.) sertifika var: yeni sertifika almadan istediği alt alanı açabilir.</p>}
                  </>)}
                </section>
              ))}
              {!gruplar.some(g => g.ad === 'Sertifika ve alt alanlar') && kimlik?.ct && kimlik.ct.hostlar.length > 0 && (
                <section className="dp-grup"><h5>Sertifika ve alt alanlar</h5><div className="dp-chips">{kimlik.ct.hostlar.slice(0, 24).map(h => <code key={h} className={h === o.domain ? 'ana' : ''}>{h}</code>)}</div></section>
              )}
              <section className="dp-grup">
                <h5>Benzer alan adları · aynı marka</h5>
                {benzerler.length ? (<>
                  <ol className="dp-benzer">{benzerler.slice(0, 10).map(b => <li key={b.domain}><code>{b.domain}</code><em>{yayindaMi(b) ? 'yayında' : b.durum || 'pasif'}</em></li>)}</ol>
                  <p className="dp-muted">{benzerler.length} benzer adres izleniyor; bu listede marka adının türevleriyle alınmış diğer adresler yer alır.</p>
                </>) : <p className="dp-muted">Bu marka için başka benzer adres izlenmiyor.</p>}
              </section>
              {/* KAMPANYA BAĞLANTILARI — güçlü (aynı operatör) ile yalnız ortak altyapı ayrı gösterilir.
                  Eski backend `iliski` döndürmezse eşleşen listesi dürüst başlıkla gösterilir. */}
              {iliski ? (<>
                {guclu.length > 0 && (
                  <section className="dp-grup">
                    <h5>Kampanya bağlantıları · aynı operatör</h5>
                    <ol className="dp-benzer">{guclu.slice(0, 12).map(g => <li key={g.domain}><code>{g.domain}</code><em>{g.neden}</em></li>)}</ol>
                    {guclu.length > 12 && <p className="dp-muted">+{guclu.length - 12} adres daha.</p>}
                  </section>
                )}
                {altyapi.length > 0 && (
                  <section className="dp-grup dp-soluk">
                    <h5>Aynı altyapıyı paylaşan adresler</h5>
                    <ol className="dp-evidence">{altyapi.slice(0, 12).map(k => <li key={k}><b>·</b><code style={{ fontSize: 12 }}>{k}</code></li>)}</ol>
                    {altyapi.length > 12 && <p className="dp-muted">+{altyapi.length - 12} adres daha.</p>}
                    <p className="dp-muted">Aynı barındırma veya park servisi; tek başına aynı saldırgan kanıtı değildir.</p>
                  </section>
                )}
              </>) : kardesler.length > 0 ? (
                <section className="dp-grup dp-soluk">
                  <h5>Benzer altyapı veya takip kimliği</h5>
                  <ol className="dp-evidence">{kardesler.slice(0, 12).map(k => <li key={k}><b>·</b><code style={{ fontSize: 12 }}>{k}</code></li>)}</ol>
                  {kardesler.length > 12 && <p className="dp-muted">+{kardesler.length - 12} adres daha.</p>}
                  <p className="dp-muted">Aynı altyapı veya takip kimliğiyle eşleşen adresler; tek site değil, kampanya olabilir. Ortak barındırma tek başına aynı saldırgan kanıtı değildir.</p>
                </section>
              ) : null}
              {osint && !(iliski ? guclu.length + altyapi.length : kardesler.length) && (
                <section className="dp-grup">
                  <h5>Kampanya bağlantıları</h5>
                  <p className="dp-muted">Operatör bağlantısı tespit edilmedi.</p>
                </section>
              )}
            </div>
          </details>
        </>) : (
          <dl className="dp-facts"><div><dt>İlk görülme</dt><dd>{o.time ?? '—'}</dd></div><div><dt>Son kontrol</dt><dd>{goreliZaman(o.sonKontrol)}</dd></div></dl>
        )}
        <p className="dp-muted">Erişilemeyen bir adres otomatik olarak “kapatıldı” sayılmaz.</p>
      </Bolum>

      {/* DEĞERLENDİRME — katlı */}
      <Bolum baslik="Değerlendirme" alt="Suç türü, saldırı aşaması, analiz notu" acik={false} sayi={kategoriler.length ? `${assessedCount} tür işaretli` : undefined}>
        {osint?.risk != null && Math.abs(osint.risk - o.risk) >= 15 && <p className="dp-muted">Derin analiz bu adresi {osint.risk}/100 görüyor; başlıktaki {o.risk} ilk tespit puanıdır. Uzman kararı ikisinin de üstündedir.</p>}
        <div className="dp-crimes">{(kategoriler.length ? kategoriler.map(k => ({ type: k.ad, level: k.seviye })) : a.crimes).map(c => <div key={c.type}><span>{c.type}</span><b className={c.level === 'Yüksek' ? 'hi' : ''}>{c.level === 'Yok' ? 'Tespit edilmedi' : (c.level ?? '—')}</b></div>)}</div>
        <p className="dp-muted">“Tespit edilmedi” = yapılan kontrolde bulgu çıkmadı; “kesinlikle yok” anlamına gelmez.</p>
        <h4 className="dp-h4">Saldırı aşaması {asamalar.length ? `${asama + 1}/${asamalar.length}` : stagesKnown ? `${a.stages.filter(s => s.done).length}/${a.stages.length}` : ''}</h4>
        <ol className="dp-stages">
          {asamalar.length
            ? asamalar.map((s, i) => <li key={s} className={`${i <= asama ? 'done' : 'unk'} ${i === asama ? 'now' : ''}`}>{i <= asama ? <CheckCircle2 /> : <Circle />}<span>{s}</span>{i === asama && <em>şu an burada</em>}</li>)
            : a.stages.map((s, i) => <li key={s.label} className={`${s.done ? 'done' : s.done === false ? 'no' : 'unk'} ${i === a.current ? 'now' : ''}`}>{s.done ? <CheckCircle2 /> : s.done === false ? <Circle /> : <HelpCircle />}<span>{s.label}</span>{i === a.current && <em>şu an burada</em>}</li>)}
        </ol>
        {dedektif && (
          <>
            <h4 className="dp-h4">Analiz notu {dedektif.guven ? `· güven ${dedektif.guven}` : ''}</h4>
            <dl className="dp-facts">
              {dedektif.tur && <div><dt>Tür</dt><dd>{dedektif.tur}</dd></div>}
              {dedektif.hedef && <div><dt>Hedef</dt><dd>{dedektif.hedef}</dd></div>}
              {dedektif.paraYontemi && <div><dt>Para yöntemi</dt><dd>{dedektif.paraYontemi}</dd></div>}
            </dl>
            {dedektif.operasyon && <p className="dp-muted">{dedektif.operasyon}</p>}
            {dedektif.gerekce?.length ? <ul className="dp-evidence">{dedektif.gerekce.map((g, i) => <li key={i}><b>·</b><span>{g}</span></li>)}</ul> : null}
          </>
        )}
      </Bolum>

      {/* MÜDAHALE */}
      <Bolum baslik="Müdahale" alt="Engelleme durumu ve başvuru kanalı">
        <span className={`dp-now ${engelDurum.tone}`}>{engelDurum.tone ? <AlertTriangle /> : <Info />}{engelDurum.text}</span>
        {(registrarAlan || abuseAlan) && (
          <dl className="dp-facts" style={{ marginTop: 10 }}>
            {registrarAlan && <div><dt>Kayıt firması</dt><dd>{registrarAlan}</dd></div>}
            {abuseAlan && <div><dt>Şikayet (abuse)</dt><dd>{abuseAlan}</dd></div>}
          </dl>
        )}
        <div className="dp-katmanlar">
          <h5>Bu site şu an kimde açılmıyor?{engel && <span>{engel.engelli} / {engel.olculen} katmanda engelli</span>}</h5>
          {engelYuk && <p className="dp-muted">Koruma katmanları sorgulanıyor…</p>}
          {!engelYuk && !engel && <p className="dp-muted">Koruma katmanları şu an sorgulanamadı.</p>}
          {engel && engel.cozuluyor === false && <p className="dp-muted">Alan adı şu an hiçbir yerde çözülmüyor; site zaten açılmıyor.</p>}
          {engel && (
            <ul>
              {engel.katmanlar.map(k => (
                <li key={k.id} className={k.durum}>
                  {k.durum === 'engelli' ? <CheckCircle2 /> : k.durum === 'acik' ? <AlertTriangle /> : <HelpCircle />}
                  <span><b>{k.ad}</b><small>{k.kapsam}{k.ayrinti ? ` — ${k.ayrinti}` : ''}</small>{erkenlikMetni(engel.erkenlik?.katman?.[k.id]) && <small className="erken">{erkenlikMetni(engel.erkenlik?.katman?.[k.id])}</small>}</span>
                  <em>{k.durum === 'engelli' ? 'Engelli' : k.durum === 'acik' ? 'Hâlâ açılıyor' : 'Ölçülemedi'}</em>
                </li>
              ))}
            </ul>
          )}
          {engel?.erkenlik && (() => {
            const e = engel.erkenlik, ks = Object.values(e.katman).filter(Boolean) as KatmanErkenlik[];
            const once = ks.filter(x => x.tur !== 'zaten-engelli').length;
            return ks.length > 0 ? <p className="dp-erken-ozet">Bu siteyi {fmt(e.tespit)} tarihinde bulduk. O sırada ölçebildiğimiz {ks.length} koruma noktasından {once === ks.length ? 'hiçbiri' : `${once} tanesi`} henüz engellemiyordu. <span>{e.olcumSayisi} ölçüm, sonuncusu {fmt(e.sonOlcum)}.</span></p> : null;
          })()}
          {engel && <p className="dp-muted">Engelli katmanı kullananlar siteyi açamaz; herkes için kapalı demek değildir. Engel kararını her katmanın sahibi verir, biz bildirir ve sonucu ölçeriz.</p>}
        </div>
        <div className="detail-actions">
          <Button className="cds-btn cds-primary" onClick={onReport} disabled={inc?.karar === 'ILGISIZ'}>Kapatma talebi gönder <ArrowRight /></Button>
          <Button className="cds-btn cds-secondary" onClick={onDownload}>Raporu indir <Download /></Button>
        </div>
        <p className="dp-muted">Kapatma garantisi verilmez. Biz kanıtı ve doğru başvuru kanalını hazırlarız; kapatmayı registrar / USOM yapar.</p>
      </Bolum>

      {/* İZLEME GEÇMİŞİ */}
      <Bolum baslik="İzleme geçmişi" acik={false} sayi={olaylar.length ? `${olaylar.length} olay` : 'kayıt yok'}>
        <ol className="dp-stages">
          {olaylar.map((ev, i) => <li key={i} className="done"><CheckCircle2 /><span>{ev.baslik}{ev.not ? <em style={{ display: 'block', fontStyle: 'normal', color: 'var(--text-muted)', fontSize: 11 }}>{ev.not}</em> : null}</span><em style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>{fmt(ev.t)}</em></li>)}
          {olaylar.length === 0 && <li className="unk"><HelpCircle /><span>Bu adres için izleme kaydı yok.</span></li>}
        </ol>
      </Bolum>

      {izole && <IzoleTarayici adres={o.domain} baglantiAl={fetchIzoleBaglanti} onKapat={() => setIzole(false)} />}

      {/* BÜYÜTME */}
      {buyuk && (
        <div className="dp-lightbox" role="dialog" aria-modal="true" aria-label={`${buyuk.ad} görüntüsü`} onClick={() => setBuyuk(null)}>
          <div onClick={e => e.stopPropagation()}>
            <header><span><b>{buyuk.ad}</b> · {buyuk.kaynak}{buyuk.adres ? ` · ${buyuk.adres}` : ''}</span><Button variant="ghost" size="icon" onClick={() => setBuyuk(null)} aria-label="Kapat"><X /></Button></header>
            <img src={buyuk.src} alt={`${buyuk.ad} görünümü`} />
          </div>
        </div>
      )}
    </aside>
  );
}
