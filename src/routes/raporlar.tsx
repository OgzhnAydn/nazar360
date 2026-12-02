import { createFileRoute } from '@tanstack/react-router';
import { SectionPage } from '@/components/customer/section-page';
import { pageHead } from '@/lib/customer-data';
export const Route = createFileRoute('/raporlar')({ head: () => pageHead('Raporlar', 'Markanıza ait gözlem kayıtlarını kapsamına göre raporlayın.'), component: Page });
function Page() { return <SectionPage section="reports" />; }
