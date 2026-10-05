import {
  authErrorResponse,
  requireAuthorizedUser,
} from "@/lib/auth/authorized-user";
import { canManageSecondLookCatalog } from "@/lib/second-look/catalog";
import { canManageRadiopaedia } from "@/lib/radiopaedia/topicMapping";
import { createAdminClient } from "@/lib/supabase/admin";
import { mutateDatabase } from "@/lib/developer-database/mutations";
import { databasePatch } from "@/lib/developer-database/handler";
export const PATCH = databasePatch({
  authenticate: async () => {
    try {
      const user = await requireAuthorizedUser();
      return { id: user.authUser.id, email: user.profile.email };
    } catch (error) {
      return authErrorResponse(error);
    }
  },
  isDeveloper: canManageSecondLookCatalog,
  canMap: canManageRadiopaedia,
  mutate: async (input, actor) =>
    mutateDatabase(createAdminClient(), input, actor),
});
