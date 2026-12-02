# Pickguard options research — 2026-12-02

Scope: primary-source product catalogs, used to expand GuitarCanvas's **illustrative previews**, not to certify printable cutting templates. This is a practical starting catalog, not a market-share ranking or exhaustive compatibility database. Proposed AI styles below are original prompt directions inferred from broad seller categories; they are not copies of sellers' artwork.

## Comparable products

- [Warmoth pickguards](https://warmoth.com/pickguards): separate builders for Strat, Tele, Tele Custom/Deluxe, Thinline variants, Jazzmaster and others. Several explicitly fit Warmoth bodies only. Model-family names are insufficient to guarantee fit.
- [WD Custom Pickguards](https://www.wdmusic.com/wd-custom-pickguards.html): broad guitar/bass model catalog with pickup/control modifications; its [Tele product](https://www.wdmusic.com/wd-custom-pickguard-for-1954-present-usa-or-2002-present-made-in-mexico-telecaster-details.html) names manufacturing origin and year range.
- [Pickguardian Fender catalog](https://www.pickguardian.com/product/fender-pickguards/): distinguishes model families, custom routing, mounting-hole eras and neck pockets; recommends duplicating the original guard.
- [Pickguardian Gibson catalog](https://www.pickguardian.com/product/gibson-pickguards/): distinguishes full-face and lower-half SG guards, Les Paul, Junior/Special, Explorer, Flying V and Firebird.
- [Decoboom reference guide](https://decoboom.com/pages/guitar-parts-reference-guide): separate PDFs for common families/eras, including Thinline '69/'72, SG variants and basses. Its published custom examples include three P90s on a Strat and a different Tele neck route.
- [Greasy Groove catalog](https://greasygroove.com/pickguards.html): numerous motif categories, including paisley, camouflage, tartan, flames, space, western, skulls, graffiti, industrial and animal imagery.
- [PickGuard World](https://pickguardworld.com/): graphic products include cosmic scenes, wildlife, stained glass, kaleidoscope and wood-burl appearances. This supports offering a wider creative menu, not a claim about their relative demand.

## Recommended preview compatibility matrix

These are **product recommendations** synthesized from the catalogs above. A custom route is not necessarily an original factory configuration. H = humbucker; S = single coil; conventional multi-pickup abbreviations below run bridge → neck. Wide Range humbuckers, ordinary humbuckers, Jazzmaster pickups and soapbar P90s must retain distinct silhouettes.

| Preview family | Useful configurations | Geometry rule |
| --- | --- | --- |
| Strat-style | SSS, HSS, HSH, HH, bridge H, dual P90 | Three positions; render only selected apertures. |
| Tele-style | Standard neck S, neck HB, mini-HB, P90, Filter'Tron-style, Esquire/no neck pickup | Standard bridge pickup is outside the guard. |
| Tele Custom-style | Wide Range neck HB; standard neck HB | Tele bridge remains outside guard. |
| Tele Deluxe-style | Dual Wide Range; standard HH | Large guard surrounding both pickups. |
| Thinline '69-style | Standard Tele neck S; neck HB | Separate shape from '72; bridge outside guard. |
| Thinline '72-style | Dual Wide Range; standard HH | Two apertures; preserve f-hole clearance. |
| Jazzmaster-style | Dual Jazzmaster, HH, dual P90 | Do not call Jazzmaster pickups P90s. |
| Jaguar-style | SS; HH | Different outline and control plates from Jazzmaster. |
| Mustang-style | SS; HH custom | Keep its own outline and switch area. |
| Duo-Sonic-style | SS; HS custom | Separate from Mustang despite similar pickup choices. |
| SG full-face / batwing | HH; dual P90 custom | Large guard can surround the pickups. |
| SG small / '61-style | Small guard beside HH hardware | No two floating HB holes in the artwork. |
| Les Paul-style | HB-adjacent small guard; P90-adjacent variant | Use edge clearances, not two enclosed HB apertures. |
| ES-335-style | Small guard beside dual HB hardware | Pickups remain outside the artwork area. |
| Precision Bass-style | Split-coil P; PJ instrument context | P opening on guard; typical bridge J sits outside it. |
| Jazz Bass-style | J neck opening / JJ instrument context | Typical bridge pickup is outside the guard. |
| Mustang Bass-style | Mustang split coil; PJ variant | PJ has a different guard; do not reuse guitar Mustang. |

Routing support is principally from [Pickguardian's Fender options](https://www.pickguardian.com/product/fender-pickguards/) and [Gibson options](https://www.pickguardian.com/product/gibson-pickguards/), with family distinctions from [Decoboom's templates](https://decoboom.com/pages/guitar-parts-reference-guide). HSH/bridge-H and some paired custom choices are implementation proposals formed from individual pickup routes, not claims that every seller lists every combination.

For an initial release, implementing the first 15–16 well-defined families is better than adding names with unchanged geometry. Duo-Sonic and Mustang Bass can follow if their distinct outlines are not ready.

## Twenty-four artwork directions

Keep “Custom idea” in addition to these presets. Each should contribute a distinct prompt, retain the user's colors/motif, and generate original artwork.

| Group | Presets |
| --- | --- |
| Nature | Botanical / floral; tropical foliage; ocean / waves; wildlife illustration |
| Pattern | Vintage paisley; geometric; psychedelic swirls; kaleidoscope; tartan / plaid; camouflage |
| Graphic | Minimal linework; Art Deco geometry; retro space-age; graffiti / street art; hot-rod flames; western ornament |
| Illustrative | Cosmic / nebula; fantasy creatures; gothic / skulls; stained glass; Japanese-inspired waves / blossoms |
| Surface-inspired | Marble / stone; wood grain / burl; industrial / mechanical |

Category evidence: [Greasy Groove](https://greasygroove.com/pickguards.html) supports the pattern, flame, space, animal, western, skull, graffiti and industrial families; [PickGuard World](https://pickguardworld.com/) supports stained-glass, cosmic, fantasy, kaleidoscope and burl examples. [Decoboom's Strat collection](https://decoboom.com/collections/stratocaster-pickguards-engraved-and-painted-originals) supplies examples of restrained line, stripe, dot and retro graphic treatment. Marble and Japanese-inspired waves/blossoms are editorial additions for creative breadth; the latter also preserves an existing GuitarCanvas option. Do not reuse named artists, product titles, logos or exact compositions.

## Implementation consequences

1. Group style choices for scanning; do not make one opaque 25-item list the only discovery mechanism.
2. Change pickup options when the shape changes. Normalize a stale incompatible selection to that family's default, including restored browser state and server validation.
3. The selected shape must change the outline; the selected layout must change correct holes/notches. Distinguish instrument pickup arrangement from apertures inside the guard.
4. Keep the label “Visual preview.” New outlines are illustrative, not model-specific dimensions. Year, manufacturer, handedness, screw positions, pickup spacing and control clearances still matter for a physical template.
5. Reuse one generated artwork across shape/layout changes; those changes should require local compositing, not another AI call.
6. Materials such as pearloid, metal and tortoiseshell can inspire a printed appearance, but a generated image does not produce those actual materials.

## Source-access note

Warmoth's catalog was readable in indexed primary-source search results; its individual builder pages failed direct retrieval during this research. No fine-grained Warmoth builder options are asserted from those failed requests. WD, Pickguardian, Decoboom and graphic-seller information above came from their own pages/search excerpts. No third-party reviews were needed.
