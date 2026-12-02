import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://guitarcanvas.net";
const landingRoutes = [
  "/strat-pickguard-designer",
  "/telecaster-pickguard-designer",
  "/custom-guitar-pickguard-designer",
  "/guitar-pickguard-visualizer",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const routes = ["/", "/pickguard-visualizer", "/ai-design", "/design-pack"];

  return [
    ...routes.map((route) => ({
      url: `${siteUrl}${route}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: route === "/pickguard-visualizer" ? 1 : 0.8,
    })),
    ...landingRoutes.map((route) => ({
      url: `${siteUrl}${route}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
