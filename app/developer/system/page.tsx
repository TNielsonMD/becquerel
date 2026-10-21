import { requireClinicalDatabasePage } from '@/lib/developer-database/page-access';
import { DeveloperAnalyticsWorkspace } from '@/components/DeveloperAnalyticsWorkspace';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 await requireClinicalDatabasePage();
 return <DeveloperAnalyticsWorkspace kind="system" query={await searchParams} deployment={{environment:process.env.VERCEL_ENV??process.env.NODE_ENV??"unknown",commit:process.env.VERCEL_GIT_COMMIT_SHA??null}}/>;
}
