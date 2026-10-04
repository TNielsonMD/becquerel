export function normalizeRadiopaediaTopic(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ")
    .replace(/[’'`]/g, "").replace(/[^a-zA-Z0-9]+/g, " ").trim().replace(/\s+/g, " ").toLowerCase();
}

export function radiopaediaSlug(value: string) {
  return normalizeRadiopaediaTopic(value).replaceAll(" ", "-");
}

export function radiopaediaUrlFromSlug(slug: string) {
  return `https://radiopaedia.org/articles/${slug}`;
}

export function normalizeRadiopaediaUrl(value: string) {
  const url = new URL(value.trim());
  if (url.protocol !== "https:" || !["radiopaedia.org", "www.radiopaedia.org"].includes(url.hostname.toLowerCase())) throw new Error("Only Radiopaedia URLs are allowed.");
  const match = url.pathname.replace(/\/+$/, "").match(/^\/articles\/([a-z0-9]+(?:-[a-z0-9]+)*)$/i);
  if (!match) throw new Error("A Radiopaedia article URL is required.");
  const slug = match[1].toLowerCase();
  return { slug, url: radiopaediaUrlFromSlug(slug) };
}
