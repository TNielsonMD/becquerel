import "server-only";
import { notFound } from "next/navigation";
import { requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { canManageSecondLookCatalog } from "@/lib/second-look/catalog";
export async function requireClinicalDatabasePage() {
  const user = await requireAuthorizedUser();
  if (!await canManageSecondLookCatalog(user.profile.email)) notFound();
  return user;
}
