# Prompt-first paid AI design implementation plan

> **For agentic workers:** Use subagent-driven-development for the isolated server, offer copy and style tasks; integrate and review before deployment.

**Goal:** Make the editable AI prompt the permanent primary action and require a paid design pack before image generation, while sales remain closed.

**Architecture:** The studio keeps an editable prompt above its generate action for new and returning visitors. Generate opens an accessible $19 design-pack dialog with clear coming-soon status. Server write routes fail closed until verified payment access is implemented; legacy sessions and files remain readable.

**Tech Stack:** Next.js static export, React, CSS modules, Cloudflare Pages Functions, D1, R2, Node test runner.

## Acceptance requirements

- Prompt visible and editable without opening a disclosure, including when previous designs exist.
- Prompt area precedes preview on mobile. Position/rotation are labelled as placement and collapsed below the preview.
- Generate opens a purchase explanation with the planned one-time $19 price, three designs, one AI revision and digital downloads. Sales are explicitly not open; no checkout or payment call.
- Closing the dialog retains the typed prompt; keyboard Escape and focus return work.
- No free-beta/trial AI calls to action remain on current public pages. The ordinary non-AI preview remains free.
- POST session/generate/revise cannot bypass the UI to call the provider; existing session/artwork reads and download remain available until expiry.
- Prompt refresh/recovery must not overwrite a newly edited prompt with an old session prompt.

## Tasks

- [x] Studio: update components/ai/AiDesignStudio.tsx to permanent prompt composer, purchase dialog and secondary placement controls.
- [x] Styles: update components/ai/ai-studio.module.css to prompt-first responsive ordering and bounded accessible dialog.
- [x] Server: deny unauthenticated generation in lib/ai/server.ts and functions/api/ai/[[path]].ts as appropriate; keep read endpoints. Set launch-closed production configuration.
- [x] Regression tests: tests/ai-server.test.ts exercises closed writes regardless of flags/cookies and preservation of old reads without upstream generation.
- [x] Copy: align app/design-pack, app/ai-design metadata and components/StudioPage.tsx with paid AI / sales closed.
- [x] Review requirements, code quality and draft preservation; run npm test, npm run lint and npm run build.
- [x] Verify Edge desktop/mobile prompt, modal keyboard/dismissal, existing artwork and export; use local fixtures for old-session checks, no real image-generation spend.
- [ ] Commit/push the authorized deployment; verify production UI plus blocked generation routes and close task tabs.

## Explicitly deferred

The requirements and code review passed. Runtime checks in Edge confirmed desktop/mobile prompt visibility, modal Escape/focus return, draft persistence after reload and navigation, legacy previews, and absence of a checkout link. All 135 tests, ESLint, production build and diff checks passed.

Payment collection, verified purchase entitlements, credit accounting, opening sales, and physical manufacturing are not part of this change. A checkout link alone will never unlock server generation.
