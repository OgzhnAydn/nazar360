import { Link, useRouterState } from '@tanstack/react-router';
import { ShieldAlert, Network, Smartphone, Flag, CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ContextNavigation({ section }: { section: 'threats' | 'actions' }) {
  const path = useRouterState({ select: s => s.location.pathname });
  const items = section === 'threats'
    ? [{ title: 'Alan adı tehditleri', to: '/tehditler', icon: ShieldAlert }, { title: 'Ortak izler', to: '/ortak-izler', icon: Network }, { title: 'Mobil ve reklam', to: '/mobil-reklam', icon: Smartphone }] as const
    : [{ title: 'Kapatılan tehditler', to: '/kapatilanlar', icon: CheckCheck }, { title: 'USOM bildirimleri', to: '/bildirimler', icon: Flag }] as const;
  return <nav className="context-navigation" aria-label={section === 'threats' ? 'Tehdit inceleme bölümleri' : 'Yapılan işlemler'}>
    {items.map(item => <Button asChild variant="ghost" key={item.to} className={path === item.to ? 'context-link active' : 'context-link'}><Link to={item.to} aria-current={path === item.to ? 'page' : undefined}><item.icon /><span>{item.title}</span></Link></Button>)}
  </nav>;
}