import { notFound } from "next/navigation";
import { requireClinicalDatabasePage } from "@/lib/developer-database/page-access";
import { validSection } from "@/lib/developer-database/navigation";
import { DeveloperClinicalWorkspace } from "@/components/DeveloperClinicalWorkspace";
export const dynamic = "force-dynamic";
export default async function DatabasePage({ params, searchParams }: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireClinicalDatabasePage();
  const { section } = await params;
  if (!validSection(section)) notFound();
  return <DeveloperClinicalWorkspace section={section} query={await searchParams} />;
}
