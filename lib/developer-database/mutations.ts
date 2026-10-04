import { z } from "zod";
import { normalizeKey } from "@/lib/radiographics/normalize";
import {
  normalizeRadiopaediaTopic,
  normalizeRadiopaediaUrl,
  radiopaediaUrlFromSlug,
} from "@/lib/radiopaedia/normalize";
import type { createAdminClient } from "@/lib/supabase/admin";
const uuid = z.string().uuid();
const version = z.string().datetime({ offset: true });
const label = z.string().trim().min(2).max(180);
export const MutationSchema = z
  .discriminatedUnion("action", [
    z
      .object({
        action: z.literal("mapping_save"),
        id: uuid.optional(),
        topic: label,
        slug: z
          .string()
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
          .max(180)
          .optional(),
        url: z
          .string()
          .trim()
          .max(2048)
          .refine((value) => {
            try {
              normalizeRadiopaediaUrl(value);
              return true;
            } catch {
              return false;
            }
          }, "Enter a valid HTTPS Radiopaedia article URL.")
          .optional(),
        expectedUpdated: version.optional(),
        confirmed: z.boolean().optional(),
      })
      .strict(),
    z
      .object({
        action: z.literal("mapping_verify"),
        id: uuid,
        expectedUpdated: version,
      })
      .strict(),
    z
      .object({
        action: z.literal("mapping_remove"),
        id: uuid,
        expectedUpdated: version,
        confirmed: z.literal(true),
      })
      .strict(),
    z
      .object({
        action: z.literal("concept_edit"),
        source: z.enum(["literature", "second-look"]),
        id: uuid,
        name: label,
        description: z.string().trim().max(1000).optional(),
        expectedUpdated: version,
      })
      .strict(),
    z
      .object({
        action: z.literal("alias_add"),
        source: z.enum(["literature", "second-look"]),
        id: uuid,
        alias: z.string().trim().min(2).max(120),
      })
      .strict(),
    z
      .object({
        action: z.literal("alias_remove"),
        source: z.enum(["literature", "second-look"]),
        id: uuid,
        alias: z.string().trim().min(2).max(120),
        confirmed: z.literal(true),
      })
      .strict(),
    z
      .object({
        action: z.literal("concept_status"),
        id: uuid,
        status: z.enum(["candidate", "deprecated"]),
        expectedUpdated: version,
        confirmed: z.literal(true),
      })
      .strict(),
    z
      .object({
        action: z.literal("classification_edit"),
        id: uuid,
        name: label,
        description: z.string().trim().max(1000),
        expectedUpdated: version,
      })
      .strict(),
    z
      .object({
        action: z.literal("classification_status"),
        id: uuid,
        status: z.enum(["active", "deprecated"]),
        expectedUpdated: version,
        confirmed: z.literal(true),
      })
      .strict(),
    z
      .object({
        action: z.literal("classification_alias"),
        id: uuid,
        alias: z.string().regex(/^[a-z][a-z0-9_]{1,119}$/),
      })
      .strict(),
  ])
  .superRefine((input, ctx) => {
    if (
      input.action === "mapping_save" &&
      Boolean(input.slug) === Boolean(input.url)
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide either an article URL or a slug.",
      });
  });
export type Mutation = z.infer<typeof MutationSchema>;
export const isMappingMutation = (
  input: Mutation,
): input is Extract<
  Mutation,
  { action: "mapping_save" | "mapping_verify" | "mapping_remove" }
> => input.action.startsWith("mapping_");
async function checked(
  result: PromiseLike<{ error: unknown; data?: unknown }>,
) {
  const r = await result;
  if (r.error) throw new Error("Changes could not be saved.");
  return r.data;
}
async function updated(query: any) {
  const r = await query.select("id").maybeSingle();
  if (r.error || !r.data)
    throw new Error("This item changed. Refresh before trying again.");
}
// No hard deletion of concepts and no broad record/JSON mutation surface.
export async function mutateDatabase(
  db: ReturnType<typeof createAdminClient>,
  input: Mutation,
  actor: string,
  now = new Date().toISOString(),
) {
  if (isMappingMutation(input)) {
    const mappingSlug =
      input.action === "mapping_save"
        ? input.url
          ? normalizeRadiopaediaUrl(input.url).slug
          : input.slug
        : undefined;
    if (input.action === "mapping_save" && !mappingSlug)
      throw new Error("A Radiopaedia article URL or slug is required.");
    if (input.action === "mapping_save" && !input.id) {
      const normalized = normalizeRadiopaediaTopic(input.topic);
      await checked(
        db.from("radiopaedia_topic_mappings").insert({
          canonical_topic: input.topic,
          normalized_topic: normalized,
          radiopaedia_slug: mappingSlug!,
          radiopaedia_url: radiopaediaUrlFromSlug(mappingSlug!),
          status: "candidate",
          source: "human_corrected",
        }),
      );
      return;
    }
    if (
      input.action !== "mapping_save" &&
      input.action !== "mapping_verify" &&
      input.action !== "mapping_remove"
    )
      return;
    const { data: existing, error } = await db
      .from("radiopaedia_topic_mappings")
      .select("id,status,updated_at")
      .eq("id", input.id!)
      .maybeSingle();
    if (error || !existing) throw new Error("Mapping unavailable.");
    if (
      input.action === "mapping_save" &&
      existing.status === "verified" &&
      !input.confirmed
    )
      throw new Error("Confirm changing the verified mapping.");
    if (!input.expectedUpdated || existing.updated_at !== input.expectedUpdated)
      throw new Error("Mapping changed. Refresh before trying again.");
    const changes =
      input.action === "mapping_verify"
        ? {
            status: "verified",
            verified_at: now,
            verified_by: actor,
            rejected_at: null,
            rejected_by: null,
          }
        : input.action === "mapping_remove"
          ? {
              status: "rejected",
              rejected_at: now,
              rejected_by: actor,
              verified_at: null,
              verified_by: null,
            }
          : {
              radiopaedia_slug: mappingSlug!,
              radiopaedia_url: radiopaediaUrlFromSlug(mappingSlug!),
              status: "candidate",
              source: "human_corrected",
              verified_at: null,
              verified_by: null,
              rejected_at: null,
              rejected_by: null,
            };
    await updated(
      db
        .from("radiopaedia_topic_mappings")
        .update({ ...changes, updated_at: now })
        .eq("id", input.id!)
        .eq("updated_at", input.expectedUpdated),
    );
    return;
  }
  if (input.action === "concept_edit") {
    const changes =
      input.source === "literature"
        ? {
            canonical_name: input.name,
            description: input.description?.trim() || null,
          }
        : { display_name: input.name, updated_by: actor };
    await updated(
      db
        .from(
          input.source === "literature"
            ? "radiographics_concepts"
            : "second_look_concepts",
        )
        .update({ ...changes, updated_at: now })
        .eq("id", input.id)
        .eq("updated_at", input.expectedUpdated),
    );
    return;
  }
  if (input.action === "alias_add" || input.action === "alias_remove") {
    const literature = input.source === "literature";
    const table = literature
      ? "radiographics_concept_synonyms"
      : "second_look_concept_aliases";
    const normalized = literature ? normalizeKey(input.alias) : input.alias;
    if (!literature && !/^[a-z][a-z0-9_]{1,119}$/.test(normalized))
      throw new Error("Use a lowercase alias with underscores.");
    if (!normalized) throw new Error("Alias is empty.");
    if (input.action === "alias_add") {
      const { data: canonical, error } = await db
        .from(literature ? "radiographics_concepts" : "second_look_concepts")
        .select("id")
        .eq(literature ? "normalized_key" : "concept_key", normalized)
        .maybeSingle();
      if (error || (canonical && canonical.id !== input.id))
        throw new Error("Alias belongs to a different canonical concept.");
    }
    if (input.action === "alias_add")
      await checked(
        db.from(table).insert(
          literature
            ? {
                concept_id: input.id,
                synonym: input.alias,
                normalized_synonym: normalized,
              }
            : {
                concept_id: input.id,
                alias_key: normalized,
                created_by: actor,
              },
        ),
      );
    else
      await checked(
        db
          .from(table)
          .delete()
          .eq("concept_id", input.id)
          .eq(literature ? "synonym" : "alias_key", input.alias),
      );
    return;
  }
  if (input.action === "concept_status") {
    const { data: concept, error } = await db
      .from("second_look_concepts")
      .select("id,merged_into_id")
      .eq("id", input.id)
      .maybeSingle();
    if (
      error ||
      !concept ||
      (input.status === "candidate" && concept.merged_into_id)
    )
      throw new Error("Merged concepts must be managed through Second Look.");
    await updated(
      db
        .from("second_look_concepts")
        .update({
          lifecycle_status: input.status,
          validated_at: null,
          validated_by: null,
          updated_by: actor,
          updated_at: now,
        })
        .eq("id", input.id)
        .eq("updated_at", input.expectedUpdated),
    );
    await checked(
      db.from("second_look_catalog_audit").insert({
        concept_id: input.id,
        actor_user_id: actor,
        action: input.status === "deprecated" ? "deprecate" : "restore",
        changes: { lifecycle_status: input.status },
      }),
    );
    return;
  }
  if (input.action === "classification_alias") {
    const { data, error } = await db
      .from("second_look_taxonomy_values")
      .select("dimension")
      .eq("id", input.id)
      .single();
    if (error || !data) throw new Error("Classification unavailable.");
    await checked(
      db.from("second_look_taxonomy_aliases").insert({
        dimension: data.dimension,
        alias_key: input.alias,
        taxonomy_value_id: input.id,
        created_by: actor,
      }),
    );
    return;
  }
  const changes =
    input.action === "classification_edit"
      ? { display_name: input.name, description: input.description || null }
      : { status: input.status };
  await updated(
    db
      .from("second_look_taxonomy_values")
      .update({ ...changes, updated_by: actor, updated_at: now })
      .eq("id", input.id)
      .eq("updated_at", input.expectedUpdated),
  );
  await checked(
    db.from("second_look_taxonomy_audit").insert({
      taxonomy_value_id: input.id,
      actor_user_id: actor,
      action:
        input.action === "classification_edit"
          ? "edit"
          : input.status === "active"
            ? "activate"
            : "deprecate",
      changes,
    }),
  );
}
