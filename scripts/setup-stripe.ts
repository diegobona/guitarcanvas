import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import Stripe from "stripe";
import { designPackOffer, designPackImageCount } from "../lib/ai/offer";

async function main() {
  let content = await readFile(".dev.vars", "utf8");
  const env = parseEnv(content);
  const key = env.STRIPE_SECRET_KEY?.trim();
  if (!key || !/^[sr]k_live_/.test(key)) throw new Error("The requested live setup needs STRIPE_SECRET_KEY from the live GuitarCanvas account.");
  const stripe = new Stripe(key);
  const account = await stripe.accounts.retrieve(null);
  if (account.id !== "acct_1UiFqhEMtEhDAif0" || !account.charges_enabled) throw new Error("This is not the authorized, charge-enabled GuitarCanvas account.");
  const lookupKey = "guitarcanvas_design_pack_usd_990_v1";
  let price = (await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1 })).data[0];
  if (!price) {
    const product = await stripe.products.create({ name: "GuitarCanvas AI Design Pack", description: "6 AI image generations for your custom pickguard design, with digital artwork and visual-reference downloads. No physical pickguard or manufacturing included.", metadata: { app: "guitarcanvas", images: String(designPackImageCount) } }, { idempotencyKey: "guitarcanvas-product-design-pack-v1" });
    price = await stripe.prices.create({ product: product.id, currency: "usd", unit_amount: designPackOffer.amountCents, lookup_key: lookupKey, metadata: { app: "guitarcanvas", images: String(designPackImageCount) } }, { idempotencyKey: lookupKey });
  }
  if (!price.livemode || !price.active || price.type !== "one_time" || price.unit_amount !== designPackOffer.amountCents || price.currency !== "usd") throw new Error("The existing price does not match the approved offer.");
  const settings: Record<string, string> = { STRIPE_PRICE_ID: price.id, STRIPE_ACCOUNT_ID: account.id, STRIPE_EXPECT_LIVE: "true", PAYMENTS_ENABLED: "true", AI_ENABLED: "true", AI_DAILY_IMAGE_LIMIT: "100" };
  for (const [name, value] of Object.entries(settings)) {
    const pattern = new RegExp(`^${name}=.*$`, "m");
    content = pattern.test(content) ? content.replace(pattern, `${name}=${value}`) : `${content.trimEnd()}\n${name}=${value}\n`;
  }
  await writeFile(".dev.vars", content, { mode: 0o600 });
  console.log(JSON.stringify({ account: account.id, product: price.product, price: price.id, amount: price.unit_amount, currency: price.currency, livemode: price.livemode, localConfigurationSaved: true }));
}
main().catch(() => { console.error("Stripe setup did not complete. Check the key permissions and the authorized account. No secret values were logged."); process.exitCode = 1; });
