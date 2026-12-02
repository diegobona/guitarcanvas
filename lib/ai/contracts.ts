export const designStyleGroups = ["Your direction", "Nature", "Patterns", "Graphic", "Illustration", "Surfaces"] as const;

export const designStyles = [
  {
    id: "custom", label: "Your own direction", group: "Your direction",
    description: "Start with your own colors, motifs and mood.",
    promptHint: "Develop the customer's own visual direction without imposing a preset motif or rendering style.",
  },
  {
    id: "botanical", label: "Botanical", group: "Nature",
    description: "Flowers, leaves and delicately branching stems.",
    promptHint: "Arrange flowers, leaves and branching stems into an organic botanical composition, with natural variation in scale and open spaces between clusters.",
  },
  {
    id: "tropical", label: "Tropical foliage", group: "Nature",
    description: "Layered palms, broad leaves and lush greenery.",
    promptHint: "Build a lush tropical arrangement of broad leaves, palm fronds and layered foliage, using overlapping silhouettes and a relaxed island atmosphere.",
  },
  {
    id: "ocean", label: "Ocean & waves", group: "Nature",
    description: "Rolling surf, currents and flowing coastal shapes.",
    promptHint: "Interpret ocean currents, curling surf and seafoam as flowing coastal artwork, balancing fluid movement with calm areas of open water.",
  },
  {
    id: "wildlife", label: "Wildlife illustration", group: "Nature",
    description: "Expressive animals and their natural surroundings.",
    promptHint: "Create an original wildlife illustration with expressive animal forms and supporting habitat details, keeping the main subject readable in an irregular crop.",
  },
  {
    id: "paisley", label: "Vintage paisley", group: "Patterns",
    description: "Curving teardrops and intricate vintage ornament.",
    promptHint: "Compose a vintage paisley pattern from curved teardrop forms, small floral accents and intricate ornamental infill, with a balanced repeating rhythm.",
  },
  {
    id: "geometric", label: "Geometric", group: "Patterns",
    description: "Crisp shapes, repeating grids and clear rhythm.",
    promptHint: "Use precise geometric shapes, crisp edges, repeated modules and deliberate spacing to create a structured abstract pattern with a clear visual rhythm.",
  },
  {
    id: "psychedelic", label: "Psychedelic", group: "Patterns",
    description: "Liquid swirls, warped shapes and flowing energy.",
    promptHint: "Create a psychedelic composition of liquid swirls, undulating bands and organically distorted shapes, with flowing movement and contrasting visual frequencies.",
  },
  {
    id: "kaleidoscope", label: "Kaleidoscope", group: "Patterns",
    description: "Mirrored facets and intricate radial symmetry.",
    promptHint: "Build a kaleidoscopic pattern using mirrored facets, repeated angular fragments and radial symmetry, maintaining intricate detail without a single fragile focal point.",
  },
  {
    id: "plaid", label: "Tartan & plaid", group: "Patterns",
    description: "Woven checks and intersecting bands.",
    promptHint: "Design an original plaid using intersecting horizontal and vertical bands of varied widths, fine woven texture and orderly layered checks.",
  },
  {
    id: "camouflage", label: "Camouflage", group: "Patterns",
    description: "Layered organic patches in your chosen palette.",
    promptHint: "Create a decorative camouflage pattern from interlocking irregular patches at multiple scales, using the customer's palette rather than assuming military colors.",
  },
  {
    id: "minimal", label: "Minimal", group: "Graphic",
    description: "Simple linework and generous negative space.",
    promptHint: "Keep the artwork minimal with economical linework, a few carefully placed shapes and generous negative space; avoid decorative clutter and unnecessary texture.",
  },
  {
    id: "art-deco", label: "Art Deco", group: "Graphic",
    description: "Stepped forms, elegant fans and geometric ornament.",
    promptHint: "Use Art Deco geometry with stepped forms, fan shapes, restrained symmetry and elegant parallel lines, without defaulting to metallic gold unless requested.",
  },
  {
    id: "retro-space-age", label: "Retro space-age", group: "Graphic",
    description: "Atomic starbursts, orbit lines and playful retro forms.",
    promptHint: "Create retro space-age graphics with atomic starbursts, orbit lines, boomerang forms and playful mid-century spacing, keeping the treatment graphic rather than photographic.",
  },
  {
    id: "graffiti", label: "Graffiti & street art", group: "Graphic",
    description: "Spray-painted gestures, stencils and layered marks.",
    promptHint: "Combine original spray-painted gestures, stencil-like shapes, drips and layered street-art textures; use abstract marks instead of lettering unless the brief requests text.",
  },
  {
    id: "flames", label: "Hot-rod flames", group: "Graphic",
    description: "Sweeping flame tongues and pinstripe accents.",
    promptHint: "Draw sweeping hot-rod flame tongues with crisp tapered tips and fine pinstripe accents, creating directional movement across the surface without adding a vehicle.",
  },
  {
    id: "western", label: "Western ornament", group: "Graphic",
    description: "Decorative scrolls, rope details and desert motifs.",
    promptHint: "Interpret western ornament through scrolling botanical flourishes, rope-like lines and optional desert motifs, using original decorative arrangements rather than branded emblems.",
  },
  {
    id: "cosmic", label: "Cosmic & nebula", group: "Illustration",
    description: "Luminous clouds, scattered stars and deep space.",
    promptHint: "Paint a cosmic scene of luminous nebula clouds, scattered stars and layered interstellar depth, distributing interest across the canvas for flexible cropping.",
  },
  {
    id: "fantasy", label: "Fantasy creatures", group: "Illustration",
    description: "Original mythical creatures and imaginative worlds.",
    promptHint: "Create original mythical creatures and imaginative environmental details with a cohesive fantasy atmosphere; avoid recognizable characters from existing franchises.",
  },
  {
    id: "gothic", label: "Gothic & skulls", group: "Illustration",
    description: "Decorative skulls, roses and dramatic ornament.",
    promptHint: "Create decorative gothic artwork with stylized skulls, roses, thorn-like lines and dramatic ornament, emphasizing illustrative detail without gore.",
  },
  {
    id: "stained-glass", label: "Stained glass", group: "Illustration",
    description: "Luminous color panels divided by dark outlines.",
    promptHint: "Interpret the motif as stained-glass artwork with luminous colored panels, dark leading lines and carefully shaped facets, rendered as a flat printed image.",
  },
  {
    id: "japanese", label: "Japanese-inspired", group: "Illustration",
    description: "Stylized waves, blossoms and flowing ink lines.",
    promptHint: "Use Japanese-inspired decorative waves, blossoms and flowing ink-like contours, with rhythmic flat shapes and an original composition rather than a named artist's work.",
  },
  {
    id: "marble", label: "Marble & stone", group: "Surfaces",
    description: "Fine veins, mineral layers and flowing stone texture.",
    promptHint: "Create a flat artwork inspired by marble and stone, with natural mineral veins, cloudy layers and subtle variation; do not depict a three-dimensional slab.",
  },
  {
    id: "wood-grain", label: "Wood grain & burl", group: "Surfaces",
    description: "Organic grain lines, swirling knots and burl patterns.",
    promptHint: "Create a printed wood-inspired texture with flowing grain lines, swirling knots and intricate burl patterns, allowing the customer's colors to reinterpret the natural material.",
  },
  {
    id: "industrial", label: "Industrial & mechanical", group: "Surfaces",
    description: "Layered panels, rivet motifs and mechanical textures.",
    promptHint: "Create flat industrial artwork using layered panel shapes, rivet motifs, mechanical linework and worn surface textures, without depicting functional guitar hardware or real holes.",
  },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  group: (typeof designStyleGroups)[number];
  description: string;
  promptHint: string;
}>;

export type DesignStyle = (typeof designStyles)[number]["id"];
export type AiDesign = {
  id: string;
  slot: number;
  status: "pending" | "complete" | "failed";
  imageUrl?: string;
  previewUrl?: string;
  error?: string;
};
export type AiSession = {
  id: string;
  prompt: string;
  style: DesignStyle;
  designs: AiDesign[];
  revisionSourceId?: string;
  revisionPrompt?: string;
  expiresAt: number;
};
export type AiSessionResponse = {
  enabled: boolean;
  session: AiSession | null;
  message?: string;
};
export type ArtworkPlacement = { x: number; y: number; scale: number; rotation: number };
export const defaultArtworkPlacement: ArtworkPlacement = { x: 0, y: 0, scale: 1, rotation: 0 };
export type { AiPickupLayout as PickupLayout } from "./pickguardOptions";
