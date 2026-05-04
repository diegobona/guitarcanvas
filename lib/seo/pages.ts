export type SeoLandingPage = {
  slug: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  bullets: string[];
  keywords: string[];
  toolHref: string;
};

export const seoLandingPages: SeoLandingPage[] = [
  {
    slug: "strat-pickguard-designer",
    title: "Strat Pickguard Designer",
    description:
      "Design Strat pickguard mockups online. Upload your Stratocaster-style guitar photo, preview a custom pickguard, and export visual references.",
    heading: "Strat Pickguard Designer",
    intro:
      "Use GuitarCanvas to preview a custom Strat pickguard on your own guitar photo before you order material, print a reference, or compare design ideas.",
    bullets: [
      "Upload a Stratocaster-style guitar photo and align a pickguard image on top.",
      "Preview tortoise, pearloid, paisley, floral, and other custom pickguard looks.",
      "Export visual mockups and print references for discussion with a maker or shop.",
    ],
    keywords: [
      "strat pickguard designer",
      "strat guitar pickguards",
      "custom guitar pickguards strat",
    ],
    toolHref: "/pickguard-visualizer/?intent=strat",
  },
  {
    slug: "telecaster-pickguard-designer",
    title: "Telecaster Pickguard Designer",
    description:
      "Preview Telecaster pickguard ideas online with GuitarCanvas. Upload a guitar photo, place a custom pickguard image, and export mockups.",
    heading: "Telecaster Pickguard Designer",
    intro:
      "Try Telecaster pickguard ideas in context so you can compare color, material, and artwork choices on a real guitar photo.",
    bullets: [
      "Use a Telecaster-style guitar photo as the visual base.",
      "Compare custom pickguard artwork without editing software.",
      "Create visual mockups that help communicate the design direction.",
    ],
    keywords: [
      "telecaster pickguard designer",
      "telecaster guitar pickguard",
      "guitar pickguard telecaster",
    ],
    toolHref: "/pickguard-visualizer/?intent=telecaster",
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
      "Export current-version visual references while CNC-ready templates are still in progress.",
    ],
    keywords: [
      "custom guitar pickguard designer",
      "custom guitar pickguards",
      "custom made guitar pickguards",
    ],
    toolHref: "/pickguard-visualizer/?intent=custom",
  },
  {
    slug: "guitar-pickguard-visualizer",
    title: "Guitar Pickguard Visualizer",
    description:
      "Visualize guitar pickguards online. Upload a guitar photo, try a pickguard image, adjust scale and rotation, and export a mockup.",
    heading: "Guitar Pickguard Visualizer",
    intro:
      "Use the visualizer to see how a pickguard design looks on a guitar before you print, cut, order, or share the idea.",
    bullets: [
      "Works with standalone pickguard images or guitar photos that include a pickguard.",
      "Adjust pickguard scale, rotation, and virtual string guides in the editor.",
      "Export mockups and preview files from the current editor layout.",
    ],
    keywords: [
      "guitar pickguard visualizer",
      "AI guitar pickguard visualizer",
      "custom pickguard mockup",
    ],
    toolHref: "/pickguard-visualizer/?intent=visualizer",
  },
];

export function getSeoLandingPage(slug: string) {
  return seoLandingPages.find((page) => page.slug === slug) ?? null;
}
