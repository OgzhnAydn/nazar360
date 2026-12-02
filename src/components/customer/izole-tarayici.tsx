// İZOLE TARAYICI — şüpheli adres kullanıcının bilgisayarında değil, MirLeon render sunucusundaki Chromium'da
// açılır; burada yalnız canlı görüntüsü gösterilir, fare/klavye o tarayıcıya iletilir. Bağımlılıksızdır
// (yalnız React). Asıl dosya: siber-bildir-web/components/IzoleTarayici.tsx — değişiklik iki yerde birlikte yapılır.
// Dürüstlük: görüntünün hangi motordan, hangi cihaz kimliğiyle ve hangi ülkedeki sunucudan geldiği her zaman yazar.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type IzoleCihaz = "masaustu" | "telefon";
export type IzoleBaglanti = { ws?: string; hata?: string; yok?: boolean; sebep?: string };
type Props = {
  adres: string;
  baglantiAl: (adres: string, cihaz: IzoleCihaz) => Promise<IzoleBaglanti>;
  onKapat: () => void;
};
type Bilgi = { motor: string; cihaz: string; bolge: string; vw: number; vh: number; dokunmatik: boolean };
type Not = { m: string; tur: string; z: number };
type Mesaj = Partial<Bilgi> & { t?: string; url?: string; kod?: number; sn?: number; sureSn?: number; m?: string; tur?: string; neden?: string };

const BOLGE: Record<string, string> = { fra: "Almanya", ams: "Hollanda", cdg: "Fransa", lhr: "İngiltere", waw: "Polonya", otp: "Romanya", ist: "Türkiye" };
const NEDEN: Record<string, string> = {
  sure: "Oturum süresi doldu (5 dakika).",
  bos: "İki dakika işlem yapılmadığı için oturum kapatıldı.",
  mesgul: "Şu an iki izole tarayıcı da kullanımda. Bir dakika sonra yeniden deneyin.",
  cokme: "Site tarayıcı sekmesini çökertti; oturum kapatıldı.",
  hata: "İzole tarayıcı başlatılamadı.",
};
const SESSIZ_TUS = new Set(["Control", "Alt", "Meta", "AltGraph", "OS", "Dead", "Process", "Unidentified", "CapsLock", "NumLock", "ScrollLock", "ContextMenu"]);

const CSS = `
.izt{position:fixed;inset:0;z-index:2100;display:flex;flex-direction:column;background:#0A1624;color:#E7EEF6;font:inherit;font-size:14px;line-height:1.4}
.izt *{box-sizing:border-box}
.izt-cubuk{display:flex;align-items:center;gap:8px;min-height:52px;padding:8px 12px;background:#10243A;border-bottom:1px solid #1E3A57;flex-wrap:wrap}
.izt-dugme{display:inline-grid;place-items:center;height:36px;min-width:36px;padding:0 10px;gap:6px;grid-auto-flow:column;border:1px solid transparent;border-radius:6px;background:transparent;color:#E7EEF6;font:inherit;font-size:13px;cursor:pointer}
.izt-dugme:hover:not(:disabled){background:#17324F}
.izt-dugme:focus-visible{outline:2px solid #4DA3E0;outline-offset:1px}
.izt-dugme:disabled{opacity:.4;cursor:default}
.izt-dugme svg{width:17px;height:17px;display:block}
.izt-dugme.cerceve{border-color:#2A4B6D}
.izt-adres{flex:1 1 280px;min-width:0;display:flex;align-items:center;gap:8px;height:36px;padding:0 10px;border:1px solid #1E3A57;border-radius:6px;background:#0A1624}
.izt-adres code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:13px ui-monospace,'IBM Plex Mono',SFMono-Regular,Consolas,monospace;color:#8CA3BC}
.izt-adres code b{color:#E7EEF6;font-weight:600}
.izt-rozet{flex:none;padding:2px 7px;border-radius:4px;font-size:11px;font-weight:600;letter-spacing:.02em;background:#3A1418;color:#FF9AA2;border:1px solid #6B2228}
.izt-rozet.kod{background:#17324F;color:#B9CCE0;border-color:#2A4B6D}
.izt-ikili{display:inline-flex;border:1px solid #2A4B6D;border-radius:6px;overflow:hidden}
.izt-ikili button{height:34px;padding:0 12px;border:0;background:transparent;color:#B9CCE0;font:inherit;font-size:13px;cursor:pointer}
.izt-ikili button[aria-pressed="true"]{background:#1B4F7E;color:#fff}
.izt-ikili button:focus-visible{outline:2px solid #4DA3E0;outline-offset:-2px}
.izt-sure{font-variant-numeric:tabular-nums;font-size:13px;color:#8CA3BC;min-width:42px;text-align:right}
.izt-sure.az{color:#FFB86B}
.izt-bilgi{padding:7px 14px;font-size:12.5px;color:#B9CCE0;background:#0D1D30;border-bottom:1px solid #16304A}
.izt-bilgi b{color:#E7EEF6;font-weight:600}
.izt-sahne{flex:1;min-height:0;display:grid;place-items:center;padding:14px;overflow:hidden;position:relative}
.izt-ekran{position:relative;background:#fff;box-shadow:0 0 0 1px #1E3A57,0 18px 50px rgba(0,0,0,.45);outline:none;touch-action:none;cursor:default}
.izt-ekran.tel{border-radius:26px;box-shadow:0 0 0 9px #050B13,0 0 0 10px #2A4B6D,0 18px 50px rgba(0,0,0,.5);overflow:hidden}
.izt-ekran:focus-visible{box-shadow:0 0 0 2px #4DA3E0,0 18px 50px rgba(0,0,0,.45)}
.izt-ekran.tel:focus-visible{box-shadow:0 0 0 9px #050B13,0 0 0 11px #4DA3E0,0 18px 50px rgba(0,0,0,.5)}
.izt-ekran img{display:block;width:100%;height:100%;user-select:none;-webkit-user-drag:none;pointer-events:none}
.izt-ortu{position:absolute;inset:0;display:grid;place-items:center;padding:20px;background:rgba(10,22,36,.88);text-align:center}
.izt-ortu p{margin:0 0 14px;max-width:420px;font-size:15px}
.izt-ortu small{display:block;margin-top:10px;color:#8CA3BC;font-size:12.5px}
.izt-notlar{max-height:96px;overflow:auto;margin:0;padding:8px 14px;list-style:none;border-top:1px solid #1E3A57;background:#0D1D30;font-size:12.5px;color:#B9CCE0}
.izt-notlar li{padding:2px 0}
.izt-notlar li.indirme,.izt-notlar li.hata{color:#FFB86B}
.izt-notlar time{color:#6F88A3;margin-right:8px;font-variant-numeric:tabular-nums}
@media (max-width:640px){.izt-cubuk{padding:6px 8px;gap:6px}.izt-dugme{height:40px;min-width:40px;padding:0 8px}.izt-ikili{margin-left:auto}.izt-ikili button{height:38px;padding:0 10px}.izt-adres{order:5;flex:1 1 120px;height:40px}.izt-sure{order:6;min-width:38px}.izt-dugme.cerceve{order:7}.izt-yazi{display:none}.izt-bilgi{padding:6px 10px;font-size:11.5px;line-height:1.35}.izt-sahne{padding:8px}.izt-notlar{max-height:72px}}
@media (prefers-reduced-motion:no-preference){.izt-bekle{animation:izt-nabiz 1.4s ease-in-out infinite}}
@keyframes izt-nabiz{50%{opacity:.45}}
`;

const Ikon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function IzoleTarayici(p: Props) {
  // Telefonda açan kişi siteyi de telefon görünümünde görsün (dar ekranda masaüstü karesi okunmaz).
  const [cihaz, setCihaz] = useState<IzoleCihaz>(() => (typeof window !== "undefined" && window.matchMedia("(max-width: 700px)").matches ? "telefon" : "masaustu"));
  const [deneme, setDeneme] = useState(0);
  useEffect(() => { const eski = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = eski; }; }, []);
  if (typeof document === "undefined") return null;
  return createPortal(<Oturum key={`${cihaz}-${deneme}`} {...p} cihaz={cihaz} setCihaz={setCihaz} yenidenAc={() => setDeneme((n) => n + 1)} />, document.body);
}

function Oturum({ adres, baglantiAl, onKapat, cihaz, setCihaz, yenidenAc }: Props & { cihaz: IzoleCihaz; setCihaz: (c: IzoleCihaz) => void; yenidenAc: () => void }) {
  const [durum, setDurum] = useState<"baglaniyor" | "acik" | "bitti">("baglaniyor");
  const [neden, setNeden] = useState("");
  const [bilgi, setBilgi] = useState<Bilgi | null>(null);
  const [guncel, setGuncel] = useState("");
  const [kod, setKod] = useState<number | null>(null);
  const [kalan, setKalan] = useState<number | null>(null);
  const [notlar, setNotlar] = useState<Not[]>([]);
  const [kareVar, setKareVar] = useState(false);
  const [olcek, setOlcek] = useState(1);

  const wsRef = useRef<WebSocket | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const ekranRef = useRef<HTMLDivElement | null>(null);
  const sahneRef = useRef<HTMLDivElement | null>(null);
  const sonBlob = useRef<Blob | null>(null);
  const sonUrl = useRef("");
  const bilgiRef = useRef<Bilgi | null>(null);

  const yolla = useCallback((m: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(m)); } catch { /* bağlantı kapanmış */ } }
  }, []);

  // OTURUM: anahtar al → bağlan → kareleri göster. Cihaz ya da "yeniden aç" değişince bileşen baştan kurulur.
  useEffect(() => {
    let iptal = false; let ws: WebSocket | null = null;
    const bitir = (n: string) => { if (iptal) return; setNeden((e) => e || n); setDurum("bitti"); };
    baglantiAl(adres, cihaz).then((b) => {
      if (iptal) return;
      if (!b?.ws) return bitir(b?.hata || b?.sebep || "İzole tarayıcıya bağlanılamadı.");
      ws = new WebSocket(b.ws); ws.binaryType = "blob"; wsRef.current = ws;
      ws.onmessage = (e) => {
        if (iptal) return;
        if (typeof e.data !== "string") {
          const blob = e.data as Blob; sonBlob.current = blob;
          const u = URL.createObjectURL(blob), eski = sonUrl.current; sonUrl.current = u;
          if (imgRef.current) imgRef.current.src = u;
          if (eski) setTimeout(() => URL.revokeObjectURL(eski), 500);
          setKareVar(true); return;
        }
        let m: Mesaj; try { m = JSON.parse(e.data) as Mesaj; } catch { return; }
        if (m.t === "hazir") {
          const bl: Bilgi = { motor: String(m.motor || "Chromium"), cihaz: String(m.cihaz || ""), bolge: String(m.bolge || ""), vw: Number(m.vw) || 1280, vh: Number(m.vh) || 800, dokunmatik: !!m.dokunmatik };
          bilgiRef.current = bl; setBilgi(bl); setKalan(Number(m.sureSn) || null); setDurum("acik");
        }
        else if (m.t === "adres") { const a = String(m.url || ""); if (a && a !== "about:blank") { setGuncel(a); setKod(null); } }
        else if (m.t === "durum") setKod(Number(m.kod) || null);
        else if (m.t === "kalan") setKalan(Number(m.sn));
        else if (m.t === "not") { const yeni: Not = { m: String(m.m || ""), tur: String(m.tur || ""), z: Date.now() }; setNotlar((n) => [...n.slice(-19), yeni]); }
        else if (m.t === "bitti") bitir(NEDEN[String(m.neden)] || "Oturum kapandı.");
      };
      ws.onerror = () => bitir("İzole tarayıcıya bağlanılamadı.");
      ws.onclose = () => bitir("Bağlantı kesildi.");
    }).catch(() => bitir("İzole tarayıcıya bağlanılamadı."));
    return () => {
      iptal = true;
      try { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: "kapat" })); } catch { /* */ }
      try { ws?.close(); } catch { /* */ }
      wsRef.current = null;
    };
  }, [adres, cihaz, baglantiAl]);
  useEffect(() => () => { if (sonUrl.current) URL.revokeObjectURL(sonUrl.current); }, []);

  // Görüntü sahneye sığacak kadar küçültülür, asla büyütülmez (bulanık kare gerçeği yansıtmaz).
  const vw = bilgi?.vw ?? (cihaz === "telefon" ? 390 : 1280), vh = bilgi?.vh ?? (cihaz === "telefon" ? 780 : 800);
  useLayoutEffect(() => {
    const s = sahneRef.current; if (!s) return;
    const hesapla = () => { const pay = cihaz === "telefon" ? 48 : 28; setOlcek(Math.max(0.2, Math.min(1, (s.clientWidth - pay) / vw, (s.clientHeight - pay) / vh))); };
    hesapla();
    const ro = new ResizeObserver(hesapla); ro.observe(s);
    return () => ro.disconnect();
  }, [vw, vh, cihaz]);

  useEffect(() => { if (durum === "acik") ekranRef.current?.focus({ preventScroll: true }); }, [durum]);

  // Tekerlek: sayfayı değil uzak tarayıcıyı kaydırır (pasif olmayan dinleyici şart).
  useEffect(() => {
    const el = ekranRef.current; if (!el) return;
    let dx = 0, dy = 0, x = 0, y = 0, zaman: ReturnType<typeof setTimeout> | null = null;
    const tekerlek = (e: WheelEvent) => {
      e.preventDefault();
      const b = bilgiRef.current; if (!b) return;
      const r = el.getBoundingClientRect(); const k = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 600 : 1;
      dx += e.deltaX * k; dy += e.deltaY * k; x = ((e.clientX - r.left) / r.width) * b.vw; y = ((e.clientY - r.top) / r.height) * b.vh;
      if (!zaman) zaman = setTimeout(() => { yolla({ t: "w", x, y, dx, dy }); dx = 0; dy = 0; zaman = null; }, 45);
    };
    el.addEventListener("wheel", tekerlek, { passive: false });
    return () => { el.removeEventListener("wheel", tekerlek); if (zaman) clearTimeout(zaman); };
  }, [yolla]);

  const nokta = (e: { clientX: number; clientY: number }) => {
    const el = ekranRef.current, b = bilgiRef.current; if (!el || !b) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(((e.clientX - r.left) / r.width) * b.vw), y: Math.round(((e.clientY - r.top) / r.height) * b.vh) };
  };
  const basili = useRef<{ x: number; y: number; cx: number; cy: number; kaydi: boolean; dokunma: boolean } | null>(null);
  const sonHareket = useRef(0);
  const asagi = (e: React.PointerEvent) => {
    if (durum !== "acik") return;
    const p = nokta(e); if (!p) return;
    ekranRef.current?.focus({ preventScroll: true });
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* */ }
    const dokunma = e.pointerType === "touch";
    basili.current = { ...p, cx: e.clientX, cy: e.clientY, kaydi: false, dokunma };
    if (!dokunma && !bilgiRef.current?.dokunmatik) yolla({ t: "d", ...p, b: e.button });
    e.preventDefault();
  };
  const hareket = (e: React.PointerEvent) => {
    if (durum !== "acik") return;
    const p = nokta(e); if (!p) return;
    const b = basili.current;
    if (b && b.dokunma) { // parmakla sürükleme = kaydırma
      const fy = b.cy - e.clientY, fx = b.cx - e.clientX;
      if (Math.abs(fy) + Math.abs(fx) > 8) { b.kaydi = true; yolla({ t: "w", ...p, dx: fx / olcek, dy: fy / olcek }); b.cx = e.clientX; b.cy = e.clientY; }
      return;
    }
    const simdi = Date.now(); if (simdi - sonHareket.current < 45) return; sonHareket.current = simdi;
    if (b && (Math.abs(b.cx - e.clientX) + Math.abs(b.cy - e.clientY) > 6)) b.kaydi = true;
    yolla({ t: "m", ...p });
  };
  const yukari = (e: React.PointerEvent) => {
    const b = basili.current; basili.current = null;
    if (durum !== "acik" || !b) return;
    const p = nokta(e) || { x: b.x, y: b.y };
    const telefon = !!bilgiRef.current?.dokunmatik;
    if (b.dokunma) { if (!b.kaydi) { if (telefon) yolla({ t: "dok", ...p }); else { yolla({ t: "d", ...p, b: 0 }); yolla({ t: "u", ...p, b: 0 }); } } return; }
    if (telefon) { if (!b.kaydi) yolla({ t: "dok", ...p }); return; }
    yolla({ t: "u", ...p, b: e.button });
  };
  const tus = (e: React.KeyboardEvent, a: "d" | "u") => {
    if (durum !== "acik") return;
    const k = e.key;
    if (SESSIZ_TUS.has(k)) return;
    const altGr = e.ctrlKey && e.altKey; // Türkçe klavyede @ # { } gibi karakterler
    if ((e.ctrlKey || e.metaKey) && !altGr) return; // tarayıcı kısayolları (yapıştır dahil) bu sayfada kalır
    e.preventDefault();
    yolla({ t: "k", a, key: k });
  };
  const yapistir = (e: React.ClipboardEvent) => {
    if (durum !== "acik") return;
    e.preventDefault();
    const metin = e.clipboardData.getData("text"); if (metin) yolla({ t: "yapistir", metin: metin.slice(0, 2000) });
  };

  const kareKaydet = () => {
    const b = sonBlob.current; if (!b) return;
    let host = adres; try { host = new URL(guncel || "https://" + adres).hostname; } catch { /* */ }
    const z = new Date(); const iki = (n: number) => String(n).padStart(2, "0");
    const a = document.createElement("a"); const u = URL.createObjectURL(b);
    a.href = u; a.download = `${host}_${z.getFullYear()}${iki(z.getMonth() + 1)}${iki(z.getDate())}-${iki(z.getHours())}${iki(z.getMinutes())}.jpg`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
  };

  let hostG = "", kalanYol = "";
  try { const u = new URL(guncel || "https://" + adres.replace(/^https?:\/\//i, "")); hostG = u.protocol + "//" + u.host; kalanYol = (u.pathname === "/" ? "" : u.pathname) + u.search; } catch { hostG = adres; }
  const sure = kalan == null ? "" : `${Math.floor(kalan / 60)}:${String(kalan % 60).padStart(2, "0")}`;
  const ulke = bilgi?.bolge ? BOLGE[bilgi.bolge] : "";
  const saat = (z: number) => new Date(z).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <div className="izt" role="dialog" aria-modal="true" aria-label={`${adres} izole tarayıcıda`}>
      <style>{CSS}</style>
      <div className="izt-cubuk">
        <button type="button" className="izt-dugme" onClick={() => yolla({ t: "geri" })} disabled={durum !== "acik"} aria-label="Geri" title="Geri"><Ikon d="M15 18l-6-6 6-6" /></button>
        <button type="button" className="izt-dugme" onClick={() => yolla({ t: "ileri" })} disabled={durum !== "acik"} aria-label="İleri" title="İleri"><Ikon d="M9 18l6-6-6-6" /></button>
        <button type="button" className="izt-dugme" onClick={() => yolla({ t: "yenile" })} disabled={durum !== "acik"} aria-label="Yenile" title="Yenile"><Ikon d="M20 11A8 8 0 1 0 18 16.5M20 4v7h-7" /></button>
        <div className="izt-adres">
          <span className="izt-rozet">Şüpheli site</span>
          <code title={guncel || adres}><b>{hostG}</b>{kalanYol}</code>
          {kod != null && kod !== 200 && <span className="izt-rozet kod">HTTP {kod}</span>}
        </div>
        <div className="izt-ikili" role="group" aria-label="Cihaz">
          <button type="button" aria-pressed={cihaz === "masaustu"} onClick={() => setCihaz("masaustu")}>Masaüstü</button>
          <button type="button" aria-pressed={cihaz === "telefon"} onClick={() => setCihaz("telefon")}>Telefon</button>
        </div>
        {sure && durum === "acik" && <span className={`izt-sure ${kalan != null && kalan <= 30 ? "az" : ""}`} title="Oturumun kalan süresi">{sure}</span>}
        <button type="button" className="izt-dugme cerceve" onClick={kareKaydet} disabled={!kareVar} title="Ekrandaki kareyi bilgisayarınıza kaydeder"><Ikon d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" /><span className="izt-yazi">Kareyi kaydet</span></button>
        <button type="button" className="izt-dugme cerceve" onClick={onKapat}><Ikon d="M6 6l12 12M18 6L6 18" /><span className="izt-yazi">Kapat</span></button>
      </div>
      <div className="izt-bilgi">
        Bu site <b>sizin bilgisayarınızda değil</b>, MirLeon sunucusundaki tarayıcıda çalışıyor; burada yalnız canlı görüntüsü var.
        {bilgi && <> {bilgi.motor} · {bilgi.cihaz} kimliği{ulke ? <> · sunucu konumu: <b>{ulke}</b></> : null}.</>}
        {ulke && ulke !== "Türkiye" ? " Site Türkiye’den bakana farklı görünebilir." : ""} Oturum kapanınca çerezler ve tüm izler silinir. Gerçek bilgilerinizi yazmayın.
      </div>
      <div className="izt-sahne" ref={sahneRef}>
        <div ref={ekranRef} className={`izt-ekran ${cihaz === "telefon" ? "tel" : ""}`} tabIndex={0} role="application" aria-label="Uzak tarayıcı ekranı"
          style={{ width: Math.round(vw * olcek), height: Math.round(vh * olcek) }}
          onPointerDown={asagi} onPointerMove={hareket} onPointerUp={yukari} onPointerCancel={() => { basili.current = null; }}
          onKeyDown={(e) => tus(e, "d")} onKeyUp={(e) => tus(e, "u")} onPaste={yapistir} onContextMenu={(e) => e.preventDefault()}>
          <img ref={imgRef} alt="" draggable={false} style={{ visibility: kareVar ? "visible" : "hidden" }} />
          {durum === "baglaniyor" && <div className="izt-ortu"><div><p className="izt-bekle">İzole tarayıcı hazırlanıyor…</p><small>Sunucuda temiz bir tarayıcı açılıyor.</small></div></div>}
          {durum === "acik" && !kareVar && <div className="izt-ortu"><div><p className="izt-bekle">Site açılıyor…</p></div></div>}
          {durum === "bitti" && (
            <div className="izt-ortu"><div>
              <p>{neden || "Oturum kapandı."}</p>
              <button type="button" className="izt-dugme cerceve" onClick={yenidenAc}><Ikon d="M20 11A8 8 0 1 0 18 16.5M20 4v7h-7" />Yeniden aç</button>
              {kareVar && <small>Arkadaki görüntü oturumun son karesidir.</small>}
            </div></div>
          )}
        </div>
      </div>
      {notlar.length > 0 && (
        <ul className="izt-notlar" aria-live="polite">
          {notlar.map((n, i) => <li key={n.z + "-" + i} className={n.tur}><time>{saat(n.z)}</time>{n.m}</li>)}
        </ul>
      )}
    </div>
  );
}
