import { Link, useRouterState } from '@tanstack/react-router';
import { useState, useEffect, type ReactNode } from 'react';
import { ShieldAlert, CheckCheck, FileText, Building2, PanelLeftClose, PanelLeftOpen, ShieldCheck, LayoutDashboard, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBrand } from '@/lib/brand';
import { ThemeToggle } from '@/components/customer/theme-toggle';
import { RaporIndirme } from '@/components/customer/rapor-indirme';
// GEZİNME — her madde tek bir soruya cevap verir; numaralı "süreç" yok (bunlar sıralı adım değil, ayrı sayfalar).
const groups = [
  { label: '', items: [
    { title: 'Bugün', hint: 'Ne oldu, ne yapmalısınız', to: '/', icon: LayoutDashboard },
    { title: 'Sahte siteler', kisa: 'Sahteler', hint: 'Bulunan taklit siteler', to: '/tehditler', icon: ShieldAlert },
    { title: 'Başvurular', hint: 'Gönderilen talepler ve sonuçları', to: '/kapatilanlar', icon: CheckCheck },
    { title: 'Raporlar', hint: 'İndirilebilir özetler', to: '/raporlar', icon: FileText },
  ] },
  { label: 'MARKANIZ', items: [{ title: 'Resmî adresler', kisa: 'Adresler', hint: 'Gerçek, güvenilir siteleriniz', to: '/resmi-adresler', icon: Building2 }] },
] as const;
const purpose: Record<string, { step: string; title: string; text: string }> = {
  '/': { step: 'Bugün', title: 'Bugün', text: 'Sistem markanızı taklit eden siteleri otomatik bulur ve inceler. Burada bugünkü durumun özetini görürsünüz.' },
  '/tehditler': { step: 'Sahte siteler', title: 'Sahte siteler', text: 'Bir siteye tıklayın: neden listede olduğu açılır; oradan kapatma talebi gönderebilir ya da rapor alabilirsiniz.' },
  '/ortak-izler': { step: 'Sahte siteler', title: 'Ortak izler', text: 'Sahte sitelerin ortak noktaları: aynı sunucu, uzantı veya kayıt firması.' },
  '/mobil-reklam': { step: 'Sahte siteler', title: 'Mobil ve reklam', text: 'Uygulama mağazaları ve reklamlarda bulunan taklitler.' },
  '/kapatilanlar': { step: 'Başvurular', title: 'Başvurular', text: 'Sahte siteler için gönderilen kapatma talepleri ve sonuçları.' },
  '/bildirimler': { step: 'Başvurular', title: 'USOM bildirimleri', text: 'Resmî kurumlara yapılan bildirimler ve durumları.' },
  '/raporlar': { step: 'Raporlar', title: 'Raporlar', text: 'Yönetime veya hukuk ekibine iletmek için indirilebilir özetler.' },
  '/resmi-adresler': { step: 'Markanız', title: 'Resmî adresler', text: 'Gerçek sitelerinizin listesi. Sahte siteler bunlarla karşılaştırılarak bulunur.' },
};
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const { customer, brands, brand, setBrand } = useBrand();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const path = useRouterState({ select: s => s.location.pathname });
  // Amaç şeridi her açılışta aynı metni tekrar etmesin: kapatılan sayfalar yerelde hatırlanır
  // (useEffect içinde okunur → sunucu/istemci hidrasyonu bozulmaz).
  const [kapali, setKapali] = useState<string[]>([]);
  useEffect(() => { try { setKapali(JSON.parse(localStorage.getItem('mirleon-purpose-kapali') || '[]')); } catch { /* yoksay */ } }, []);
  const seridiKapat = () => { const y = [...kapali, path]; setKapali(y); try { localStorage.setItem('mirleon-purpose-kapali', JSON.stringify(y)); } catch { /* yoksay */ } };
  const activePath = ['/ortak-izler', '/mobil-reklam'].includes(path) ? '/tehditler' : path === '/bildirimler' ? '/kapatilanlar' : path;
  return <div className={`customer-shell ${collapsed ? 'nav-collapsed' : 'nav-expanded'} ${mobileOpen ? 'mobile-nav-open' : ''}`}>
    <RaporIndirme />
    <header className="customer-header">
      <Button variant="ghost" size="icon" title={collapsed ? 'Menüyü aç' : 'Menüyü daralt'} aria-label={collapsed ? 'Menüyü aç' : 'Menüyü daralt'} onClick={() => { setCollapsed(!collapsed); setMobileOpen(!mobileOpen); }}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>
      <Link to="/" className="customer-logo">MIRLEON<span> / </span></Link><span className="customer-product">Marka koruma</span>
       <div className="customer-account"><ThemeToggle /><span className="preview-tag">Canlı</span><Building2 size={16} /><select className="brand-select" value={brand?.anahtar ?? ''} onChange={e => setBrand(e.target.value)} aria-label="Marka seç" style={{ background: 'transparent', color: 'inherit', border: '1px solid var(--border)', borderRadius: 6, padding: '3px 8px', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>{brands.map(b => <option key={b.anahtar} value={b.anahtar} style={{ color: '#111' }}>{b.ad}</option>)}</select><span className="account-avatar">{(customer.name || '?').slice(0, 2).toUpperCase()}</span></div>
    </header>
    <div className="customer-body"><nav className="customer-nav" aria-label="Müşteri menüsü">
      <div className="protected-brand"><ShieldCheck /><div><small>KORUNAN MARKA</small><strong>{customer.name}</strong></div></div>
      {groups.map(group => <div className="nav-group" key={group.label || 'ana'}>{group.label && <p>{group.label}</p>}{group.items.map(item => <Button asChild variant="ghost" key={item.to} className={`customer-nav-item ${activePath === item.to ? 'active' : ''}`} title={item.title}><Link aria-label={item.title} to={item.to} aria-current={activePath === item.to ? 'page' : undefined} onClick={() => setMobileOpen(false)}><item.icon /><span className="nav-text"><span className="nav-uzun">{item.title}</span><span className="nav-kisa">{'kisa' in item ? item.kisa : item.title}</span><small>{item.hint}</small></span>{item.to === '/tehditler' && <span className="nav-count" title="İşlem bekleyen sahte site">{customer.reference.active}</span>}</Link></Button>)}</div>)}
      <div className="customer-nav-foot"><span>VERİ ZAMANI</span><strong>{customer.updated || '—'}</strong><small>Canlı müşteri çalışma alanı</small></div>
    </nav><div className="customer-content">{purpose[path] && !kapali.includes(path) && <div className="page-purpose">
      <div><small>{purpose[path].step}</small><p>{purpose[path].text}</p></div>
      <Button variant="ghost" size="icon" onClick={seridiKapat} aria-label="Açıklamayı kapat"><X /></Button>
    </div>}{children}</div></div>
    <Link to="/" className="mobile-approve"><CheckCheck />Onay bekleyenler</Link>
  </div>;
}
