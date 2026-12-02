import { createFileRoute } from '@tanstack/react-router';
import { SectionPage } from '@/components/customer/section-page';
import { pageHead } from '@/lib/customer-data';
export const Route = createFileRoute('/mobil-reklam')({ head: () => pageHead('Mobil ve reklam', 'Markanıza ait mobil uygulama ve reklam bulguları.'), component: Page });
function Page() { return <SectionPage section="channels" />; }
