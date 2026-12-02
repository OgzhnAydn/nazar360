// Canlı backend (siber-bildir-web) bağlantısı — panel verisini GERÇEK servislerden çeker.
// Dev: VITE_API_BASE yoksa localhost:3000 (backend dev). Prod: VITE_API_BASE = yayındaki backend URL.
// Backend'in ilgili GET uçlarında CORS açık olmalı (markalar / marka-adaylari / osint).
import type { Observation, Status, Inceleme, Katman } from "./customer-data";
export type { Observation, Status, Inceleme, Katman };

const ENV = (import.meta as unknown as { env?: Record<string, string> }).env ?? {};
// Üretimde VITE_API_BASE tanımsızsa localhost'a düşmesin (müşteri boş ekran görür): canlı backend varsayılan.
const YEREL = typeof location !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const RAW_BASE = ENV["VITE_API_BASE"] ?? (YEREL ? "http://localhost:3000" : "https://siber-bildir-web.vercel.app");
export const API_BASE = String(RAW_BASE).replace(/\/+$/, "");

export type Brand = { anahtar: string; ad: string; resmi: string[]; yaygin?: boolean };
export type Aday = {
  domain: string;
  marka: string;
  markaAdi?: string;
  skor: number;
  durum?: "aktif-tuzak" | "park" | "yayinda-degil" | "canli";
  zaman?: number;
  kaynak?: string;
  seviye?: string;
  sinyaller?: string[];
  bildirim?: unknown;
  access?: string;
  inceleme?: Inceleme | null; // backend incelemeOzeti: operatör damgası > analist önerisi
  katman?: Katman;            // backend triajı; HAM = tesadüfi isim benzerliği → müşteriye gösterilmez
  anaAlan?: string;
  sonTarama?: number;
  kanit?: unknown;
};

// CANLI DURUM — müşteri için skor değil "şu an ne oluyor": üç seviye + ton. Dürüst: canlılık kaydı yoksa
// "Kontrol bekliyor" (uydurmayız).
export type CanliDurum = { etiket: string; tone: "danger" | "warning" | "ok" | "" };
export function canliDurum(o: { durum?: Aday["durum"]; access?: string }): CanliDurum {
  if (o.durum === "aktif-tuzak") return { etiket: "Yayında · giriş formu", tone: "danger" };
  if (o.durum === "canli") return { etiket: "Yayında", tone: "danger" };
  if (o.durum === "park") return { etiket: "Park sayfası", tone: "warning" };
  if (o.durum === "yayinda-degil") return { etiket: "Yayında değil", tone: "ok" }; // kaldırıldığı kesin değil (origin kapalı / A kaydı yok)
  if (o.access) return { etiket: `Erişim kısıtlı (${o.access})`, tone: "warning" };
  return { etiket: "Kontrol bekliyor", tone: "" };
}
const kisalt = (s: string, n = 96) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
// Jenerik cümleler (her satırda aynı): "X gibi görünüyor", "Marka adını içeren/taşıyan…", "… taramasında bulundu".
const JENERIK = /gibi görünüyor|Marka adını (içeren|taşıyan)|taramasında bulundu|typosquat izlemede/i;
export const somutSinyaller = (a: Aday): string[] => (a.sinyaller ?? []).filter((x) => !JENERIK.test(x)).map((x) => x.replace(/^Bu adres /, ""));
// KARA LİSTE — sinyallerden "…listelerinde: Cloudflare." ya da "USOM … listesinde" yakalanır; satır ile detay aynı şeyi söyler.
export function karaListeOzeti(a: Aday): string | undefined {
  const k: string[] = [];
  for (const s of a.sinyaller ?? []) {
    const m = s.match(/listelerinde:\s*([^.]+)\./i);
    if (m?.[1]) k.push(...m[1].split(/[,·]/).map((x) => x.trim()).filter(Boolean));
    if (/USOM/i.test(s) && /listesinde/i.test(s)) k.push("USOM");
  }
  return k.length ? [...new Set(k)].join(", ") : undefined;
}
// TEK CÜMLE NEDEN — satırda "neden listede?" cevabı: inceleme gerekçesi > somut sinyal > kanıt kaydı.
export function nedenOzeti(a: Aday): string | undefined {
  if (a.inceleme?.gerekce) return kisalt(a.inceleme.gerekce);
  const s = somutSinyaller(a)[0];
  if (s) return kisalt(s);
  if (a.kanit) return "Yakalama anı görüntüsü kaydedildi";
  return undefined;
}

// SİTE = aynı ana alanın adresleri tek kayıt (webmail./cpanel. alt adresleri). TEK SAYI KAYNAĞI:
// genel bakış, liste, sol menü rozeti hep site sayar; adres sayısı ayrıca verilir.
export type Site = { temsilci: Observation; uyeler: Observation[] };
export const yayindaMi = (o: Observation) => o.durum === "aktif-tuzak" || o.durum === "canli";
export function grupla(obs: Observation[]): Site[] {
  const m = new Map<string, Site>(); const out: Site[] = [];
  for (const o of obs) {
    const k = o.anaAlan || o.domain; const g = m.get(k);
    if (g) { g.uyeler.push(o); if (o.risk > g.temsilci.risk) g.temsilci = o; }
    else { const g2: Site = { temsilci: o, uyeler: [o] }; m.set(k, g2); out.push(g2); }
  }
  // Sıra: şu an yayında olanlar önce, sonra risk, sonra en yeni.
  return out.sort((x, y) => Number(yayindaMi(y.temsilci)) - Number(yayindaMi(x.temsilci)) || y.temsilci.risk - x.temsilci.risk || (y.temsilci.zaman ?? 0) - (x.temsilci.zaman ?? 0));
}

// GERÇEK VE SAHTE — sahte adrese EN YAKIN resmî adres (ortak parça sayısı) ve farkların işaretlenmesi.
const parcala = (d: string) => d.toLowerCase().split(/[.-]/).filter(Boolean);
export function enYakinResmi(sahte: string, resmi: string[]): string | undefined {
  if (!resmi.length) return undefined;
  const sp = parcala(sahte);
  let enIyi = resmi[0], enIyiPuan = -1;
  for (const r of resmi) {
    const rp = new Set(parcala(r));
    const puan = sp.filter((p) => rp.has(p)).length * 10 - r.length / 100; // eşitlikte kısa olan
    if (puan > enIyiPuan) { enIyiPuan = puan; enIyi = r; }
  }
  return enIyi;
}
export type FarkParca = { t: string; fark: boolean };
export function farkParcalari(sahte: string, resmi?: string): FarkParca[] {
  if (!resmi) return [{ t: sahte, fark: false }];
  const rp = new Set(parcala(resmi)); const tireVar = resmi.includes("-");
  return (sahte.toLowerCase().match(/[^.-]+|[.-]/g) ?? [sahte]).map((t) => (
    t === "." ? { t, fark: false } : t === "-" ? { t, fark: !tireVar } : { t, fark: !rp.has(t) }
  ));
}
// GÖRELİ ZAMAN — "2 sa önce" (müşteri mutlak saat değil tazelik ister).
export function goreliZaman(t?: number): string {
  if (!t) return "—";
  const dk = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (dk < 1) return "az önce";
  if (dk < 60) return `${dk} dk önce`;
  const sa = Math.round(dk / 60);
  if (sa < 48) return `${sa} sa önce`;
  return `${Math.round(sa / 24)} gün önce`;
}

// Müşteri durumu RİSK-öncelikli (durum değil): müşteri için anlamlı olan risktir.
//  • İNCELEME kararı her şeyin üstünde: "İlgisiz" → Elendi (müşteri listesinden düşer, gürültü yok);
//    "Taklit" → Aktif tehdit (skor ne olursa olsun; insan/analist doğruladı).
//  • kaldırılmış (yayinda-degil)   → İzlemede  (pasif; artık erişilemez)
//  • risk ≥ 70                      → Aktif tehdit  (yüksek-riskli taklit; park olsa da bildirmeli)
//  • 40 ≤ risk < 70                 → İnceleniyor
//  • risk < 40                      → İzlemede  (düşük risk, sadece takip)
// Böylece 40 tane risk-25 alt-alan "aktif" şişirmez; risk-79 taklitler (park olsa da) gizlenmez.
export function statusOf(a: Aday): Status {
  const risk = a.skor ?? 0;
  if (a.inceleme?.karar === "ILGISIZ") return "Elendi";
  if (a.inceleme?.karar === "TAKLIT") return "Aktif tehdit";
  if (a.katman === "HAM") return "Elendi"; // "cryptokingdom" gibi tesadüfi benzerlik — operatör ekranı da saymaz
  if (a.durum === "yayinda-degil") return "İzlemede";
  if (risk >= 70) return "Aktif tehdit";
  if (risk >= 40) return "İnceleniyor";
  return "İzlemede";
}
// Pasif = erişimi sonlanmış / kaldırılmış (dürüst: "kapatıldı" demeyiz).
export const isPasif = (a: Aday) => a.durum === "yayinda-degil";
const fmtTime = (z?: number) =>
  z ? new Date(z).toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : undefined;
export const toObservation = (a: Aday): Observation => {
  const o: Observation = { domain: a.domain, risk: a.skor ?? 0, status: statusOf(a) };
  const t = fmtTime(a.zaman);
  if (t) o.time = t;
  if (a.zaman) o.zaman = a.zaman; // sayısal zaman damgası — zaman filtresi (Anlık/24s/7gün) için
  if (a.access) o.access = a.access;
  if (a.inceleme) o.inceleme = a.inceleme;
  if (a.katman) o.katman = a.katman;
  if (a.anaAlan) o.anaAlan = a.anaAlan;
  if (a.durum) o.durum = a.durum;
  if (a.sonTarama) o.sonKontrol = a.sonTarama;
  const n = nedenOzeti(a);
  if (n) o.neden = n;
  if (a.bildirim) o.bildirildi = true;
  if (a.kanit) o.kanitVar = true;
  const ss = somutSinyaller(a);
  if (ss.length) o.sinyaller = ss;
  const kl = karaListeOzeti(a);
  if (kl) o.karaListe = kl;
  return o;
};

// TEK SAYI KAYNAĞI — her sayı SİTE bazlı (alt adresler tek kayıt). Elenenler toplamlara girmez, ayrı sayılır.
export type Reference = { total: number; adres: number; active: number; watch: number; review: number; reported: number; closed: number; new: number; yayinda: number; elenen: number };
export function computeReference(siteler: Site[], elenenSite: number, adres: number): Reference {
  const t = siteler.map((s) => s.temsilci);
  const gunBasi = new Date(); gunBasi.setHours(0, 0, 0, 0);
  return {
    total: siteler.length,
    adres,
    active: t.filter((o) => o.status === "Aktif tehdit").length,
    watch: t.filter((o) => o.status === "İzlemede").length,
    review: t.filter((o) => o.status === "İnceleniyor").length,
    reported: siteler.filter((s) => s.uyeler.some((u) => u.bildirildi)).length,
    closed: t.filter((o) => o.durum === "yayinda-degil").length,
    new: siteler.filter((s) => s.uyeler.some((u) => (u.zaman ?? 0) >= gunBasi.getTime())).length, // BUGÜN bulunan
    yayinda: siteler.filter((s) => s.uyeler.some(yayindaMi)).length,
    elenen: elenenSite,
  };
}

// ── ERİŞİM ANAHTARI (müşteri girişi) ── anahtar tarayıcıda saklanır, her istekte X-Panel-Token olarak gider.
// Sunucu 401 dönerse (anahtar yok/süresi dolmuş) kullanıcı /giris'e yönlendirilir.
const ERISIM_KEY = "mirleon-erisim";
export function erisimOku(): string { try { return localStorage.getItem(ERISIM_KEY) || ""; } catch { return ""; } }
export function erisimKaydet(k: string) { try { localStorage.setItem(ERISIM_KEY, k); } catch { /* yoksay */ } }
export function erisimSil() { try { localStorage.removeItem(ERISIM_KEY); } catch { /* yoksay */ } }
export function erisimBasliklari(): Record<string, string> { const k = erisimOku(); return k ? { "X-Panel-Token": k } : {}; }
function girisYonlendir() {
  if (typeof window === "undefined") return;
  if (window.location.pathname !== "/giris") window.location.href = "/giris";
}
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(input, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), ...erisimBasliklari() } });
  if (res.status === 401) { girisYonlendir(); }
  return res;
}
// Anahtarı sunucuda doğrula: /api/markalar erişim bilgisini döndürür (geçersizse 401).
export async function erisimDogrula(k: string): Promise<{ ok: boolean; mesaj: string; markalar?: string[] | "*" }> {
  try {
    const res = await fetch(`${API_BASE}/api/markalar?all=1`, { headers: { accept: "application/json", "X-Panel-Token": k } });
    if (res.status === 401) return { ok: false, mesaj: "Anahtar geçersiz ya da süresi dolmuş." };
    if (!res.ok) return { ok: false, mesaj: `Sunucu yanıtı ${res.status}` };
    const j = (await res.json()) as { markalar?: unknown[]; erisim?: { markalar?: string[] | "*" } | null };
    if (j.erisim === null && (j.markalar?.length ?? 0) > 0) return { ok: true, mesaj: "Erişim kontrolü sunucuda kapalı.", markalar: "*" }; // yapılandırılmamış sunucu
    if (!j.markalar?.length) return { ok: false, mesaj: "Bu anahtara bağlı marka bulunamadı." };
    return { ok: true, mesaj: "", ...(j.erisim?.markalar ? { markalar: j.erisim.markalar } : {}) };
  } catch (e) { return { ok: false, mesaj: String((e as Error)?.message || e) }; }
}

async function getJson<T>(path: string): Promise<T> {
  const res = await apiFetch(`${API_BASE}${path}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return (await res.json()) as T;
}

export async function fetchBrands(): Promise<Brand[]> {
  const j = await getJson<{ markalar: Brand[] }>("/api/markalar?all=1");
  return (j.markalar ?? []).filter((b) => b.anahtar && b.ad);
}
export async function fetchAdaylar(anahtar: string): Promise<Aday[]> {
  if (!anahtar) return [];
  const j = await getJson<{ adaylar: Aday[] }>(`/api/marka-adaylari?marka=${encodeURIComponent(anahtar)}`);
  return j.adaylar ?? [];
}
// Seçilen adresin DERİN ANALİZİ — operatör /mercek ile aynı zengin veri (POST /api/osint).
export type OsintKategori = { ad: string; ikon?: string; skor?: number; seviye: string };
export type OsintAlan = { ad: string; deger: string };
export type OsintDedektif = { tur?: string; hedef?: string; operasyon?: string; paraYontemi?: string; guven?: string; gerekce?: string[]; ai?: boolean };
export type OsintDetay = {
  risk?: number;
  riskSeviye?: string;
  alanlar?: OsintAlan[];
  bulgular?: string[];
  kategoriler?: OsintKategori[];
  dedektif?: OsintDedektif;
  asama?: number;
  asamalar?: string[];
  ekranGoruntusu?: string;
  // CANLI DURUM — domainDurumu(): şu an aktif tuzak mı, park/otopark mı, yayında değil mi, canlı mı.
  durum?: { durum: "aktif-tuzak" | "park" | "yayinda-degil" | "canli"; etiket: string; ikon?: string };
  // Altyapı DNA + kardeş domainler (kampanya bağlantıları) — aynı altyapı/analytics/Telegram pivotu.
  dna?: { imza: string; parcalar: { k: string; v: string }[]; eslesenler: string[] };
  takip?: { id: string; eslesenler: string[] };
  // İlişki ayrımı: güçlü = aynı operatör kanıtı (ör. aynı takip kimliği); altyapı = yalnız ortak barındırma/park.
  iliski?: { guclu: { domain: string; neden: string }[]; altyapi: string[] };
  hata?: string;
};
export type KayitSahibi = { kayitFirmasi: string | null; sahip: string | null; sahipOrg: string | null; gizlilik: boolean | null; kayit: string | null; bitis: string | null; guncelleme: string | null; durumlar: string[]; nsler: string[]; gecmisSahip: null };
export type SertifikaKaydi = { baslangic: string; bitis: string; veren: string; san: string[] };
export type AlanKimlik = { domain: string; zaman: string; rdap: KayitSahibi | null; ct: { hostlar: string[]; sertifikalar: SertifikaKaydi[]; wildcard: boolean } | null };
// Kayıt sahibi (WHOIS/RDAP) + gizlilik servisi + sertifika alt alanları (SAN). Geçmiş WHOIS kaynağı yok → null.
export async function fetchAlanKimlik(domain: string): Promise<AlanKimlik> {
  const res = await apiFetch(`${API_BASE}/api/alan-kimlik?domain=${encodeURIComponent(domain)}`);
  if (!res.ok) throw new Error(`alan-kimlik → ${res.status}`);
  return (await res.json()) as AlanKimlik;
}

export async function fetchOsint(domain: string): Promise<OsintDetay> {
  const res = await apiFetch(`${API_BASE}/api/osint`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ giris: domain }) });
  if (!res.ok) throw new Error(`osint → ${res.status}`);
  return (await res.json()) as OsintDetay;
}

// urlscan.io KAYNAK ingestion — dünyada taranan adresleri süzüp (gercekTaklit) gerçek taklitleri
// normal aday hattına yazar; kayan widget değil. Tetiklenince "Sahte adresler"e yeni uyarı düşebilir.
export type UrlscanIngest = { kaydedilen: number; incelenen: number; aday: number };
export async function ingestUrlscan(marka: string): Promise<UrlscanIngest> {
  if (!marka) return { kaydedilen: 0, incelenen: 0, aday: 0 };
  try {
    return await getJson<UrlscanIngest>(`/api/urlscan-canli?marka=${encodeURIComponent(marka)}`);
  } catch {
    return { kaydedilen: 0, incelenen: 0, aday: 0 };
  }
}

// ÇOK-PROFİLLİ CLOAKING — adresi mobil + masaüstü (+bot) gerçek tarayıcıda açıp farkı getirir.
// "Mobilde sahte, masaüstünde temiz"i iki ekran görüntüsüyle gösterir (yavaş: 2 render ~20-40s).
export type CloakingProfil = { title: string; finalUrl: string; shotB64: string; status: number | null; len: number };
export type Cloaking = { cloaking: boolean; mobilFarkli: boolean; sebepler: string[]; masa: CloakingProfil; mobil: CloakingProfil; firefox?: CloakingProfil; bot: { title: string }; yok?: boolean };
export async function fetchCloaking(domain: string): Promise<Cloaking | null> {
  if (!domain) return null;
  try {
    const j = await getJson<Cloaking>(`/api/cloaking?domain=${encodeURIComponent(domain)}`);
    return j.yok ? null : j;
  } catch {
    return null;
  }
}

// COĞRAFİ KARŞILAŞTIRMA — aynı adres Türkiye çıkışından (residential proxy) ve yurt dışı sunucudan açılır;
// "Türkiye'de tuzak, yurt dışında temiz" iki ekranla kanıtlanır. trVar=false → TR çıkışı yapılandırılmamış.
export type GeoProfil = { title: string; finalUrl: string; shotB64: string; status: number | null; len: number; hata?: string };
export type GeoSonuc = { trVar: boolean; geoCloaking: boolean; sebepler: string[]; bulut: GeoProfil | null; tr: GeoProfil | null; yok?: boolean };
export async function fetchGeo(domain: string): Promise<GeoSonuc | null> {
  if (!domain) return null;
  try {
    const j = await getJson<GeoSonuc>(`/api/geo?domain=${encodeURIComponent(domain)}`);
    return j.yok ? null : j;
  } catch {
    return null;
  }
}

// TARAYICI MATRİSİ — aynı adres, yalıtılmış sunucuda GERÇEK tarayıcı motorlarıyla sırayla açılır:
// Chrome ve Edge (Chromium), Firefox (Gecko), Android Chrome (Chromium, Pixel 7 ölçüsü), iPhone Safari (WebKit, iPhone 14 ölçüsü).
// cikis: karenin alındığı yer ("bulut" = yurt dışındaki sunucu, "tr" = Türkiye çıkışı). trVar=false → Türkiye çıkışı tanımlı değil.
export type MatrisProfil = { etiket: string; motor: string; status?: number | null; finalUrl?: string; title?: string; len?: number; shotB64?: string; zaman?: string; hata?: string; not?: string; kareErken?: boolean };
export type MatrisSonuc = { url: string; zaman: string; cikis: 'tr' | 'bulut'; trVar?: boolean; sunucuBolge?: string; profiller: Record<string, MatrisProfil>; yok?: boolean; sebep?: string };
export async function fetchMatris(domain: string, tr = false): Promise<MatrisSonuc | null> {
  if (!domain) return null;
  try {
    const j = await getJson<MatrisSonuc>(`/api/matris?domain=${encodeURIComponent(domain)}${tr ? '&tr=1' : ''}`);
    return j.yok || !j.profiller ? null : j;
  } catch {
    return null;
  }
}

// İZOLE TARAYICI — şüpheli adresi kullanıcının bilgisayarında değil, sunucudaki tarayıcıda açmak için tek kullanımlık
// bağlantı anahtarı ister. Sunucu yalnız kayıtlı şüpheli adresler için anahtar verir (403 = kayıtlı değil).
export type IzoleBaglanti = { ws?: string; hata?: string; yok?: boolean; sebep?: string };
export async function fetchIzoleBaglanti(adres: string, cihaz: 'masaustu' | 'telefon'): Promise<IzoleBaglanti> {
  try {
    const res = await apiFetch(`${API_BASE}/api/canli-tarayici?adres=${encodeURIComponent(adres)}&cihaz=${cihaz}`, { headers: { accept: 'application/json' } });
    const j = (await res.json().catch(() => ({}))) as IzoleBaglanti;
    return res.ok ? j : { hata: j.hata || `Sunucu yanıtı ${res.status}` };
  } catch {
    return { hata: 'Sunucuya ulaşılamadı.' };
  }
}

// ENGEL DURUMU — adres şu an hangi koruma katmanlarında (tarayıcı listesi · ulusal liste · koruyucu DNS) engelli.
// Yalnız ölçüm; backend hiçbir yere bildirim göndermez. "olculemedi" = o katman o an sorgulanamadı (tahmin yok).
export type EngelKatman = { id: string; ad: string; kapsam: string; tur: 'tarayici' | 'ulusal' | 'dns'; durum: 'engelli' | 'acik' | 'olculemedi'; ayrinti?: string };
// ERKENLİK — site izleniyorsa: biz bulduğumuzda o katman biliyor muydu, bilmiyorsa ne zaman öğrendi (yalnız gözlem).
// enAzMs: katmanı AÇIK gördüğümüz son ana kadar geçen süre (kanıtlı alt sınır); enCokMs: engelli gördüğümüz ilk an.
export type KatmanErkenlik = { tur: 'zaten-engelli' } | { tur: 'sonra-engelledi'; enAzMs: number; enCokMs: number } | { tur: 'hala-acik'; ms: number };
export type EngelErkenlik = { tespit: number; ilkOlcum: number; sonOlcum: number; olcumSayisi: number; katman: Record<string, KatmanErkenlik | null> };
export type EngelDurumu = { domain: string; zaman: number; cozuluyor: boolean | null; katmanlar: EngelKatman[]; engelli: number; olculen: number; not: string; erkenlik?: EngelErkenlik | null };
export async function fetchEngel(domain: string): Promise<EngelDurumu | null> {
  if (!domain) return null;
  try {
    const j = await getJson<EngelDurumu>(`/api/engel-durumu?domain=${encodeURIComponent(domain)}`);
    return Array.isArray(j?.katmanlar) ? j : null;
  } catch {
    return null;
  }
}

// Proaktif typosquat taraması — markanın olası sahte varyantlarını üretip DNS'te kayıtlı olanları
// aday hattına yazar (sertifika/tarama beklemeden). Marka seçilince arka planda tetiklenir.
export type TyposquatTara = { uretilen: number; cozulen: number; kaydedilen: number };
export async function ingestTyposquat(marka: string): Promise<TyposquatTara> {
  if (!marka) return { uretilen: 0, cozulen: 0, kaydedilen: 0 };
  try {
    return await getJson<TyposquatTara>(`/api/typosquat-tara?marka=${encodeURIComponent(marka)}`);
  } catch {
    return { uretilen: 0, cozulen: 0, kaydedilen: 0 };
  }
}

// CANLI TESPİT — sertifika motoru akışı (CertStream firehose). ct-akis anlık taranan sertifikaları
// ve toplam sayacı döndürür; marka eşleşmesi (akis[].marka) = o an yakalanan taklit.
export type CtAkisSatir = { i: number; kisa: string; domain: string; ca: string; marka: string | null };
export type CtAkis = { ok: boolean; toplam?: number; akis: CtAkisSatir[] };
export async function fetchCtAkis(): Promise<CtAkis> {
  try {
    return await getJson<CtAkis>(`/api/ct-akis`);
  } catch {
    return { ok: false, akis: [] };
  }
}

// RESMÎ ADRES SAĞLIĞI — müşterinin gerçek adresleri: DNS, sertifika (kalan gün, veren), bizim noktadan HTTP,
// kara liste kontrolü. Dürüst: bulut IP'mizden 403/404 "çökmüş" değildir → en fazla "doğrulanamadı".
export type VarlikSaglik = {
  domain: string;
  durum: "saglikli" | "dikkat" | "dogrulanamadi" | "sorunlu";
  ip: string | null;
  certGun: number | null;
  certVeren: string | null;
  http: number | null;
  karaListe: boolean;
  not: string;
};
export type ResmiSaglik = {
  marka: string;
  varliklar: VarlikSaglik[];
  kesfedilen: (VarlikSaglik & { aciklama: string })[];
  ozet: { toplam: number; saglikli: number; dikkat: number; sorunlu: number };
  guncelleme?: number;
};
export async function fetchResmiSaglik(marka: string): Promise<ResmiSaglik | null> {
  if (!marka) return null;
  try {
    return await getJson<ResmiSaglik>(`/api/resmi-saglik?marka=${encodeURIComponent(marka)}`);
  } catch {
    return null;
  }
}

// İzleme geçmişi — bir sahte adresin tarih-bazlı denetim izi + ekran görüntüsü arşivi.
export type IzlemeOlay = { t: number; baslik: string; tur: string; not?: string };
export type IzlemeKare = { t: number; ekran: string; durum: string | null; risk: number | null };
export type Izleme = {
  domain: string;
  guncel: { durum: string | null; risk: number | null; yasam: string | null } | null;
  guncelEkran: string | null;
  olaylar: IzlemeOlay[];
  kareler: IzlemeKare[];
  not?: string;
};
export async function fetchIzleme(domain: string): Promise<Izleme> {
  return getJson<Izleme>(`/api/izleme-gecmisi?domain=${encodeURIComponent(domain)}`);
}
