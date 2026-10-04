import { zodTextFormat } from "openai/helpers/zod";
import { getOpenAIClient } from "@/lib/ai/client";
import type { ArticleMetadata } from "./types";
import { radiographicsConfig } from "./config";
import { RADIOGRAPHICS_ENRICHMENT_PROMPT } from "./enrichmentPrompt";
import { RadiographicsEnrichmentSchema } from "./enrichmentSchema";

export async function enrichRadiographicsArticle(metadata: ArticleMetadata, sourceSubspecialty: string) {
  const client = getOpenAIClient(); const { enrichmentModel } = radiographicsConfig();
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.responses.parse({
        model: enrichmentModel, store: false, reasoning: { effort: "low" },
        input: [
          { role: "system", content: `${RADIOGRAPHICS_ENRICHMENT_PROMPT}${attempt ? "\n\nValidation retry: merge overlapping concepts. Every concept name must be unique after case, spacing, punctuation, and abbreviation normalization." : ""}` },
          { role: "user", content: JSON.stringify({ title: metadata.title, sourceSubspecialty, abstract: metadata.abstract, keywords: metadata.keywords, journal: metadata.journal, publicationYear: metadata.publicationYear }) },
        ],
        text: { format: zodTextFormat(RadiographicsEnrichmentSchema, "radiographics_article_enrichment") },
      });
      if (!response.output_parsed) throw new Error("Enrichment model returned no structured output");
      return { enrichment: RadiographicsEnrichmentSchema.parse(response.output_parsed), model: response.model, usage: response.usage };
    } catch (error) { lastError = error; }
  }
  throw lastError;
}
