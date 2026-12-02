export type Status = 'Aktif tehdit' | 'İzlemede' | 'İnceleniyor' | 'Elendi';
// İNCELEME — adres için verilmiş karar. kaynak "operator" = uzman onayı (kesin), "analist" = otomatik
// inceleme (öneri). Müşteri bunu "Taklit doğrulandı / Taklit değil / Belirsiz" olarak görür.
export type Inceleme = { karar: 'TAKLIT' | 'ILGISIZ' | 'BELIRSIZ'; kaynak: 'operator' | 'analist'; guven?: 'yuksek' | 'orta' | 'dusuk'; gerekce?: string; zaman: number };
// katman (backend triajı): SUPHELI = marka + Türkçe yem/kanıt · ADAY = marka kendi parçası · HAM = marka yalnız
// başka kelimenin içinde (cryptokingdom ⊃ toki). HAM müşteriye gösterilmez (Elendi: otomatik eleme).
export type Katman = 'SUPHELI' | 'ADAY' | 'HAM';
export type Observation = {
  domain: string; risk: number; status: Status; time?: string; access?: string; zaman?: number; inceleme?: Inceleme; katman?: Katman;
  anaAlan?: string;                                               // alt adresleri tek satırda toplamak için (webmail.x.com → x.com)
  durum?: 'aktif-tuzak' | 'park' | 'yayinda-degil' | 'canli';    // backend canlılık kararı — "şu an ne oluyor"
  sonKontrol?: number;                                            // son tarama zamanı (ms)
  neden?: string;                                                 // tek cümle: neden listede
  bildirildi?: boolean;                                           // USOM/registrar bildirimi yapıldı mı
  kanitVar?: boolean;                                             // yakalama anı görüntüsü saklı mı
  sinyaller?: string[];                                           // somut bulgular (jenerik cümleler elenmiş) — detay "Neden riskli?"
  karaListe?: string;                                             // "USOM", "Cloudflare" gibi — satır ile detay aynı şeyi söylesin
};
export const customer = { name: 'TOKİ', updated: '7 Ekim 2026, 17:29', reference: { total: 49, active: 36, review: 1, watch: 12, closed: 8, reported: 5, new: 10 } };
export const observations: Observation[] = [
  { domain: 'toki-basvurubilgisistem.click', risk: 100, status: 'Aktif tehdit', access: 'HTTP 403' },
  { domain: 'toki-basvurusistemi.rest', risk: 70, status: 'Aktif tehdit', time: '7 Eki, 17:29' },
  { domain: 'basvuru-yap-toki.sbs', risk: 70, status: 'Aktif tehdit', time: '7 Eki, 14:18' },
  { domain: '2026toplukonut.sbs', risk: 70, status: 'Aktif tehdit', time: '7 Eki, 14:15' },
  { domain: 'toki-app.site', risk: 57, status: 'İnceleniyor' },
  { domain: 'toki.live', risk: 25, status: 'İzlemede' },
  { domain: 'basvurular-sizinle-toki.sbs', risk: 25, status: 'İzlemede', time: '7 Eki, 14:18' },
  { domain: 'toki.buzz', risk: 25, status: 'İzlemede' },
];
export const official = [
  { domain: 'toki.gov.tr', label: 'Ana site' }, { domain: 'talep.toki.gov.tr', label: 'Talep' },
  { domain: 'taksit.toki.gov.tr', label: 'Taksit' }, { domain: 'satis.toki.gov.tr', label: 'Satış' },
];
export function summarize(rows: Observation[]) {
  const unique = [...new Map(rows.map(row => [row.domain, row])).values()];
  return { total: unique.length, active: unique.filter(r => r.status === 'Aktif tehdit').length, review: unique.filter(r => r.status === 'İnceleniyor').length, watch: unique.filter(r => r.status === 'İzlemede').length, highest: Math.max(0, ...unique.map(r => r.risk)) };
}
export function extensionGroups(rows: Observation[]) {
  const groups = new Map<string, Observation[]>();
  for (const row of [...new Map(rows.map(r => [r.domain, r])).values()]) {
    const extension = '.' + row.domain.split('.').at(-1);
    groups.set(extension, [...(groups.get(extension) ?? []), row]);
  }
  return [...groups.entries()].map(([name, records]) => ({ name, records, count: records.length })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
export function exportObservations(rows: Observation[]) {
  const text = '\uFEFFMIRLEON — ' + customer.name + ' — Örnek kayıtlar; canlı veri değildir.\nKayıt sayısı;' + rows.length + '\nAlan adı;Risk puanı;Durum;İlk görülme;Erişim\n' + rows.map(r => `${r.domain};${r.risk};${r.status};${r.time ?? 'Belirtilmemiş'};${r.access ?? 'Bilgi yok'}`).join('\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'mirleon-ornek-rapor.csv'; anchor.click(); URL.revokeObjectURL(url);
}
import { API_BASE } from '@/lib/api';
import { raporBaslat } from '@/lib/rapor-indir';
/** Dinamik teknik inceleme raporu: her marka ve alan adı için canlı veriden PDF (13 sayfa) üretir. */
export function raporUrl(domain: string, marka: string) {
  return `${API_BASE}/api/editoryal-rapor?domain=${encodeURIComponent(domain)}&marka=${encodeURIComponent(marka)}`;
}
export function openTechnicalReport(domain: string, marka: string) {
  if (!domain) return;
  void raporBaslat(domain, marka); // panel içi ilerleme kutusu; PDF bitince indirilir
}
/** Raporun sabit yapısı (içerik her adres için canlı üretilir; buradaki değerler uydurulmaz). */
export const reportInfo = {
  pages: 13,
  scope: [
    'Rapor tek bir alan adını inceler: kayıt ve ağ altyapısı, gerçek tarayıcılarla ölçülen davranış ve kanıt düzeni.',
    'Altyapı kayıtları dış kaynaklardan doğrulanır; davranış Chrome, Edge, Firefox, Android Chrome ve iOS Safari ile yurt dışı ve Türkiye çıkışından ölçülür.',
    'Ölçülemeyen her değer raporda “Veri yok / Ölçülmedi” olarak kalır; sayısal risk puanı üretilmez, kapatma hizmet kapsamında değildir.',
  ],
  sections: [
    { title: 'Yönetici özeti', page: 4, about: 'Tespit, davranış, karar ve öneri; dört kısa paragraf.' },
    { title: 'Kapsam, yöntem ve kanıt dili · Teknik göstergeler (IOC)', page: 5, about: 'Kanıt etiketleri ve defang edilmiş gösterge listesi, türlerin açıklamasıyla.' },
    { title: 'DNS ve ağ altyapısı', page: 6, about: 'Altyapı matrisi ve zaman çizgisi: kayıt, sertifika, liste, tespit.' },
    { title: 'Gözlemlenen davranış ve alternatif açıklamalar', page: 7, about: 'Olay zinciri ve teknik kontroller: cloaking, doorway, yönlendirme, coğrafya, tarayıcı farkı, giriş formu, marka varlığı, bot doğrulama.' },
    { title: 'Şekil 1–3', page: 8, about: 'Masaüstü tarayıcılar, telefon tarayıcıları ve giriş → park/sayaç → son hedef kareleri.' },
    { title: 'Kanıt envanteri · Doğrulama planı', page: 11, about: 'Toplanan kanıtlar, SHA-256 zinciri ve yeniden üretim adımları.' },
    { title: 'Aksiyon · Kaynakça ve teslim', page: 12, about: 'Muhatap bazlı öneriler, kaynaklar ve teslim paketi.' },
    { title: 'Referanslar · Belge kontrolü', page: 13, about: 'TLP, STIX, RFC 3339, NIST, ATT&CK uygulaması; eksik kanıtlar ve onay kapısı.' },
  ],
};
export function pageHead(title: string, description: string) {
  return { meta: [{ title: `${title} | MIRLEON` }, { name: 'description', content: description }, { property: 'og:title', content: `${title} | MIRLEON` }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] };
}

export const crimeTypes = ['Kimlik avı', 'Marka taklidi', 'Zararlı yazılım', 'Dolandırıcılık', 'Yasadışı bahis'] as const;
export type CrimeLevel = 'Yüksek' | 'Orta' | 'Düşük' | 'Yok' | 'Belirsiz';
export type Intel = {
  registered?: string; dns?: boolean; tls?: boolean; live?: boolean; brandAssets?: boolean; loginForm?: boolean; credentialHarvest?: boolean;
  ip?: string; asn?: string; country?: string; host?: string; registrar?: string; ca?: string; usomListed?: boolean;
  sameIpSites?: number; virusTotal?: [number, number]; faviconSiblings?: string[]; crimes?: Partial<Record<(typeof crimeTypes)[number], CrimeLevel>>;
};
export const intel: Record<string, Intel> = {};
const stageDefs: [string, keyof Intel][] = [['Alan adı kaydı', 'registered'], ['DNS aktif', 'dns'], ['TLS sertifika', 'tls'], ['Web yayında', 'live'], ['Marka varlıkları', 'brandAssets'], ['Giriş formu', 'loginForm'], ['Kimlik toplama', 'credentialHarvest']];
const brandToken = (name: string) => name.toLocaleLowerCase('tr').replace(/İ/g, 'i').replace(/ı/g, 'i').replace(/[^a-z0-9]/g, '');
/** Derives explainable facts only from supplied fields; unknown stays unknown (null). */
export function analyzeObservation(o: Observation, data: Intel = intel[o.domain] ?? {}, asOf = '2026-10-07', brandName: string = customer.name, officialDomains: string[] = official.map(x => x.domain)) {
  const official_ = officialDomains.length ? officialDomains : official.map(x => x.domain);
  const isOfficial = official_.some(d => o.domain === d || o.domain.endsWith('.' + d));
  const brandInName = o.domain.replace(/[^a-z0-9]/g, '').includes(brandToken(brandName));
  const stages = stageDefs.map(([label, key]) => ({ label, done: data[key] === undefined ? null : Boolean(data[key]) }));
  const current = stages.reduce((last, s, i) => (s.done ? i : last), -1);
  const ageDays = data.registered ? Math.floor((Date.parse(asOf) - Date.parse(data.registered)) / 86400000) : null;
  const evidence: string[] = [];
  if (!isOfficial && brandInName) evidence.push(`Alan adı "${brandName}" adını taşıyor ancak resmî adreslerden (${official_[0] ?? '—'}) biri değil.`);
  if (!isOfficial && official_[0]) { const ext = o.domain.split('.').slice(-1)[0]; const resmiExt = official_[0].split('.').slice(-1)[0]; if (ext !== resmiExt) evidence.push(`Uzantı .${ext}; markanın resmî uzantısı (.${resmiExt}) değil.`); }
  if (o.access) evidence.push(`Sunucu ziyaretçileri reddediyor (${o.access}); içerik doğrulanamadı.`);
  if (data.usomListed) evidence.push('USOM resmi zararlı listesinde.');
  if (data.sameIpSites && data.sameIpSites >= 100) evidence.push(`Aynı IP adresinde ${data.sameIpSites}+ site barındırılıyor.`);
  if (data.faviconSiblings && data.faviconSiblings.length >= 2) evidence.push(`Aynı simgeyi kullanan ${data.faviconSiblings.length} kardeş site bulundu.`);
  if (data.virusTotal && data.virusTotal[0] > 0) evidence.push(`VirusTotal: ${data.virusTotal[0]}/${data.virusTotal[1]} firma şüpheli buldu.`);
  const crimes = crimeTypes.map(t => ({ type: t, level: data.crimes?.[t] ?? null }));
  return { isOfficial, brandInName, stages, current, ageDays, evidence, crimes };
}
