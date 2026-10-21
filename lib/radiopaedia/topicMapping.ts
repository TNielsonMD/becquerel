import "server-only";

import { authenticationQuery, checkAuthenticationCancellation } from "@/lib/auth/cancellation";

import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { LearnTopic, RadiopaediaMapping } from "@/lib/types";
import { normalizeRadiopaediaTopic, radiopaediaSlug, radiopaediaUrlFromSlug } from "./normalize";
import { traceStage } from "@/lib/latency/trace";

export async function resolveRadiopaediaMappings(topics: LearnTopic[], signal?: AbortSignal): Promise<Map<string, RadiopaediaMapping>> {
  checkAuthenticationCancellation(signal);
  if (!topics.length) return new Map();
  const db = createAdminClient(signal);
  const identities = topics.map(topic => ({ topic, normalized: normalizeRadiopaediaTopic(topic.title) }));
  const normalized = [...new Set(identities.map(item => item.normalized))];
  const { data, error } = await traceStage("radiopaedia.db.mapping_lookup", "database", () => authenticationQuery(db.from("radiopaedia_topic_mappings").select("id,canonical_topic,normalized_topic,radiopaedia_slug,radiopaedia_url,status").in("normalized_topic", normalized), signal), { operation: "select", table: "radiopaedia_topic_mappings", itemCount: normalized.length });
  checkAuthenticationCancellation(signal);
  if (error) throw error;
  const existing = new Map((data ?? []).map(row => [row.normalized_topic, row as RadiopaediaMapping]));
  const missing = identities.filter(item => !existing.has(item.normalized));
  if (missing.length) {
    const candidates = missing.map(({ topic, normalized }) => { const slug = radiopaediaSlug(topic.title); return { id: randomUUID(), canonical_topic: topic.title, normalized_topic: normalized, radiopaedia_slug: slug, radiopaedia_url: radiopaediaUrlFromSlug(slug), status: "candidate" as const, source: "deterministic_candidate" }; });
    const { error: insertError } = await traceStage("radiopaedia.db.mapping_candidate_upsert", "database", () => authenticationQuery(db.from("radiopaedia_topic_mappings").upsert(candidates, { onConflict: "normalized_topic", ignoreDuplicates: true }), signal), { operation: "upsert", table: "radiopaedia_topic_mappings", itemCount: candidates.length });
    checkAuthenticationCancellation(signal);
    if (insertError) throw insertError;
    const resolved = new Map(existing);
    for (const candidate of candidates) resolved.set(candidate.normalized_topic, candidate);
    const { data: refreshed } = await traceStage("radiopaedia.db.mapping_refresh", "database", () => authenticationQuery(db.from("radiopaedia_topic_mappings").select("id,canonical_topic,normalized_topic,radiopaedia_slug,radiopaedia_url,status").in("normalized_topic", normalized), signal), { operation: "select", table: "radiopaedia_topic_mappings", itemCount: normalized.length });
    checkAuthenticationCancellation(signal);
    for (const row of refreshed ?? []) resolved.set(row.normalized_topic, row as RadiopaediaMapping);
    return resolved;
  }
  return existing;
}

export async function canManageRadiopaedia(email: string, signal?: AbortSignal) {
  checkAuthenticationCancellation(signal);
  const db = createAdminClient(signal);
  const { data, error } = await traceStage("learn.db.radiopaedia_permission", "database", () => authenticationQuery(db.from("allowed_users").select("can_manage_radiopaedia").eq("email", email.toLowerCase()).eq("is_active", true), signal).maybeSingle(), { operation: "select", table: "allowed_users" });
  checkAuthenticationCancellation(signal);
  return !error && data?.can_manage_radiopaedia === true;
}
