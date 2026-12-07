# AI pickguard studio

The existing static Next.js site remains on Cloudflare Pages. Pages Functions under `functions/api/ai` provide the server-side image API. Paid AI generation uses the separate `/api/payments` backend described below. The AI designer homepage and live Stripe checkout are published as of 2026-12-03. Production sales and paid generation are enabled; a real charged payment followed by six-image generation and downloads still needs end-to-end verification.

The homepage opens directly in the AI designer. Main navigation contains AI design (home) and Design pack; Free preview is hidden from navigation. The previous `/ai-design/` URL remains a compatible alias with a homepage canonical. The original finish visualizer remains available at `/pickguard-visualizer/` for existing links and guides.

## Paid generation

`functions/api/payments/[[path]].ts` serves the guest Checkout, payment verification, paid image ledger and private artwork endpoints. The product is USD 9.90 once for 6 successful AI images. Each click generates exactly one image and uses one credit on success, including the first click after purchase. Users can change the prompt or style between generations, or explicitly refine a selected design. No automatic batch is started. Failures release reservations. Changing shape, layout or placement and downloading existing artwork use no image credit.

The provider is the approved AiBodyEditor gateway at `https://api.tu-zi.com/v1beta/models/nano-banana-2:generateContent`, with 4K output and no automatic paid retries. Each request sends the prompt/style and optional artwork reference; refinement sends an owned previous result. Guitar mockup photos stay in the browser.

The homepage form creates a guest using a random persistent HttpOnly, SameSite=Lax cookie (Secure on HTTPS, scoped to `/api/payments`). Only its SHA-256 digest is stored, namespaced by Stripe live/test mode. No Google account, password, email recovery, or cross-device recovery is included. The cookie lasts one year and renews on status checks; clearing it loses access. The UI explains this before purchase. Keep the local `build/local-ai/payment-state` directory when restarting the development server: it contains local orders and generated files, including real purchases made on localhost.

Checkout uses the server-configured price, expected merchant account, quantity and USD 990 total. Both the return endpoint and signature-verified webhook retrieve the Checkout Session from Stripe and validate order, amount, price, quantity and mode. A browser's paid flag or redirect URL grants nothing. The same order can be fulfilled once, including concurrent webhook/return attempts. Signed `checkout.session.completed` and `checkout.session.async_payment_succeeded` events fulfill only `payment_status=paid`; failed/expired events do not undo already-paid orders.

D1 reserves each image atomically against all paid credits; a unique pending-image index prevents concurrent generation per guest. Successful results are stored privately in R2 before settling the credit. A five-minute stale reservation is released with a fencing check that discards late results. Paid previews, originals and refinements always check the owning cookie. The browser shows remaining images and saved designs; selecting a design updates the main pickguard preview and existing PNG/PDF/ZIP exports.

The old `/api/ai/session`, `/generate`, and `/revise` write routes remain closed with HTTP 402. Previous session-owned files remain readable until their legacy expiry. Paid access uses separate tables and endpoints and does not inherit the old trial's 24-hour lifetime. No automatic image deletion policy is installed.

## Configuration

Public sales require `PAYMENTS_ENABLED=true`, `AI_ENABLED=true`, a positive `AI_DAILY_IMAGE_LIMIT`, D1/R2, the image API key, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_ACCOUNT_ID`, `STRIPE_EXPECT_LIVE`, and `STRIPE_WEBHOOK_SECRET`. Stripe secrets must never be public frontend variables. The old static checkout URL and manual business email do not authorize AI generation; the design-pack page directs customers to the designer's server-created checkout.

The current user-authorized integration uses **live Stripe**, not a sandbox. `.dev.vars` holds the existing live key and live price. `npm run stripe:setup` verifies the expected account and idempotently creates/reuses the USD 9.90 price. See `docs/research/2026-12-03-stripe-readiness.md` for IDs and verification status.

`npm run dev:ai` runs the same payment handler under Miniflare, with persistent local D1/R2. Localhost verifies Checkout on return and reconciles pending orders against Stripe every 30 seconds, so a closed checkout tab does not lose fulfillment. This polling capability exists only in the loopback development runner, not in the public Pages route. It lets local live payment testing proceed without a public webhook or Stripe CLI permissions. The local runner can also receive signed events at `/api/payments/webhook` if a valid local forwarding secret is configured.

Migration `0002_paid_designs.sql`, the live merchant/price/key and the signed event destination at `https://guitarcanvas.net/api/payments/webhook` are configured. The production destination is enabled. Production payment/AI flags are enabled with a 100-attempt daily cap; preview remains disabled. Local forwarding secrets cannot be reused for the deployed destination. The 2026-12-03 release was verified from the public homepage to a live $9.90 Checkout; a real Stripe expiry notification successfully updated its unpaid verification order. No payment was submitted by the agent.

## Development and deployment

### Refund reconciliation (2026-12-03)

Migration `0003_payment_refunds.sql` attributes usage to individual purchases and records the canonical Stripe refund amount. Signed `charge.refunded`, `refund.created`, `refund.updated` and `refund.failed` events trigger a fresh Stripe lookup. Successful and pending refunds reduce that pack's allowance proportionally (remaining integer allowance rounds down); failed or canceled refunds release the hold. A full refund removes the pack's unused allowance. Existing artwork remains available, and old usage never reduces credits from a later purchase. Duplicate or out-of-order payment events cannot restore a refunded pack. Before spending a credit, the API rechecks active purchases against Stripe, so missed refunds cannot keep funding new images. Pending images invalidated by a refund are fenced off.

The client refreshes a guest balance every 15 seconds while visible and on window focus. Existing tabs need one reload to receive this client update. The production refund repair was verified in Edge: zero remaining credits, four retained designs, and download controls visible. Fifteen payment/refund regression tests pass. Release: `https://7e15465e.guitarcanvas-6et.pages.dev`.

### Requested Google login — pending configuration

Google sign-in is required before new purchases and paid generation. `GOOGLE_AUTH_ENABLED=true` enables the server-side gate. Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as encrypted Pages secrets, with the exact authorized redirect URI `https://guitarcanvas.net/api/auth/google/callback` (local testing: `http://127.0.0.1:4317/api/auth/google/callback`). Use a Google OAuth Web application client. English double quotes in `.dev.vars` are valid.

OAuth uses an HttpOnly state cookie, single-use database state, PKCE, nonce and verified RS256 Google ID tokens. The stable Google `sub` identifies the account; email is only displayed. Hashed 30-day session tokens are stored server-side. Orders and images use the account's persistent ledger owner; no browser-supplied identity or credit value is trusted. Sign-out revokes the current session. Refund reconciliation and one-successful-image-per-credit rules remain unchanged.

The user explicitly declined migration of their four old guest images on 2026-12-03. Old guest records are not deleted or reassigned; guest cookies cannot authorize paid access when Google login is enabled. New Google accounts begin with no purchased credits.

### Local owner testing

Run `npm run dev:ai` with the shared image gateway key in the project's ignored `.dev.vars` as `OPENAI_API_KEY`. Open `http://127.0.0.1:4317/` in Edge. On Windows the local server verifies that the process connecting from the browser runs under the same Windows account as the server. The separate owner-only **本地免费生成** button generates one original from the current prompt, style and optional artwork reference. The result appears above the sample files, cropped to the selected shape and pickup openings. Change either selector to redraw the same artwork, or place it on a guitar photo. The preview has direct **下载完整设计包 ZIP**, **下载 PDF**, transparent pickguard PNG and original-file downloads. The PDF shows the current artwork and guard on two A4 pages; adding a guitar photo adds a third mockup page and a JPG to the ZIP. These downloads use the current shape, pickup layout and placement, with the prompt and style captured when the artwork was generated. Export errors appear next to the download controls. **打开已有原图** opens a previously downloaded image for preview and the same PDF/ZIP export flow, without another AI request. Each generation uses the API account's normal image generation quota; exports do not call AI.

When the operating system cannot confirm the browser's account, the page explains how to authorize it with the private `.guitarcanvas/local-ai/open.html` launcher in the server owner's profile. Restarting the server rotates authorization. The test listener binds only to IPv4 loopback. All local generation routes belong to the development launcher; the public Pages Functions retain their purchase requirement.

The Cloudflare Pages dashboard **must use `npm run build` as its build command**, with the repository root as the root directory and `out` as the build output directory. Do not use `npx next build` directly: the package build script first runs `npm run cf:types` to generate the ignored `worker-configuration.d.ts` / `CloudflareEnv` declarations required on a clean build runner.

Production configuration for the existing `guitarcanvas` Pages project:

- Production branch: `main`; Next.js remains a static export in `out`.
- Pages Functions are built from `functions/api/ai` and `functions/api/payments` alongside the static site.
- `wrangler.jsonc` sets compatibility date `2026-12-02`, `nodejs_compat`, the `AI_DB` D1 database and private `AI_IMAGES` R2 bucket.
- Public runtime settings: `AI_ENABLED=false`, `AI_DAILY_IMAGE_LIMIT=0`, `OPENAI_BASE_URL=https://api.tu-zi.com/v1`. These provide defense in depth in addition to the server's purchase gate. The API key and session secret remain server secrets described above.
- Preview deployments disable AI generation and payment collection and have no production D1/R2 bindings. Production accepts live $9.90 purchases for six image credits.

### Fast image previews

The browser requests `?preview=1` for screen rendering instead of loading the 4K original into every card. Pages calls the private `guitarcanvas-image-preview` Worker through `AI_PREVIEW`; its Images binding resizes to at most 1200 pixels and JPEG quality 82. The optimized derivative is saved next to the original in private R2, including for designs created before this change. No AI generation is used for resizing. Both original and preview requests check session ownership; browser-only caching varies by cookie and expires no later than the session. Optimizer failures fall back to the original without caching that fallback.

Screen guards use 800×1000 WebP, thumbnails use 240×300 WebP (Strat dimensions). Export reloads the original on demand, retaining its resolution and the 1600×2000 transparent guard PNG. Promise and bounded crop caches avoid repeated downloads and PNG encoding during adjustments.

Deploy `npm run deploy:preview-worker` before the Pages release that adds its service binding. The helper has `workers_dev=false`, `preview_urls=false`, and no routes; it accepts image bytes only and exposes no public image endpoint. `npm run cf:types` generates both independent environment interfaces.

1. `npm ci`
2. Configure local `.dev.vars`.
3. `npx wrangler d1 migrations apply guitarcanvas-ai --local`
4. `npm run build`
5. `npm run preview` (Cloudflare Pages local runtime). `next dev` alone does not serve the Pages Functions.
6. `npm test` and `npm run lint`.

The Git-connected production project builds from main. Apply migrations to the verified `guitarcanvas-ai` database before releasing backend changes. `npm run deploy` also deploys the built output to the existing GuitarCanvas Pages project.

## Download package

`final-artwork.png`, `pickguard-visual.png`, optional `guitar-mockup.jpg`, `design-reference.pdf`, and UTF-8 `README.txt` are generated locally and bundled into one ZIP. The source artwork is independent of the guitar photograph. The PDF is a page-fit design reference, never a 1:1 fit or drilling guide.

### From a design to a physical pickguard

The designer and design-pack page share a compact, expandable **Make it a real pickguard** guide. It sits after sample files before generation, and immediately after the local result's download controls afterward. It explains two routes (printing a customer-supplied guard or making a new one), which files to send, and the maker's fit and artwork approval steps. The enquiry message includes the currently selected visual shape and pickup layout; copying it never sends a message. Clipboard failures expose and select the text for manual copying.

`lib/ai/makerGuide.ts` supplies the guide, enquiry text and README instructions so the downloaded ZIP retains the maker links and next steps offline. Official pages reviewed on 2026-12-02: [Pickguard Artist](https://www.pickguardartist.com/pages/how-the-pickguard-artist-works) accepts customer-provided artwork and a physical guard for printing; [Riff Wraps](https://riffwraps.com.au/products/custom-pickguards) accepts uploaded designs for new custom guards and describes proof and template checks. Neither page explicitly guarantees acceptance of AI-generated artwork or GuitarCanvas exports. The UI requires direct confirmation and identifies them as independent services, with manufacturing and shipping arranged and paid separately. No orders, partner relationship, physical fulfillment or measured templates are implied.


### Google release verification (2026-12-03)

Deployment `9e54d592.guitarcanvas-6et.pages.dev`: build and lint passed; all 166 tests passed, including Google token/state/session checks and the 15 payment/refund tests. Production status reports payments enabled, live mode, and Google authentication required. Edge verified the Google account chooser. Google then required the owner's passkey verification; the task-created tab was closed. The owner must sign in from https://guitarcanvas.net/ to finish verification of the live callback and account-bound checkout. No new real payment or AI generation was made during this check.


### Header account menu (2026-12-03)

The shared site header displays a Google sign-in entry or the signed-in account email/initial. The dropdown contains the full email and Sign out, supports Escape, focus dismissal and outside clicks, and fits mobile screens. The duplicate account/exit row was removed from the generation form. `/api/auth/status` returns only the public account email with no-store caching; sign-out revokes the current session and reloads the page. Build/lint and six auth tests passed. Production Edge verification observed the real signed-in account, opened the menu, confirmed the Sign out entry, inspected desktop and 390px mobile layouts, and verified Escape dismissal. The existing user session was left signed in; logout invalidation was verified in isolated tests. Temporary viewport was reset and the task tab closed.


### Navigation and sales-copy cleanup (2026-12-03)

Removed the duplicate Design pack header link; sample-file and legacy visualizer links lead to the home designer/sample section. The old /design-pack/ URL remains usable but has no primary navigation entry. Removed obsolete Coming soon/sales-not-open copy from customer surfaces and legacy API errors. Temporary checkout outages are described as unavailable rather than prelaunch. The legacy design-pack CTA is static, so a slow status request cannot flash obsolete presale copy. Deployment: 9ac8cb7f.guitarcanvas-6et.pages.dev. Edge verified the production home navigation and the old design-pack page footer; task tab closed.
