# Pickguard delivery research — 2026-12-02

Research notes and recommended product scope. This document does not mean these capabilities have been implemented or deployed.

## Observed first-party workflows

- Warmoth: select a model and hardware options; full-size PDF patterns help customers check compatibility before purchasing a physical pickguard. Instructions say not to use Fit to Page and warn that similar-looking models can differ. Source: https://warmoth.com/pg-strat (search-indexed first-party page; direct fetch returned 403).
- PickGuard World: choose model, pickup layout, finish or uploaded artwork, preview, then order a printed/cut physical guard. Its current homepage explicitly says photos cannot be used for fitment; unusual models require a scanned paper trace. Source: https://pickguardworld.com/ (directly retrieved).
- Pickguard Artist: customers supply their own physical guard for printing; customers can supply ready-to-print art or pay an additional design fee. The stated additional design fee is $45, separate from printing. Source: https://www.pickguardartist.com/pages/how-the-pickguard-artist-works (directly retrieved).
- WD Music: noncatalog shapes require a carefully drawn paper tracing including openings and screw holes, mailed with an order form. Source: https://www.wdmusic.com/pickguards-custom-pickguard-order-instructions.html (directly retrieved).
- Greasy Groove: sells physical pickguards, provides downloadable PDFs for fit checking, and describes separately quoted graphic design/drafting/approval work. Sources: https://greasygroove.com/pickguards.html and https://greasygroove.com/custom-shop (search-indexed first-party pages; direct fetch returned 403).

These are representative examples, not market-share data. They support separating appearance design from physical fit verification. They do not establish a $19 digital-only package as a proven mainstream business model.

## Recommended GuitarCanvas scope

Preserve the user's constraints: phone photography, no physical fulfillment, design package displayed at $19, sales closed.

1. Select guitar model and pickup layout; collect exact variant/year where relevant.
2. Choose a finish or artwork; optionally upload a straight-on phone photo to preview appearance. Do not require removing the guard or measuring holes for a visual preview.
3. Offer the design package as custom artwork work: three initial directions, choose one, one revision, one final standalone high-resolution artwork file, an on-guitar mockup, and a design/reference PDF.
4. Production suppliers must confirm their own dimensions, template, bleed, color, file and material requirements. Do not describe generic artwork or a full-guitar screenshot as a universally production-ready file.
5. Offer a 1:1 fit-check PDF only when an appropriate dimensioned template has been validated and the export implemented. Such a PDF is an auxiliary fit-check tool, not the principal paid deliverable.
6. Do not promise precision hole reconstruction from a phone photograph. Phone photo calibration may be explored later, with separate validation; it is not demonstrated by the representative workflows above.

## Current implementation audit

- The $19 page advertises design directions, one revision, final art, mockup and placement notes; ordering defaults to closed.
- The brief form currently downloads a TXT file. It does not run a design/revision/delivery service.
- Existing PDF export scales the whole preview canvas onto A4 and labels it visual reference, not a CNC-ready template.
- Existing PNG/SVG exports also represent the composed preview. They are not isolated final artwork or verified cutting paths.
- No phone measurement calibration, editable real-world hole geometry, or 1:1 tiled PDF export is implemented.

No public website content or sales settings were changed during this research.
