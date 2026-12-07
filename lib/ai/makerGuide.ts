export const makerGuideSteps = [
  {
    title: "Choose a maker",
    detail: "Print on a guard you supply, or order a new printed guard. Send your guitar's exact model, year, handedness and photos. Ask for a quote and confirm they accept AI-generated artwork before ordering.",
  },
  {
    title: "Send the original artwork",
    detail: "Send final-artwork.png from your ZIP as the source image. Add the transparent PNG and reference PDF to show the placement; include the guitar mockup if you made one. Ask the maker to confirm image resolution, file format, bleed and color requirements.",
  },
  {
    title: "Approve the fit and print proof",
    detail: "Follow the maker's instructions for supplying your existing guard or checking their full-size template against your guitar. Confirm the outline, holes and artwork placement before production. Our preview PNG and PDF are visual references, not measured cutting or drilling templates.",
  },
] as const;

// Official service pages reviewed on 2026-12-02. Neither confirms acceptance of our specific AI exports.
export const pickguardMakers = [
  {
    name: "Pickguard Artist",
    route: "Print on a guard you supply",
    description: "Accepts customer artwork for printing on a pickguard you send in. You supply the physical guard.",
    url: "https://www.pickguardartist.com/pages/how-the-pickguard-artist-works",
  },
  {
    name: "Riff Wraps",
    route: "Order a new printed guard",
    description: "Accepts uploaded designs for custom guitar or bass pickguards, with a design proof and fit-check process.",
    url: "https://riffwraps.com.au/products/custom-pickguards",
  },
] as const;

export const makerGuideScope = "GuitarCanvas supplies digital designs. Contact and pay your maker separately for manufacturing and shipping.";
export const makerGuideAcceptance = "These are independent services, not GuitarCanvas partners. Their websites accept customer artwork; acceptance of your AI-generated files must be confirmed directly.";

export type MakerEnquiryDetails = { shape?: string; layout?: string };

export function buildMakerEnquiry({ shape, layout }: MakerEnquiryDetails = {}): string {
  return [
    "Hello, I'd like a custom printed pickguard using AI-generated artwork from GuitarCanvas.",
    "",
    "My guitar: [brand, exact model, year and right/left-handed]",
    "Service wanted: [print on my existing guard / make a new printed guard]",
    "Shipping destination: [country and postal code]",
    ...(shape ? [`Visual preview shape: ${shape}`] : []),
    ...(layout ? [`Visual preview pickup layout: ${layout}`] : []),
    "",
    "Can you accept AI-generated PNG artwork? I can send the original image and placement references. The preview outline and holes are illustrative, not a measured production template.",
    "",
    "Please confirm:",
    "- Do you need my existing guard, or can you supply a full-size template for me to check?",
    "- What image resolution, format, bleed and color profile do you require?",
    "- Can I approve an artwork placement proof before production?",
    "- What are the total cost, including shipping, and lead time?",
    "",
    "Thank you!",
  ].join("\n");
}

export function buildMakerGuideText(details: MakerEnquiryDetails = {}): string {
  return [
    "MAKE IT A REAL PICKGUARD",
    makerGuideScope,
    "",
    ...makerGuideSteps.flatMap((step, index) => [`${index + 1}. ${step.title}`, step.detail, ""]),
    "SERVICES TO CONTACT",
    makerGuideAcceptance,
    ...pickguardMakers.flatMap(maker => ["", `${maker.name} - ${maker.route}`, maker.description, maker.url]),
    "",
    "Service pages checked: 2026-12-02. Confirm current requirements, availability and shipping with the maker.",
    "",
    "MESSAGE TO SEND YOUR MAKER (fill in the brackets)",
    buildMakerEnquiry(details),
  ].join("\n");
}
