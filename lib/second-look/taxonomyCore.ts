import type { TaxonomyDimension, TaxonomyStatus } from "./taxonomyTypes";

export type TaxonomyValueIdentity = {
  id: string;
  dimension: TaxonomyDimension;
  key: string;
  status: TaxonomyStatus;
};

export type TaxonomyAliasIdentity = {
  dimension: TaxonomyDimension;
  aliasKey: string;
  taxonomyValueId: string;
};

export function taxonomyIdentity(dimension: TaxonomyDimension, key: string) {
  return `${dimension}|${key}`;
}

export function resolveCanonicalTaxonomyValue<T extends TaxonomyValueIdentity>(
  values: T[],
  aliases: TaxonomyAliasIdentity[],
  dimension: TaxonomyDimension,
  key: string,
) {
  const direct = values.find(value => value.dimension === dimension && value.key === key);
  if (direct?.status === "active") return direct;
  const alias = aliases.find(value => value.dimension === dimension && value.aliasKey === key);
  const aliasTarget = alias ? values.find(value => value.id === alias.taxonomyValueId) : undefined;
  if (aliasTarget?.status === "active") return aliasTarget;
  return direct;
}

