import { createFileRoute } from '@tanstack/react-router';
import { SectionPage } from '@/components/customer/section-page';
import { pageHead } from '@/lib/customer-data';
export const Route = createFileRoute('/kapatilanlar')({ head: () => pageHead('Kapatılanlar', 'Kapatılan marka taklidi kayıtları ve kapanış kanıtları.'), component: Page });
function Page() { return <SectionPage section="closed" />; }
