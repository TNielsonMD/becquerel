import { notFound } from 'next/navigation';
import { requireAuthorizedUser } from '@/lib/auth/authorized-user';
import { canManageSecondLookCatalog } from '@/lib/second-look/catalog';
import { loadMemberAnalytics } from '@/lib/member-analytics/data';
import { MemberAnalytics } from '@/components/MemberAnalytics';
export const dynamic = 'force-dynamic';
export default async function MemberPage({params}:{params:Promise<{memberId:string}>}) {
  const user = await requireAuthorizedUser();
  if (!await canManageSecondLookCatalog(user.profile.email)) notFound();
  const {memberId} = await params;
  const data = await loadMemberAnalytics();
  const member = data.members.find(m=>m.id===memberId);
  if (!member) notFound();
  return <MemberAnalytics data={data} member={member}/>;
}
