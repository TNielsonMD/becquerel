import { getCanonicalTopics } from "@/lib/learn/topicRepository";
import { z } from 'zod';
import { requireAuthorizedUser, authErrorResponse } from '@/lib/auth/authorized-user';
import { createAdminClient } from '@/lib/supabase/admin';
const Schema = z.object({ id: z.string().uuid(), action: z.enum(['learn_open','edits_view','impression_view','impression_copy','mode_full','mode_impression','second_look_rating_edit','edit_apply','impression_apply']), exposureId: z.string().uuid().optional(), topicKey: z.string().regex(/^[a-z][a-z0-9_]{1,119}$/).optional() }).strict();
export async function POST(request: Request) {
  let user; try { user = await requireAuthorizedUser(); } catch(error) { return authErrorResponse(error); }
  try {
    const input = Schema.parse(await request.json());
    const db = createAdminClient();
    if (input.exposureId) {
      const { data, error } = await db.from('second_look_exposures').select('id').eq('id',input.exposureId).eq('user_id',user.authUser.id).maybeSingle();
      if (error || !data) return Response.json({ error: 'Invalid suggestion.' },{status:400});
    }
    if (input.topicKey) { const topics = await getCanonicalTopics([input.topicKey]); if (input.action !== 'learn_open' || !topics.found.has(input.topicKey)) return Response.json({error:'Invalid topic.'},{status:400}); }
    const { error } = await db.from('member_interactions').upsert({ id: input.id, user_id:user.authUser.id, action:input.action, exposure_id:input.exposureId ?? null, topic_key:input.topicKey ?? null }, {onConflict:'id',ignoreDuplicates:true});
    if(error) throw error;
    return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  } catch { return Response.json({ok:false},{status:400}); }
}
