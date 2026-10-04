import { z } from "zod";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { searchRadiographicsReading } from "@/lib/learn/suggestedReading";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const SearchSchema = z.object({ query: z.string().trim().min(2).max(180) }).strict();

export async function POST(request: Request) {
  try { await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  try {
    const { query } = SearchSchema.parse(await request.json());
    return Response.json({ results: await searchRadiographicsReading(query) }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return Response.json({ results: [] }, { status: 400, headers: { "Cache-Control": "no-store, max-age=0" } });
  }
}
