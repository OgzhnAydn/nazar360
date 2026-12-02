import { createFileRoute } from '@tanstack/react-router';
import { SectionPage } from '@/components/customer/section-page';
import { pageHead } from '@/lib/customer-data';
export const Route = createFileRoute('/bildirimler')({ head: () => pageHead('USOM bildirimleri', 'Marka koruma bildirimlerinin başvuru ve işlem durumları.'), component: Page });
function Page() { return <SectionPage section="notifications" />; }
