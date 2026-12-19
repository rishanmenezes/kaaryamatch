import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { getDataContext } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = [
    "",
    "/jobs",
    "/internships",
    "/off-campus",
    "/walk-in-jobs",
    "/companies",
    "/hiring-calendar",
    "/career-tools",
    "/about",
    "/sources-and-methodology",
    "/privacy",
    "/terms",
  ];

  const ctx = getDataContext();
  const [jobSlugs, companySlugs] = ctx.isSampleMode
    ? [[], []]
    : await Promise.all([
        ctx.opportunities.listAllSlugs(),
        ctx.companies.listAllSlugs(),
      ]);

  return [
    ...staticRoutes.map((route) => ({
      url: `${siteConfig.url}${route}`,
      changeFrequency: "daily" as const,
      priority: route === "" ? 1 : 0.7,
    })),
    ...jobSlugs.map((slug) => ({
      url: `${siteConfig.url}/jobs/${slug}`,
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
    ...companySlugs.map((slug) => ({
      url: `${siteConfig.url}/companies/${slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
  ];
}
