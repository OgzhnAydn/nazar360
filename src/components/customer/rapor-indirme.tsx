import { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRaporDurum, raporKapat, raporIptal, raporBaslat } from '@/lib/rapor-indir';

// RAPOR HAZIRLANIYOR KUTUSU — aşamalar sunucudan canlı gelir; kullanıcı boş sekmeye bakmaz.
const ASAMALAR = [
  'Kayıt, DNS, sertifika ve liste kayıtları',
  'Gerçek tarayıcı kareleri (yurt dışı) ve yönlendirme zinciri',
  'Türkiye çıkışından ölçüm',
  'Görsel marka karşılaştırması',
  'Rapor derleniyor',
  'PDF basılıyor',
];
function asamaNo(yuzde: number) { return yuzde >= 90 ? 5 : yuzde >= 82 ? 4 : yuzde >= 74 ? 3 : yuzde >= 58 ? 2 : yuzde >= 22 ? 1 : 0; }

export function RaporIndirme() {
  const d = useRaporDurum();
  const [sn, setSn] = useState(0);
  useEffect(() => {
    if (!d.acik || d.bitti || d.hata) return;
    const t = setInterval(() => setSn(Math.round((Date.now() - d.baslangic) / 1000)), 1000);
    return () => clearInterval(t);
  }, [d.acik, d.bitti, d.hata, d.baslangic]);
  if (!d.acik) return null;
  const no = asamaNo(d.yuzde);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="rapor-baslik" onClick={d.bitti || d.hata ? raporKapat : undefined}>
      <div className="rapor-kutu" onClick={e => e.stopPropagation()}>
        <header>
          <span className="rapor-ikon">{d.bitti ? <CheckCircle2 /> : d.hata ? <X /> : <Loader2 className="donuyor" />}</span>
          <div>
            <h2 id="rapor-baslik">{d.bitti ? 'Rapor hazır' : d.hata ? 'Rapor üretilemedi' : 'Rapor hazırlanıyor'}</h2>
            <p><code>{d.domain}</code> için teknik inceleme raporu · 13 sayfa · PDF</p>
          </div>
          <button type="button" className="rapor-kapat" aria-label="Kapat" onClick={raporKapat}><X /></button>
        </header>
        {!d.hata && (
          <div className="rapor-cubuk" aria-hidden="true"><i style={{ width: `${Math.max(2, d.yuzde)}%` }} /></div>
        )}
        {d.hata ? (
          <p className="rapor-hata">{d.hata}</p>
        ) : (
          <ol className="rapor-asamalar">
            {ASAMALAR.map((a, i) => (
              <li key={a} className={d.bitti || i < no ? 'ok' : i === no ? 'now' : ''}>
                <span>{d.bitti || i < no ? <CheckCircle2 /> : i === no ? <Loader2 className="donuyor" /> : <i />}</span>
                <b>{a}</b>
                {i === no && !d.bitti && <em>{d.adim}</em>}
              </li>
            ))}
          </ol>
        )}
        <footer>
          {d.bitti ? (
            <>
              <p className="dp-muted">{d.dosya ? `${d.dosya} indirildi.` : 'PDF indirildi.'}{d.eksik.length ? ` Bu ölçümde alınamayan kanıtlar raporda “Veri yok / Ölçülmedi” olarak işaretlendi: ${d.eksik.join('; ')}.` : ' Planlanan tüm kanıtlar toplandı.'}</p>
              <div className="rapor-dugmeler">
                <Button className="cds-btn cds-tertiary" onClick={() => raporBaslat(d.domain, d.marka)}>Yeniden üret <Download /></Button>
                <Button className="cds-btn cds-primary" onClick={raporKapat}>Kapat</Button>
              </div>
            </>
          ) : d.hata ? (
            <div className="rapor-dugmeler">
              <Button className="cds-btn cds-tertiary" onClick={() => raporBaslat(d.domain, d.marka)}>Yeniden dene</Button>
              <Button className="cds-btn cds-primary" onClick={raporKapat}>Kapat</Button>
            </div>
          ) : (
            <>
              <p className="dp-muted"><FileText size={14} /> Adres şu anda gerçek tarayıcılarla ölçülüyor; üretim genellikle 1–4 dakika sürer. Geçen süre: {sn} sn. Bu kutuyu kapatsanız da üretim sürer.</p>
              <div className="rapor-dugmeler">
                <Button className="cds-btn cds-tertiary" onClick={raporIptal}>İptal</Button>
                <Button className="cds-btn cds-secondary" onClick={raporKapat}>Arka planda sürsün</Button>
              </div>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
