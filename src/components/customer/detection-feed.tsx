import { useBrand } from '@/lib/brand';

/** Canlı tespit akışı — markaya ait yakalanan adresler, en yeni üstte. Veri canlı backend'den (periyodik yenilenir). */
export function DetectionFeed() {
  const { customer, adaylar } = useBrand();
  const fmt = (z?: number) => (z ? new Date(z).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
  const caught = [...adaylar].filter(a => a.zaman).sort((a, b) => (b.zaman ?? 0) - (a.zaman ?? 0)).slice(0, 40);
  return (
    <section className="tm-panel feed" aria-labelledby="feed-title">
      <header className="feed-head">
        <div>
          <h2 id="feed-title"><i className="feed-dot" />Canlı tespit akışı</h2>
          <p><span className="t-hit">[YAKALANDI]</span> · yalnız {customer.name} markası · en yeni üstte</p>
        </div>
        <div className="feed-stats">
          <div><strong>{customer.reference.total}</strong><small>izlenen adres</small></div>
          <div><strong className="hit">{caught.length}</strong><small>yakalanan</small></div>
        </div>
      </header>
      <div className="feed-rows">
        {caught.map(a => (
          <div key={a.domain} className="feed-row hit">
            <span className="when">{fmt(a.zaman)}</span>
            <span className="t-hit">[YAKALANDI]</span>
            <span className="dom">{a.domain}</span>
            <span className="chip">{customer.name}</span>
            <b>{a.skor}</b>
          </div>
        ))}
        {caught.length === 0 && <div className="feed-row empty">Bu marka için henüz zaman damgalı tespit yok.</div>}
      </div>
      <p className="feed-legend"><span className="t-hit">Kırmızı</span> markanızı taklit eden ve inceleme kuyruğuna alınan adres. Veri canlı backend'den gelir; liste periyodik yenilenir.</p>
    </section>
  );
}
