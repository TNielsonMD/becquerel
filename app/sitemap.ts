import type { MetadataRoute } from "next";
import { siteURL } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: siteURL.href }];
}
