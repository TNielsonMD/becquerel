import { requireAuthorizedUser, authErrorResponse } from '@/lib/auth/authorized-user';
import { canManageSecondLookCatalog } from '@/lib/second-look/catalog';
import { createAdminClient } from '@/lib/supabase/admin';
import { modelPricingSchema } from '@/lib/member-analytics/model-pricing-contract';
import { saveModelPricing, ModelPricingError } from '@/lib/member-analytics/model-pricing-service';

// Legacy cookie adapter retained for deployed clients. No browser relay/fallback.
export async function POST(request: Request) {
  let user; try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  if (!await canManageSecondLookCatalog(user.profile.email)) return Response.json({ error: 'Developer access required.' }, { status: 403 });
  try {
    const input = modelPricingSchema.parse(await request.json());
    return Response.json(await saveModelPricing(createAdminClient(), input), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return Response.json({ error: error instanceof ModelPricingError && error.insertionRejected
      ? 'Price could not be saved. This model and effective date may already exist.'
      : 'Pricing operation could not finish. Check the saved pricing history before retrying.' }, { status: 400 });
  }
}
