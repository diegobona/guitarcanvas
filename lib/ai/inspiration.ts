import type { DesignStyle } from "./contracts";
import type { AiPreviewShape } from "./pickguardOptions";
import { pickguardCategories } from "../seo/pages";

export type Inspiration = { shape: AiPreviewShape; title: string; family: string; artId: number; color: string; style: DesignStyle; prompt: string };

function studySlug(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function getInspirationHref(item: Inspiration) {
  if (item.family === "Strat" || item.family === "Tele") return `/${pickguardCategories[item.family].slug}/`;
  return `/pickguard-visualizer/?shape=${encodeURIComponent(item.shape)}&study=${encodeURIComponent(studySlug(item.title))}`;
}

export function getInspirationAnchorText(item: Inspiration, shapeLabel: string) {
  const shapeText = /guard/i.test(shapeLabel) ? shapeLabel : `${shapeLabel} pickguard`;
  return `${shapeText} — ${item.title}`;
}
export const inspirations: Inspiration[] = [
  { shape: "strat", title: "Pacific blue", family: "Strat", artId: 24645, color: "#dbe6e8", style: "japanese", prompt: "An original Japanese woodblock-inspired ocean pattern, curling indigo waves and ivory seafoam, warm parchment sky, strong flowing lines and open space." },
  { shape: "tele", title: "Midnight garden", family: "Tele", artId: 149052, color: "#e5e5d9", style: "botanical", prompt: "An intricate midnight-blue botanical pattern with small birds, red berries, curling stems and cream flowers. Rich vintage textile detail, balanced across the whole design." },
  { shape: "jazzmaster", title: "Electric color", family: "Offset", artId: 8991, color: "#efe1d3", style: "geometric", prompt: "Expressive abstract shapes in vermilion, electric blue, ochre and cream, energetic black brush marks, playful movement and layered color." },
  { shape: "les-paul", title: "Velvet bloom", family: "SG / Les Paul / ES", artId: 16617, color: "#e9d8d0", style: "botanical", prompt: "Lush painterly chrysanthemums in warm rose, ivory and golden ochre, deep olive background, rich oil-paint texture and a romantic vintage mood." },
  { shape: "p-bass", title: "Water garden", family: "Bass", artId: 16568, color: "#dce4dd", style: "botanical", prompt: "An impressionist water garden with floating lily pads, soft lavender reflections and deep green water. Loose visible brushstrokes and a tranquil atmosphere." },
  { shape: "sg-full", title: "Modern rhythm", family: "SG / Les Paul / ES", artId: 109819, color: "#e8e3d6", style: "geometric", prompt: "A minimal modernist composition of thick black lines, ivory negative space and small blocks of red, yellow and blue. Crisp geometry and an asymmetrical rhythm." },
  { shape: "jaguar", title: "Iris after rain", family: "Offset", artId: 4887, color: "#dfdfe9", style: "botanical", prompt: "Violet irises rising through a loose field of emerald and sage brushstrokes, painterly texture, soft afternoon light, elegant botanical movement." },
  { shape: "j-bass", title: "Peacock grove", family: "Bass", artId: 103918, color: "#e4dfcf", style: "botanical", prompt: "An ornate vintage tapestry pattern of stylized peacocks, intertwining leaves and flowers in deep moss green, russet and antique gold." },
  { shape: "mustang", title: "Golden petals", family: "Offset", artId: 72845, color: "#ede1cd", style: "japanese", prompt: "Delicate Japanese-inspired chrysanthemum petals and slender leaves on warm parchment, restrained black ink outlines, ochre accents and generous breathing room." },
  { shape: "tele-custom", title: "Wild current", family: "Tele", artId: 8987, color: "#e6dbd6", style: "psychedelic", prompt: "A lively abstract composition of emerald green, cobalt, warm red and golden yellow, fluid brushstrokes and interlocking organic shapes." },
  { shape: "tele-deluxe", title: "Indigo tide", family: "Tele", artId: 24645, color: "#d8e1e7", style: "ocean", prompt: "Bold indigo ocean waves, graphic ivory foam and a warm sand background. An original all-over wave composition that feels vintage and energetic." },
  { shape: "tele-thinline-69", title: "Birdsong", family: "Tele", artId: 149052, color: "#e8ddcf", style: "botanical", prompt: "Small songbirds among red berries and intricate cream blossoms, midnight-blue background, vintage botanical ornament with flowing stems." },
  { shape: "tele-thinline-72", title: "Lily haze", family: "Tele", artId: 16568, color: "#dce4e0", style: "botanical", prompt: "Dreamy lily pads and scattered blossoms on teal water, lavender reflections, painterly edges and quiet impressionist texture." },
  { shape: "sg-small", title: "Feather study", family: "SG / Les Paul / ES", artId: 44559, color: "#e5e0d2", style: "wildlife", prompt: "A finely detailed peacock feather study in muted teal, bronze and ink, natural curved lines and a warm ivory background." },
  { shape: "es-335", title: "Rosewood bouquet", family: "SG / Les Paul / ES", artId: 16617, color: "#e5d8cf", style: "botanical", prompt: "A warm vintage floral composition with dusky pink and cream chrysanthemums against deep olive, expressive painterly texture and rich autumn colors." },
];
