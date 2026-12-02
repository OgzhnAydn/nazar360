import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { erisimKaydet, erisimSil, erisimDogrula } from '@/lib/api';

// MÜŞTERİ GİRİŞİ — MirLeon'un verdiği erişim anahtarı (bağlantıdaki ?anahtar= ya da elle yapıştırma).
// Anahtar tarayıcıda saklanır; her istekte sunucuya gider; sunucu markayı anahtara göre kısıtlar.
export const Route = createFileRoute('/giris')({
  head: () => ({ meta: [{ title: 'Giriş | MIRLEON' }] }),
  component: Giris,
});

function Giris() {
  const [anahtar, setAnahtar] = useState('');
  const [durum, setDurum] = useState<'bos' | 'kontrol' | 'hata'>('bos');
  const [mesaj, setMesaj] = useState('');

  useEffect(() => {
    const u = new URLSearchParams(window.location.search).get('anahtar');
    if (u) { setAnahtar(u); void dene(u); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function dene(k: string) {
    setDurum('kontrol'); setMesaj('');
    const r = await erisimDogrula(k.trim());
    if (r.ok) { erisimKaydet(k.trim()); window.location.href = '/'; return; } // tam yükleme: tüm sorgular anahtarla yeniden başlasın
    erisimSil(); setDurum('hata'); setMesaj(r.mesaj);
  }

  return (
    <main className="giris-sayfa">
      <form className="giris-kutu" onSubmit={(e) => { e.preventDefault(); void dene(anahtar); }}>
        <div className="giris-marka">MIRLEON</div>
        <h1>Müşteri paneline giriş</h1>
        <p>Size iletilen erişim anahtarını yapıştırın. Anahtar yalnız sizin markanızı gösterir; bu cihazda saklanır.</p>
        <label>Erişim anahtarı
          <textarea value={anahtar} onChange={(e) => setAnahtar(e.target.value)} rows={3} spellCheck={false} placeholder="v1.…" required />
        </label>
        {durum === 'hata' && <div className="giris-hata">{mesaj}</div>}
        <Button className="cds-btn cds-primary" type="submit" disabled={durum === 'kontrol' || !anahtar.trim()}>{durum === 'kontrol' ? 'Kontrol ediliyor…' : 'Giriş yap'}</Button>
        <small>Anahtarınız yoksa MirLeon hesap yöneticinizle görüşün. Anahtar paylaşılmamalıdır; sızdığından şüphelenirseniz yenisini isteyin.</small>
      </form>
    </main>
  );
}
