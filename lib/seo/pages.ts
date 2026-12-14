export const pickguardCategories = {
  Strat: {
    slug: "strat-pickguard-designer",
    label: "Strat Pickguard",
    guitar: "Strat",
  },
  Tele: {
    slug: "telecaster-pickguard-designer",
    label: "Telecaster Pickguard",
    guitar: "Telecaster",
  },
} as const;

export type PickguardFamily = keyof typeof pickguardCategories;

export function studioReturnPath(value: unknown): string {
  for (const { slug } of Object.values(pickguardCategories)) {
    const path = `/${slug}`;
    if (value === path || value === `${path}/`) return `${path}/`;
  }
  return "/";
}

type SeoLandingPage = {
  slug: string;
  title: string;
  description: string;
  keywords: string[];
} & (
  { family: PickguardFamily }
  | { family?: undefined; heading: string; intro: string; bullets: string[]; toolHref: string }
);

export const seoLandingPages: SeoLandingPage[] = [
  {
    slug: pickguardCategories.Strat.slug,
    family: "Strat",
    title: pickguardCategories.Strat.label,
    description:
      "Design a custom Strat pickguard. Choose a pickup layout, preview it on a Strat or your own guitar photo, and download your artwork.",
    keywords: [
      "strat pickguard designer",
      "strat guitar pickguards",
      "custom guitar pickguards strat",
    ],
  },
  {
    slug: pickguardCategories.Tele.slug,
    family: "Tele",
    title: pickguardCategories.Tele.label,
    description:
      "Design a custom Telecaster pickguard. Explore Tele, Custom, Deluxe and Thinline shapes, preview your artwork, and download design files.",
    keywords: [
      "telecaster pickguard designer",
      "telecaster guitar pickguard",
      "guitar pickguard telecaster",
    ],
  },
  {
    slug: "custom-guitar-pickguard-designer",
    title: "Custom Guitar Pickguard Designer",
    description:
      "Create custom guitar pickguard mockups in your browser. Upload a guitar photo, preview pickguard art, and export design references.",
    heading: "Custom Guitar Pickguard Designer",
    intro:
      "GuitarCanvas helps players, builders, and small shops test custom pickguard ideas on a real guitar photo before committing to a design.",
    bullets: [
      "Preview a custom pickguard shape or artwork on your own guitar image.",
      "Use the mockup as a design reference for color, scale, and placement.",
      "Save a mockup or print reference to share with your designer.",
    ],
    keywords: [
      "custom guitar pickguard designer",
      "custom guitar pickguards",
      "custom made guitar pickguards",
    ],
    toolHref: "/pickguard-visualizer/?intent=custom",
  },
];

export function getSeoLandingPage(slug: string) {
  return seoLandingPages.find((page) => page.slug === slug) ?? null;
}
