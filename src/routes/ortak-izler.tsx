import { createFileRoute } from '@tanstack/react-router';
import { SectionPage } from '@/components/customer/section-page';
import { pageHead } from '@/lib/customer-data';
export const Route = createFileRoute('/ortak-izler')({ head: () => pageHead('Ortak izler', 'Markanıza ait alan adlarının ortak teknik izleri ve uzantı dağılımı.'), component: Page });
function Page() { return <SectionPage section="traces" />; }
