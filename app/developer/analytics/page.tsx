import { requireClinicalDatabasePage } from '@/lib/developer-database/page-access';
import { DeveloperAnalyticsWorkspace } from '@/components/DeveloperAnalyticsWorkspace';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 await requireClinicalDatabasePage();
 return <DeveloperAnalyticsWorkspace kind="analytics" query={await searchParams}/>;
}
