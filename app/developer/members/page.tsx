import { loadMemberAnalytics } from "@/lib/member-analytics/data";
import { MemberAnalyticsList } from "@/components/MemberAnalyticsList";
import { notFound } from "next/navigation";
import { MemberManagement, type DeveloperMember } from "@/components/MemberManagement";
import { requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { canManageSecondLookCatalog } from "@/lib/second-look/catalog";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function DeveloperMembersPage() {
  const user = await requireAuthorizedUser();
  if (!await canManageSecondLookCatalog(user.profile.email)) notFound();
  const { data, error } = await createAdminClient().from("allowed_users")
    .select("id,email,first_name,last_name,is_active,created_at,can_manage_second_look_catalog")
    .order("created_at", { ascending: false });
  if (error) throw new Error("Member access data is temporarily unavailable.");

  const members: DeveloperMember[] = (data ?? []).map(row => ({
    id: row.id as string,
    email: row.email as string,
    firstName: row.first_name as string,
    lastName: row.last_name as string,
    isActive: row.is_active as boolean,
    isDeveloper: row.can_manage_second_look_catalog as boolean,
    createdAt: row.created_at as string,
  }));
  const analytics = await loadMemberAnalytics();
  return <MemberManagement initialMembers={members} currentUserEmail={user.profile.email}><MemberAnalyticsList data={analytics}/></MemberManagement>;
}
