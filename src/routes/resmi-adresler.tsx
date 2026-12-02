import { createFileRoute } from '@tanstack/react-router';
import { SectionPage } from '@/components/customer/section-page';
import { pageHead } from '@/lib/customer-data';
export const Route = createFileRoute('/resmi-adresler')({ head: () => pageHead('Resmi adresler', 'Korunan markanızın resmi alan adları.'), component: Page });
function Page() { return <SectionPage section="official" />; }
