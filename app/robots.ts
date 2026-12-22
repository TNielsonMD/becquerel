import type { MetadataRoute } from "next";
import { siteURL } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/developer", "/profile", "/revisions", "/login"] },
    sitemap: new URL("/sitemap.xml", siteURL).href,
  };
}
