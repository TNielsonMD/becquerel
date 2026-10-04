import { notFound } from "next/navigation";
import { requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { canManageSecondLookCatalog, loadSecondLookCorpus } from "@/lib/second-look/catalog";
import { SecondLookCorpusReview } from "@/components/SecondLookCorpusReview";

export const dynamic = "force-dynamic";

export default async function SecondLookDeveloperPage() {
  const user = await requireAuthorizedUser();
  if (!await canManageSecondLookCatalog(user.profile.email)) notFound();
  const corpus = await loadSecondLookCorpus();
  return <SecondLookCorpusReview initialRows={corpus.rows} coverageTarget={corpus.coverageTarget} initialTaxonomy={corpus.taxonomy} />;
}
