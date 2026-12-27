import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it, type TestContext } from "node:test";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

async function legacyLedger(t: TestContext) {
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: "export default { fetch() { return new Response() } }",
    compatibilityDate: "2026-12-02", d1Databases: ["AI_DB"],
  }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("AI_DB");
  const migration = async (name: string) => (await readFile(`migrations/${name}.sql`, "utf8"))
    .split(";").map(sql => sql.trim()).filter(Boolean).map(sql => db.prepare(sql));
  for (const name of ["0002_paid_designs", "0003_payment_refunds", "0004_google_auth"]) {
    await db.batch(await migration(name));
  }
  assert.equal(await db.prepare("PRAGMA foreign_keys").first("foreign_keys"), 1);
  await db.prepare("INSERT INTO paid_guests (id,token_hash,created_at) VALUES ('owner','hash',1)").run();
  for (const status of ["creating", "pending", "paid", "expired", "failed"]) {
    const paid = status === "paid";
    await db.prepare(`INSERT INTO paid_orders (id,guest_id,request_id,checkout_id,checkout_url,price_id,amount,
      currency,credits,livemode,status,created_at,paid_at,payment_intent_id,refund_amount,refund_checked_at)
      VALUES (?,'owner',?,?,?,'price_old',990,'usd',6,1,?,2,?,?,?,?)`)
      .bind(status, "req_" + status, status === "creating" ? null : "cs_" + status, "https://example.com/" + status,
        status, paid ? 3 : null, paid ? "pi_old" : null, paid ? 165 : 0, paid ? 4 : 0).run();
  }
  await db.prepare(`INSERT INTO paid_generations
    (id,guest_id,request_id,request_hash,prompt,style,status,image_key,created_at,updated_at,order_id)
    VALUES ('image','owner','r1','hash','pattern','custom','complete','saved.png',3,4,'paid'),
           ('pending','owner','r2','hash','pattern','custom','pending',NULL,5,5,'paid'),
           ('failed','owner','r3','hash','pattern','custom','failed',NULL,2,2,NULL)`).run();
  return { db, upgrade: await migration("0005_design_pack_tiers") };
}

it("upgrades a populated D1 ledger atomically without losing historical orders or image links", async t => {
  const { db, upgrade } = await legacyLedger(t);
  const snapshot = async () => ({
    orders: (await db.prepare("SELECT * FROM paid_orders ORDER BY id").all()).results,
    generations: (await db.prepare("SELECT * FROM paid_generations ORDER BY id").all()).results,
    indexes: (await db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='paid_orders' ORDER BY name").all()).results,
  });
  const original = await snapshot();
  const schema = () => db.prepare("SELECT sql FROM sqlite_master WHERE name='paid_orders'").first<string>("sql");
  const oldSql = await schema();
  await assert.rejects(db.batch([...upgrade, db.prepare("INSERT INTO paid_orders SELECT * FROM paid_orders")]), /UNIQUE/);
  assert.equal(await schema(), oldSql);
  assert.deepEqual(await snapshot(), original);

  await db.batch(upgrade);
  assert.match((await schema())!, /paid_orders_pack/);
  assert.deepEqual(await snapshot(), original);
  assert.equal(await db.prepare("SELECT name FROM sqlite_master WHERE name='paid_orders_v4'").first(), null);
  assert.deepEqual((await db.prepare("PRAGMA foreign_key_check").all()).results, []);
  await assert.rejects(db.prepare("DELETE FROM paid_orders WHERE id='paid'").run(), /FOREIGN KEY/);
  await assert.rejects(db.prepare("UPDATE paid_orders SET guest_id='missing'").run(), /FOREIGN KEY/);
  await assert.rejects(db.prepare("UPDATE paid_orders SET checkout_id='cs_paid' WHERE id='pending'").run(), /UNIQUE/);
  await assert.rejects(db.prepare("UPDATE paid_orders SET request_id='req_paid' WHERE id='pending'").run(), /UNIQUE/);
});

it("limits new D1 orders to the three exact USD price and credit pairs", async t => {
  const { db, upgrade } = await legacyLedger(t);
  await db.batch(upgrade);
  const insert = (amount: number, credits: number, currency = "usd") => {
    const id = `${amount}_${credits}_${currency}`;
    return db.prepare(`INSERT INTO paid_orders
      (id,guest_id,request_id,price_id,amount,currency,credits,livemode,status,created_at)
      VALUES (?,'owner',?,'price',?,?,?,1,'creating',6)`).bind(id, id, amount, currency, credits).run();
  };
  const packs = [[990, 6], [2990, 30], [4990, 75]];
  for (const [amount, expected] of packs) {
    for (const [, credits] of packs) {
      if (credits === expected) await insert(amount, credits);
      else await assert.rejects(insert(amount, credits), /CHECK/);
    }
  }
  await assert.rejects(insert(1, 1), /CHECK/);
  await assert.rejects(insert(4990, 75, "eur"), /CHECK/);
});
