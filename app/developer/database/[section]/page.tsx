import { notFound } from "next/navigation";
import {
  loadDatabase,
  requireDatabaseDeveloper,
} from "@/lib/developer-database/data";
import { validSection } from "@/lib/developer-database/catalog";
import { canManageRadiopaedia } from "@/lib/radiopaedia/topicMapping";
import { SecondLookCorpusReview } from "@/components/SecondLookCorpusReview";
import { loadSecondLookCorpus } from "@/lib/second-look/catalog";
import { DeveloperDatabase } from "@/components/DeveloperDatabase";
export const dynamic = "force-dynamic";
export default async function DatabasePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireDatabaseDeveloper();
  const { section } = await params;
  if (!validSection(section)) notFound();
  if (section === "second-look") {
    try {
      const corpus = await loadSecondLookCorpus();
      return (
        <SecondLookCorpusReview
          initialRows={corpus.rows}
          coverageTarget={corpus.coverageTarget}
          initialTaxonomy={corpus.taxonomy}
        />
      );
    } catch {
      return (
        <main className="developer-members">
          <h1>Second Look</h1>
          <p>Corpus data is temporarily unavailable. Try again later.</p>
        </main>
      );
    }
  }
  return (
    <DeveloperDatabase
      section={section}
      query={await searchParams}
      d={await loadDatabase()}
      canEditMappings={await canManageRadiopaedia(user.profile.email)}
    />
  );
}
