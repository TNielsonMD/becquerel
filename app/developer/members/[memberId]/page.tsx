import { notFound } from 'next/navigation';
import { requireClinicalDatabasePage } from '@/lib/developer-database/page-access';
import { memberAnalyticsQuery } from '@/lib/developer-console/contracts';
import { DeveloperAnalyticsWorkspace } from '@/components/DeveloperAnalyticsWorkspace';
export const dynamic = 'force-dynamic';
export default async function MemberPage({params}:{params:Promise<{memberId:string}>}) {
 await requireClinicalDatabasePage();
 const {memberId}=await params;
 if(!memberAnalyticsQuery.safeParse({memberId}).success)notFound();
 return <DeveloperAnalyticsWorkspace kind="member" memberId={memberId}/>;
}
