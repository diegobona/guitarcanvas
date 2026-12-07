# Homepage inspiration gallery

Released: 2026-12-03. Deployment: https://2c183ac4.guitarcanvas-6et.pages.dev

## Coverage and interaction

15 examples cover every currently supported designer shape: Strat; Tele, Tele Custom, Tele Deluxe, Tele Thinline 69/72; Jazzmaster, Jaguar, Mustang; SG full/small; Les Paul, ES-335; Precision Bass and Jazz Bass. Family filters narrow the gallery. Each example fills the existing prompt, style, shape and default pickup layout, then scrolls/focuses the prompt. This does not generate or purchase anything. Actions are disabled during generation, export or uploads.

## References and provenance

Shape families were checked against https://www.wdmusic.com/wd-custom-pickguards.html and https://decoboom.com/pages/guitar-parts-reference-guide . These are category references, not copied product images.

11 Art Institute of Chicago public-domain artworks provide the image sources. Every selected record was verified through the museum API as is_public_domain=true. Full artwork titles, authors, source pages and IIIF image URLs are recorded in lib/ai/inspiration-sources.json and linked in the page's Artwork credits disclosure. API documentation: https://api.artic.edu/docs/ . The pictures are illustrative public-domain-art mockups, not customer orders, AI generation results, or measured production templates. The interface states this explicitly.

scripts/build-inspiration-gallery.ts renders the same independently drawn illustrative outlines and default pickup openings used by the designer. The Strawberry Thief textile photograph is cropped to the fabric to exclude the museum's gray mount. Images are locally hosted WebP, 640x760, lazy loaded with explicit dimensions; 15 files total approximately 918 KB. No third-party image requests occur when visitors browse the gallery.

## Verification

Build and lint passed. Shape/style IDs and asset coverage verified. Rendered contact sheet inspected and textile crop corrected. Production HTTP checks confirmed the homepage section, 15 actions, credits, and all 15 image assets (HTTP 200). Report: build/gallery/production-check.json.

Edge visual/interaction checks were attempted but blocked by GetCursorPos access denied from the desktop integration. The rendered asset contact sheet was inspected locally; responsive browser layout and live filter/prefill interactions remain unverified. No alternate browser was used.
