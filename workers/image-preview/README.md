# Private artwork preview service

Cloudflare Pages calls this Worker through its `AI_PREVIEW` service binding. The Worker has no public route, `workers.dev` URL, or preview URL. It receives PNG/JPEG/WebP image bytes (maximum 20 MiB), preserves aspect ratio, fits within 1200 × 1200 without upscaling, and emits JPEG at quality 82. It does not receive an API key or fetch user-provided URLs.

The Pages API must authenticate image ownership before calling this service and save the returned preview beside the original in its private R2 bucket. Originals remain unchanged for high-resolution downloads.

Generate the isolated binding types from the repository root:

```powershell
npx wrangler types -c workers/image-preview/wrangler.jsonc --env-interface ImagePreviewWorkerEnv --include-runtime=false workers/image-preview/worker-configuration.d.ts
```

The generated filename is ignored by the repository. A clean build must generate both the Pages and this Worker's binding types.

Validate/package without deployment:

```powershell
npx wrangler deploy -c workers/image-preview/wrangler.jsonc --dry-run --outdir build/image-preview-worker
```

Deploy this service before deploying a Pages configuration that names it in a service binding:

```powershell
npx wrangler deploy -c workers/image-preview/wrangler.jsonc
```

Images binding behavior: https://developers.cloudflare.com/images/optimization/binding/
