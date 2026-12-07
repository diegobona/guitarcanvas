import Stripe from "stripe";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";

// This script creates only the exact production destination for this project.
// Credentials and the one-time signing secret stay in ignored local files.
async function main() {
  const vars = parseEnv(await readFile(".dev.vars", "utf8"));
  const key = vars.STRIPE_SECRET_KEY;
  if (!key || !/^[sr]k_live_/.test(key)) throw new Error("Live key required");
  const stripe = new Stripe(key);
  const account = await stripe.accounts.retrieve(null);
  if (account.id !== "acct_1UiFqhEMtEhDAif0" || !account.charges_enabled) throw new Error("Unexpected account");
  const url = "https://guitarcanvas.net/api/payments/webhook";
  const existing = (await stripe.webhookEndpoints.list({ limit: 100 })).data.find(endpoint => endpoint.url === url && endpoint.livemode);
  let saved: { id: string; secret: string } | undefined;
  try { saved = JSON.parse(await readFile("build/payment-verification/production-webhook-secret.json", "utf8")); } catch { /* First setup. */ }
  let endpoint = existing;
  if (endpoint && saved?.id !== endpoint.id) throw new Error("Existing signing secret unavailable; preserve endpoint");
  if (!endpoint) {
    endpoint = await stripe.webhookEndpoints.create({
      url, description: "GuitarCanvas live design-pack fulfillment", metadata: { app: "guitarcanvas", scope: "production" },
      enabled_events: ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired"],
    }, { idempotencyKey: "guitarcanvas-live-checkout-webhook-v1" });
    if (!endpoint.secret) throw new Error("No signing secret returned");
    saved = { id: endpoint.id, secret: endpoint.secret };
    await mkdir("build/payment-verification", { recursive: true });
    await writeFile("build/payment-verification/production-webhook-secret.json", JSON.stringify(saved), { mode: 0o600 });
    endpoint = await stripe.webhookEndpoints.update(endpoint.id, { disabled: true });
  }
  if (process.argv.includes("--enable")) endpoint = await stripe.webhookEndpoints.update(endpoint.id, { disabled: false,
    enabled_events: ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired", "charge.refunded", "refund.created", "refund.updated", "refund.failed"],
  });
  if (process.argv.includes("--disable")) endpoint = await stripe.webhookEndpoints.update(endpoint.id, { disabled: true });
  // Prepare the exact secrets for Pages. Do not copy local-only switches or unrelated keys.
  await writeFile("build/payment-verification/pages-stripe-secrets.json", JSON.stringify({ STRIPE_SECRET_KEY: vars.STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET: saved!.secret }), { mode: 0o600 });
  console.log(JSON.stringify({ account: account.id, webhookId: endpoint.id, url: endpoint.url, livemode: endpoint.livemode, status: endpoint.status, enabledEvents: endpoint.enabled_events, secretsPrepared: true }));
}
main().catch(() => { console.error("Could not prepare the live webhook; existing destinations were preserved. No secret values were logged."); process.exitCode = 1; });
