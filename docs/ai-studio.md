# AI pickguard studio

The existing static Next.js site remains on Cloudflare Pages. Pages Functions under `functions/api/ai` provide the server-side image API. Paid design-pack checkout remains disabled.

## Generation

The adapter follows AiBodyEditor's current image gateway: `https://api.tu-zi.com/v1beta/models/nano-banana-2:generateContent`, `Authorization: Bearer`, and `imageConfig.imageSize = 4K`. Each concept is a separate synchronous request. The selected artwork is supplied as Gemini `inlineData` for a revision. There are no automatic paid retries. The provider may return varying pixel dimensions; downloads preserve the actual source image.

The brief and optional artwork reference go to this image service. The user's guitar photo stays in the browser and is composited locally. The model generates flat artwork; deterministic canvas code clips it into the illustrative guitar and bass shapes in `lib/ai/pickguardOptions.ts`. Each shape offers compatible pickup openings, with a safe default when switching families. Changing a shape or layout reuses the artwork and makes no AI generation request. Shapes, openings and exports are visual references, not verified manufacturing templates.

The studio offers 25 grouped creative directions and 15 distinct illustrative shapes, including Tele variants, offset guitars, small side guards and basses. Style presets contribute semantic instructions to generation; users can override colors and motifs in their brief. After a session starts, the original style and brief move into the collapsed Saved idea section. Concept choices sit above the preview; artwork adjustments, AI refinement and shape explanations use disclosures. The On my guitar tab includes the photo-upload step, and the ZIP action sits directly below the preview. Session expiry displays the server's actual deadline. See `docs/research/2026-12-02-pickguard-options.md` for primary-source research and routing distinctions. The original free finish visualizer retains its existing Strat/Tele options.

## Trial and storage

- One session per network per UTC day, three original slots and one revision slot.
- Sessions expire after 24 hours. Finished files should be downloaded within that window.
- One active generation per session; each failed slot permits one manual retry.
- Global daily attempted-image cap defaults to 32 through `AI_DAILY_IMAGE_LIMIT`.
- Atomic D1 reservations enforce slot, concurrency and daily limits. Attempt fencing prevents interrupted requests from replacing later results.
- A random HttpOnly/SameSite cookie grants access to the session. Only a SHA-256 token digest and an HMAC daily visitor key are stored; raw IP addresses are not stored.
- Reference and result images are stored in a private R2 bucket. The image endpoint requires the owning session cookie. No public bucket URL is enabled.
- No automatic deletion policy is configured. Session expiry limits website access; it does not delete stored objects. Storage retention must be configured separately if desired.

## Configuration

Tracked `wrangler.jsonc` owns the Pages bindings and public runtime variables. Production has `AI_DB` (D1) and `AI_IMAGES` (R2); preview deployments disable generation and omit production bindings.

Server secrets: `OPENAI_API_KEY` (the approved shared image gateway key) and `AI_SESSION_SECRET` (random high-entropy value). Set through `wrangler pages secret put` or `pages secret bulk` using stdin. Never use `NEXT_PUBLIC_` for either secret. Local secrets go in ignored `.dev.vars`; see `.dev.vars.example`.

`DESIGN_PACK_ORDERS_OPEN=false` remains the release setting. Leave `NEXT_PUBLIC_DESIGN_PACK_EMAIL` and `NEXT_PUBLIC_DESIGN_PACK_CHECKOUT_URL` empty. The $19 page only displays the planned package and points to the free AI beta; this release does not open paid orders or payment collection.

## Development and deployment

The Cloudflare Pages dashboard **must use `npm run build` as its build command**, with the repository root as the root directory and `out` as the build output directory. Do not use `npx next build` directly: the package build script first runs `npm run cf:types` to generate the ignored `worker-configuration.d.ts` / `CloudflareEnv` declarations required on a clean build runner.

Production configuration for the existing `guitarcanvas` Pages project:

- Production branch: `main`; Next.js remains a static export in `out`.
- Pages Functions are built from the repository's `functions/api/ai` directory alongside the static site.
- `wrangler.jsonc` sets compatibility date `2026-12-02`, `nodejs_compat`, the `AI_DB` D1 database and private `AI_IMAGES` R2 bucket.
- Public runtime settings: `AI_ENABLED=true`, `AI_DAILY_IMAGE_LIMIT=32`, `OPENAI_BASE_URL=https://api.tu-zi.com/v1`. The API key and session secret remain server secrets described above.
- Preview deployments disable AI generation and have no production D1/R2 bindings. Payment collection stays closed in production and preview.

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
