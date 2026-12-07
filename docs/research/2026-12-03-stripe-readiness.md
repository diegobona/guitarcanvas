# GuitarCanvas live Stripe integration — 2026-12-03

## Authorized scope

The user explicitly selected **live Stripe** rather than a sandbox, USD 9.90 once for 6 successful AI images, without login. Email/cross-device recovery remains deferred. On 2026-12-03 the user authorized deployment **after** the real local payment/generation flow is verified.

## Verified resources

- Stripe account: `acct_1UiFqhEMtEhDAif0`, Dashboard name `gitarcanvas`, charges enabled.
- Live product: `prod_VjjkAQ3wWB3DzY`.
- Live one-time USD 990 price: `price_1UiGHQEMtEhDAif0UNgUGjBX`; lookup key `guitarcanvas_design_pack_usd_990_v1`.
- Cloudflare account: `c686d583b6d595875de1b8b73462fe42`; Pages project `guitarcanvas`.
- Production D1: `guitarcanvas-ai`, `8dadfe20-d89a-4769-b952-54e6ec027a9d`. Migration `0002_paid_designs.sql` applied successfully (new tables/indexes only).
- Production private R2: `guitarcanvas-ai`; private image-preview service retained.
- Production webhook: `we_1UiHGoEMtEhDAif0gjMSjH9D`, URL `https://guitarcanvas.net/api/payments/webhook`. Currently disabled pending deployment. Events: Checkout completed, async success, async failure, expired.
- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` uploaded to the Pages production encrypted environment. Signing secrets and preparation files stay under ignored `build/payment-verification`; no secret values are included here.
- Production version before this release: `5877b1d5-7d88-4ab9-914f-046ae95170fe` (source `ea5357e`).

## Local verification

Edge successfully opened the real hosted Checkout from the homepage's Generate button. It displayed GuitarCanvas AI Design Pack, **$9.90**, and **6 AI image generations**. No test-mode session was used. Before the status request finished, the UI misleadingly displayed Coming soon; it now displays Loading checkout until the server replies.

Local live order: `cs_live_agooZggycbYdSJClzxkaaUCvwp0to1McNLuiXu0cyqP9WcqAcpwqtGtzlu`. Its scope is `local`; payment remains pending at this checkpoint. The user received its Checkout URL to enter their own payment information. Full Checkout URL/progress are saved only in ignored `build/payment-verification/live-checkout.json`.

The local runner verifies paid orders directly against Stripe on return and reconciles pending orders every 30 seconds. This keeps fulfillment reliable without requiring a public local tunnel. CLI live-event forwarding was unavailable with the supplied key/expired CLI credential; it is not a launch dependency. Production uses signed webhooks plus return-page verification.

## Implementation and checks

- Fixed amount, currency, price, quantity and expected account are checked server-side.
- Random HttpOnly/SameSite cookie, Secure on HTTPS; only a mode-specific hash is stored. Cookie access renews for one year; clearing it loses access.
- Idempotent paid order fulfillment, atomic image reservations, failed-request release and stale-request fencing.
- Local and production scopes are distinct even though both use live Stripe. Production ignores local Checkout events.
- First action generates 3 designs; remaining credits can create fresh images or refine owned results. Saved results drive the main pickguard preview and PNG/PDF/ZIP exports.
- Final full suite: **158 passing tests**, including 12 payment-ledger tests. Lint, production build, Pages Functions bundle and git diff checks passed. Scanned 105 public build files: no configured secret values and no owner-only local generation code. Real payment, six-image consumption and end-to-end exports remain pending.
- No website deployment has been performed at this checkpoint.

## Homepage publication — 2026-12-03

The user requested the new homepage immediately. Published the existing AI designer UI independently of the pending real-payment check. Production deployment URL: `https://d387ca20.guitarcanvas-6et.pages.dev`; target project `guitarcanvas`, branch `main`, explicitly deployed from the current working tree. No Git commit or push was performed.

- Fresh production build passed (13 static pages); Wrangler compiled and deployed the Functions bundle successfully.
- `https://guitarcanvas.net/` returns 200 with AI pickguard designer, the prompt form, $9.90 pricing and sample files; Free preview is absent from the main navigation.
- Edge visually confirmed the live two-column designer and PNG/PDF sample layout, then the verification tab was closed.
- Sample reference PDF, transparent pickguard PNG and original artwork PNG all return 200 with correct content types.
- Production `/api/payments/status` returns `enabled:false`, `livemode:true`; checkout returns 503 `SALES_CLOSED`.
- Production flags: `PAYMENTS_ENABLED=false`, `AI_ENABLED=false`, `AI_DAILY_IMAGE_LIMIT=0`. Local live testing settings remain separate. The prepared Stripe webhook remains disabled.
- Real payment, six-image consumption and end-to-end paid downloads remain unverified; this UI publication does not claim those checks passed.

## Live checkout enabled — 2026-12-03

After the user's follow-up about Coming soon, enabled production sales and paid generation and redeployed to `https://5dde8e29.guitarcanvas-6et.pages.dev` (project `guitarcanvas`, main, current working tree). Production flags are now `PAYMENTS_ENABLED=true`, `AI_ENABLED=true`, `AI_DAILY_IMAGE_LIMIT=100`; preview stays closed. Removed the planned/coming-soon wording from homepage metadata.

- Enabled the existing exact live webhook `we_1UiHGoEMtEhDAif0gjMSjH9D`.
- Fresh payment regression suite: 12/12 passing. Fresh production build: 13 static pages; Functions compilation and deployment passed.
- Public status returns `enabled:true`, `livemode:true`. Forged webhook signatures return 400; anonymous generation returns 401.
- Edge: homepage Generate with AI opened Stripe Checkout directly with GuitarCanvas AI Design Pack, $9.90 and six AI images. No Coming soon dialog appeared. Cancel returned to the designer with the expected cancellation message. Verification tab closed.
- QA Checkout: `cs_live_agVtXTgY5KuVaZAfFl5FyrTLMaWszs7Ss4trAWBJxBnEpnP4cPpjKGCcyZ`; order `436bb50e-78a4-4055-ae6b-3dace763e8c8`. Confirmed amount 990, USD, six credits, production scope and unpaid status before explicitly expiring this agent-created checkout.
- Real Stripe event `evt_1UiO4nEMtEhDAif0vBTN3YWf`, `checkout.session.expired`, live, pending_webhooks=0. Without calling the confirmation endpoint or modifying D1, the order changed from pending to expired via the signed webhook; paid_at remains null.
- No card details were entered and no payment was submitted. The prior local Checkout was still unpaid. Real charged payment -> six successful images -> downloadable files remains unverified; regression checks used isolated fixtures and do not prove a real charge.

## Remaining real-payment verification

Update: the user subsequently completed a real production purchase and generated four images, then fully refunded it. On 2026-12-03, deployed refund handling at `https://7e15465e.guitarcanvas-6et.pages.dev` and enabled refund events on the existing destination. Canonical Stripe refund `re_3UiOQgEMtEhDAif00z3Id3hE` succeeded for USD 990 against order `f2b06162-eab6-481c-a233-d151a61ef4b8`. Manually replayed the existing real `refund.created` event `evt_3UiOQgEMtEhDAif001EOcE0y` to the signed handler, which independently re-queried Stripe; no new refund was created. D1 and Edge verified zero remaining credits and four retained artworks. Original 6-image exhaustion and all downloads were covered by regression checks, not a complete real-paid browser run. New payment suite: 15/15 passing; build and targeted lint passed.

1. Verify the user's actual live payment, same-browser access, remaining credits, generation and downloads; do not seed a paid order or invent a successful payment.
2. Complete lint, build, Functions bundle, and relevant regression checks. Ensure client output contains neither secret keys nor the owner-only generation bypass.
3. Production checkout and the signed destination are already enabled. After an actual user payment, verify idempotent fulfillment, six usable image credits, generation failures returning credit, downloads and quota exhaustion. Record evidence without exposing card details or browser tokens.

Sources: [Stripe Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment?ui=full-page), [create webhook endpoint](https://docs.stripe.com/api/webhook_endpoints/create), [Cloudflare Pages bindings and secrets](https://developers.cloudflare.com/pages/functions/bindings/), [Pages Wrangler configuration](https://developers.cloudflare.com/pages/functions/wrangler-configuration/).
