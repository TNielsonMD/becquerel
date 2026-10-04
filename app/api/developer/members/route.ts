import { z } from "zod";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { normalizeEmail } from "@/lib/auth/utils";
import { canManageSecondLookCatalog } from "@/lib/second-look/catalog";
import { createAdminClient } from "@/lib/supabase/admin";

const MemberSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required.").max(80),
  lastName: z.string().trim().min(1, "Last name is required.").max(80),
  email: z.string().trim().email("Enter a valid email address.").max(320).transform(normalizeEmail),
}).strict();

const MemberStatusSchema = z.object({
  memberId: z.string().uuid(),
  isActive: z.boolean(),
}).strict();

export async function GET() {
  const user = await authorizedDeveloper();
  if (user instanceof Response) return user;
  try {
    const { data, error } = await createAdminClient().from("allowed_users")
      .select("id,email,first_name,last_name,is_active,created_at,can_manage_second_look_catalog")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return Response.json({ members: (data ?? []).map(memberResponse) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Member access data is temporarily unavailable." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await authorizedDeveloper();
  if (user instanceof Response) return user;
  try {
    const input = MemberSchema.parse(await request.json());
    const { data, error } = await createAdminClient().from("allowed_users").insert({
      email: input.email,
      first_name: input.firstName,
      last_name: input.lastName,
      created_by: user.authUser.id,
    }).select("id,email,first_name,last_name,is_active,created_at,can_manage_second_look_catalog").single();
    if (error?.code === "23505") return Response.json({ error: "A member with this email already exists." }, { status: 409 });
    if (error || !data) throw error ?? new Error("Member was not created.");
    return Response.json({ member: memberResponse(data) }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof z.ZodError) return Response.json({ error: error.issues[0]?.message ?? "Check the member details." }, { status: 400 });
    return Response.json({ error: "Member could not be added." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await authorizedDeveloper();
  if (user instanceof Response) return user;
  try {
    const input = MemberStatusSchema.parse(await request.json());
    const db = createAdminClient();
    const { data: member, error: lookupError } = await db.from("allowed_users").select("id,email").eq("id", input.memberId).single();
    if (lookupError || !member) return Response.json({ error: "Member not found." }, { status: 404 });
    if (!input.isActive && normalizeEmail(member.email as string) === normalizeEmail(user.profile.email)) {
      return Response.json({ error: "You cannot deactivate your own developer access." }, { status: 400 });
    }
    const { data, error } = await db.from("allowed_users").update({ is_active: input.isActive }).eq("id", input.memberId)
      .select("id,email,first_name,last_name,is_active,created_at,can_manage_second_look_catalog").single();
    if (error || !data) throw error ?? new Error("Member was not updated.");
    return Response.json({ member: memberResponse(data) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof z.ZodError) return Response.json({ error: "Invalid member update." }, { status: 400 });
    return Response.json({ error: "Member access could not be updated." }, { status: 500 });
  }
}

async function authorizedDeveloper() {
  let user;
  try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  if (!await canManageSecondLookCatalog(user.profile.email)) return Response.json({ error: "Developer access is not authorized." }, { status: 403 });
  return user;
}

function memberResponse(row: Record<string, unknown>) {
  return {
    id: row.id as string,
    email: row.email as string,
    firstName: row.first_name as string,
    lastName: row.last_name as string,
    isActive: row.is_active as boolean,
    isDeveloper: row.can_manage_second_look_catalog as boolean,
    createdAt: row.created_at as string,
  };
}
