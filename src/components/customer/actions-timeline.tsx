import { Link } from '@tanstack/react-router';
import { Clock, Send, CheckCircle2, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBrand } from '@/lib/brand';
import { useInterventions } from '@/lib/interventions';

const steps = ['Talep gönderildi', 'İnceleniyor', 'Kapatıldı'];

export function ActionsTimeline() {
  const { customer } = useBrand();
  const items = useInterventions();
  return <>
    <div className="act-totals">
      <div><Send /><span>Bildirildi</span><strong>{customer.reference.reported}</strong></div>
      <div><CheckCircle2 /><span>Kapatıldı</span><strong>{customer.reference.closed}</strong></div>
      <div><Clock /><span>Onayladığınız talepler</span><strong>{items.length}</strong></div>
    </div>
    <section className="act-timeline" aria-label="İşlem geçmişi">
      <h2>İşlem geçmişi</h2>
      {items.length === 0
        ? <div className="act-empty"><p>Henüz sizin onayladığınız bir talep yok. Daha önceki {customer.reference.reported + customer.reference.closed} işlemin ayrıntıları bir sonraki raporla eklenecek.</p><Button asChild className="cds-btn cds-primary"><Link to="/">Onay bekleyenlere git <ArrowRight /></Link></Button></div>
        : <ol>{items.map(i => <li key={i.domain}>
            <div className="act-row-head"><code>{i.domain}</code><span className="act-badge">İnceleniyor</span></div>
            <small>Talep tarihi: {i.requestedAt} · Risk {i.risk}/100</small>
            <div className="act-steps">{steps.map((s, n) => <span key={s} className={n <= 1 ? 'done' : ''}>{s}</span>)}</div>
          </li>)}</ol>}
    </section>
  </>;
}
