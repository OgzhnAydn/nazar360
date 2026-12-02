// Rapor indirme akışı — tek bir global durum: hangi adres, hangi aşama, yüzde, hata, bitti.
// Sunucu /api/editoryal-rapor?akis=1 ile satır-satır JSON yollar; son satırda PDF (base64) gelir.
import { useSyncExternalStore } from 'react';
import { API_BASE, erisimBasliklari } from '@/lib/api';

export type RaporDurum = {
  acik: boolean; domain: string; marka: string; adim: string; yuzde: number;
  gecmis: string[]; hata: string | null; bitti: boolean; dosya: string | null; baslangic: number; eksik: string[];
};
const BOS: RaporDurum = { acik: false, domain: '', marka: '', adim: '', yuzde: 0, gecmis: [], hata: null, bitti: false, dosya: null, baslangic: 0, eksik: [] };
let durum: RaporDurum = BOS;
const dinleyiciler = new Set<() => void>();
function yaz(p: Partial<RaporDurum>) { durum = { ...durum, ...p }; dinleyiciler.forEach(d => d()); }
export function useRaporDurum(): RaporDurum {
  return useSyncExternalStore(cb => { dinleyiciler.add(cb); return () => dinleyiciler.delete(cb); }, () => durum, () => BOS);
}
export function raporKapat() { if (durum.bitti || durum.hata) yaz(BOS); else yaz({ acik: false }); }
export function raporGoster() { yaz({ acik: true }); }

let aktifKontrol: AbortController | null = null;
export async function raporBaslat(domain: string, marka: string) {
  if (!domain) return;
  if (aktifKontrol && !durum.bitti && !durum.hata) { yaz({ acik: true }); return; } // zaten üretiliyor → kutuyu aç
  aktifKontrol = new AbortController();
  yaz({ ...BOS, acik: true, domain, marka, adim: 'Sunucuya bağlanılıyor', yuzde: 1, baslangic: Date.now() });
  try {
    const res = await fetch(`${API_BASE}/api/editoryal-rapor?domain=${encodeURIComponent(domain)}&marka=${encodeURIComponent(marka)}&akis=1`, { signal: aktifKontrol.signal, headers: erisimBasliklari() });
    if (res.status === 401) { window.location.href = '/giris'; return; }
    if (!res.ok || !res.body) throw new Error(`Sunucu yanıtı ${res.status}`);
    const okuyucu = res.body.getReader(); const dec = new TextDecoder(); let tampon = '';
    for (;;) {
      const { value, done } = await okuyucu.read();
      if (done) break;
      tampon += dec.decode(value, { stream: true });
      let i: number;
      while ((i = tampon.indexOf('\n')) >= 0) {
        const satir = tampon.slice(0, i).trim(); tampon = tampon.slice(i + 1);
        if (!satir) continue;
        let o: { adim?: string; yuzde?: number; pdf?: string; dosya?: string; hata?: string; eksik?: string[] };
        try { o = JSON.parse(satir); } catch { continue; }
        if (o.hata) { yaz({ hata: o.hata, adim: 'Rapor üretilemedi' }); return; }
        if (o.adim) yaz({ adim: o.adim, yuzde: o.yuzde ?? durum.yuzde, gecmis: durum.adim && durum.adim !== o.adim ? [...durum.gecmis, durum.adim] : durum.gecmis });
        if (o.pdf) {
          const bayt = Uint8Array.from(atob(o.pdf), c => c.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bayt], { type: 'application/pdf' }));
          const a = document.createElement('a'); a.href = url; a.download = o.dosya || `MirLeon-Rapor-${domain}.pdf`; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
          yaz({ bitti: true, yuzde: 100, adim: 'Hazır', dosya: o.dosya || null, eksik: o.eksik || [] });
        }
      }
    }
    if (!durum.bitti && !durum.hata) yaz({ hata: 'Bağlantı PDF gelmeden kapandı. Yeniden deneyin.' });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return;
    yaz({ hata: String((e as Error)?.message || e) });
  } finally { aktifKontrol = null; }
}
export function raporIptal() { aktifKontrol?.abort(); aktifKontrol = null; yaz(BOS); }
