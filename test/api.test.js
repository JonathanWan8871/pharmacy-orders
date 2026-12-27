import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { handleApi } from "../src/worker.js";
import { readFileSync } from "node:fs";
import { DICT, parsePrice, fmtPrice } from "../public/i18n.js";
import { parsePercent, rankOffers, lineTotal } from "../public/offers.js";
import { dayOf, dayBefore, dayEnd } from "../public/day.js";
import { searchNames, similarNames } from "../public/names.js";

// Just enough of Cloudflare's D1 interface, on Node's built-in SQLite.
function fakeD1() {
  const db = new DatabaseSync(":memory:");
  const prepare = (sql, args = []) => {
    // ?1 ?2 style parameters are bound by number
    const run = () => { const st = db.prepare(sql); return { results: st.all(...args).map((r) => ({ ...r })) }; };
    return { bind: (...a) => prepare(sql, a), all: async () => run(), run: async () => run(), _run: run,
      first: async (c) => { const r = run().results[0] ?? null; return c && r ? r[c] : r; } };
  };
  return { prepare, batch: async (list) => {
    db.exec("BEGIN");
    try { const out = list.map((s) => s._run()); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; }
  } };
}
const env = { DB: fakeD1() };
let cookie = "";
async function call(method, path, data, headers = {}) {
  const res = await handleApi(new Request("https://x.test/api/" + path, {
    method, headers: { ...(data ? { "content-type": "application/json" } : {}), cookie, ...headers }, body: data && JSON.stringify(data) }), env);
  const c = res.headers.get("set-cookie"); if (c) cookie = c.split(";")[0];
  return { status: res.status, ...(await res.json().then((x) => (Array.isArray(x) ? { list: x } : x))) };
}
const names = (d) => Object.fromEntries(d.medicines.map((m) => [m.name, m.id]));

test("the whole flow", async () => {
  assert.equal((await call("GET", "state")).setup, true);
  assert.equal((await call("GET", "rounds")).status, 401);
  assert.equal((await call("POST", "setup", { name: "Shop", currency: "RM", password: "short" })).status, 400);
  assert.equal((await call("POST", "setup", { name: "Shop", currency: "RM", password: "long enough" })).status, 200);
  assert.equal((await call("POST", "setup", { name: "Evil", password: "long enough" })).status, 409);
  assert.equal((await call("GET", "state")).name, "Shop");

  const peter = (await call("POST", "suppliers", { name: "Peter", phone: "+60 12-345 6789" })).id;
  const ali = (await call("POST", "suppliers", { name: "Ali" })).id;
  assert.equal((await call("POST", "suppliers", { name: "peter" })).status, 409);
  assert.equal((await call("POST", "suppliers", { name: "X", phone: "0123" })).status, 400);
  assert.equal((await call("POST", "medicines", { names: ["Panadol 500mg", "panadol 500 MG", "Piriton 4mg", ""] })).added, 2);

  const { id } = await call("POST", "rounds", { title: "One" });
  let d = await call("GET", "rounds/" + id);
  const link = "s/" + d.round.code;

  // the public link gives names only, never discounts, phones or other rounds
  const saved = cookie; cookie = "";
  const pub = await call("GET", link);
  assert.deepEqual(Object.keys(pub).sort(), ["closed", "currency", "lang", "medicines", "pharmacy", "status", "suppliers", "title", "units"]);
  assert.deepEqual(pub.suppliers, [{ id: ali, name: "Ali" }, { id: peter, name: "Peter" }]);
  assert.equal((await call("GET", "s/aaaaaaaaaa")).status, 404);
  for (const percent of [101, -1, 12.555, "10", null]) assert.equal((await call("POST", link, { supplier_id: peter, lines: [{ name: "A", percent }] })).status, 400);
  assert.equal((await call("POST", link, { supplier_id: 99, lines: [{ name: "A", percent: 1 }] })).status, 400);
  await call("POST", link, { supplier_id: peter, lines: [{ name: "PANADOL 500mg", percent: 15 }, { name: "Piriton 4mg", percent: 5 }], note: "buy 10 free 1" });
  await call("POST", link, { supplier_id: ali, lines: [{ name: "Panadl 500", percent: 20 }, { name: "Piriton 4mg", percent: 8 }] });
  assert.equal((await call("GET", "rounds/" + id)).status, 401);
  cookie = saved;

  d = await call("GET", "rounds/" + id);
  assert.equal(d.offers.length, 4);
  let n = names(d);
  assert.equal(d.medicines.find((m) => m.name === "Panadl 500").status, "new");
  assert.equal(similarNames(d.catalog, "Panadl 500")[0].name, "Panadol 500mg");

  // merge the misspelling; it is recognised from then on
  await call("POST", `medicines/${n["Panadl 500"]}/merge`, { into: n["Panadol 500mg"] });
  await call("POST", link, { supplier_id: ali, lines: [{ name: "panadl 500", percent: 22 }] });
  d = await call("GET", "rounds/" + id); n = names(d);
  assert.equal(d.medicines.length, 2);
  const offer = (s, m) => d.offers.find((o) => o.supplier_id === s && o.medicine_id === n[m])?.percent;
  assert.equal(offer(ali, "Panadol 500mg"), 22);
  assert.equal(offer(peter, "Panadol 500mg"), 15);

  // a supplier can take one back
  await call("POST", link, { supplier_id: peter, lines: [], removed: ["Piriton 4mg"] });
  d = await call("GET", "rounds/" + id);
  assert.equal(offer(peter, "Piriton 4mg"), undefined);

  // ordering
  const line = { medicine_id: n["Panadol 500mg"], qty: 10, unit: "Box", price_cents: 1250, percent: 22 };
  await call("PUT", `rounds/${id}/pick`, { ...line, supplier_id: null });
  assert.equal((await call("POST", `rounds/${id}/orders`, { supplier_id: ali, lines: [{ ...line, percent: 20 }] })).status, 409, "stale discount");
  assert.equal((await call("POST", `rounds/${id}/orders`, { supplier_id: ali, lines: [{ ...line, qty: 0 }] })).status, 400);
  const o = await call("POST", `rounds/${id}/orders`, { supplier_id: ali, lines: [line] });
  assert.equal(o.status, 200);
  assert.equal((await call("POST", `rounds/${id}/orders`, { supplier_id: ali, lines: [line] })).status, 409, "double order");
  d = await call("GET", "rounds/" + id);
  assert.equal(d.orders.length, 1); assert.equal(d.picks.length, 0);
  assert.equal(d.last[0].price_cents, 1250);
  let r = await call("GET", "report?from=0&to=9999999999999");
  assert.equal(r.lines.length, 1); assert.equal(r.lines[0].percent, 22);

  // cancel frees the medicine and leaves the report
  await call("POST", `orders/${o.id}/cancel`, {});
  assert.equal((await call("GET", "report?from=0&to=9999999999999")).lines.length, 0);
  assert.equal((await call("POST", `rounds/${id}/orders`, { supplier_id: ali, lines: [line] })).status, 200);

  // removed supplier: gone from the link, kept in records, and can come back
  await call("DELETE", "suppliers/" + ali);
  assert.equal((await call("GET", link)).suppliers.length, 1);
  assert.equal((await call("GET", "report?from=0&to=9999999999999")).lines.length, 1);
  assert.equal((await call("POST", "suppliers", { name: "Ali" })).id, ali);

  await call("PATCH", "rounds/" + id, { closed: true });
  assert.equal((await call("GET", link)).suppliers, undefined);
  assert.equal((await call("POST", link, { supplier_id: peter, lines: [{ name: "A", percent: 1 }] })).status, 409);
});

test("editing medicines", async () => {
  await call("POST", "medicines", { names: ["Zyrtec 10mg", "Clarityn 10mg"] });
  const list = (await call("GET", "medicines")).list, z = list.find((m) => m.name === "Zyrtec 10mg");
  assert.equal((await call("PATCH", "medicines/" + z.id, { name: "Clarityn 10mg", other: [] })).status, 409);
  assert.equal((await call("PATCH", "medicines/" + z.id, { name: "Zyrtec 10mg", other: ["Cetirizine 10mg"] })).status, 200);
  assert.equal((await call("POST", "medicines", { names: ["cetirizine 10 mg"] })).added, 0);
  assert.equal((await call("DELETE", "medicines/" + z.id)).status, 200);
  assert.equal((await call("POST", "medicines", { names: ["Zyrtec 10mg"] })).added, 1);
});

test("login is protected", async () => {
  assert.equal((await call("POST", "suppliers", { name: "Q" }, { origin: "https://evil.test" })).status, 403);
  await call("POST", "logout", {}); cookie = "";
  assert.equal((await call("GET", "suppliers")).status, 401);
  for (let i = 0; i < 10; i++) assert.equal((await call("POST", "login", { password: "nope" })).status, 403);
  assert.equal((await call("POST", "login", { password: "long enough" })).status, 429);
  assert.equal((await call("POST", "login", { password: "long enough" }, { "cf-connecting-ip": "2.2.2.2" })).status, 200);
});

test("every text has an Indonesian translation", () => {
  const files = ["common", "admin", "supplier", "reports", "offers"].map((f) => readFileSync(`public/${f}.js`, "utf8")).join("\n");
  const server = readFileSync("src/worker.js", "utf8");
  const text = `"((?:[^"\\\\]|\\\\.)*)"`;
  const found = [...files.matchAll(new RegExp(`\\bt\\(${text}`, "g")), ...files.matchAll(new RegExp(`count\\([^"()]*, ${text}`, "g")),
    ...server.matchAll(new RegExp(`(?:bad\\(|Oops\\(\\d+, )${text}`, "g"))].map((m) => JSON.parse(`"${m[1]}"`));
  // table headings and tabs are translated when drawn
  for (const m of files.matchAll(/table\(\[([^\]]*)\]/g)) for (const x of m[1].matchAll(/"([^"]*)"/g)) found.push(x[1].replace("#", ""));
  assert.ok(found.length > 150);
  assert.deepEqual([...new Set(found)].filter((k) => !(k in DICT.id)), []);
});

test("Rupiah and other prices", () => {
  assert.equal(parsePrice("12.500", "Rp"), 1250000);
  assert.equal(parsePrice("12500", "Rp"), 1250000);
  assert.equal(parsePrice("1.250.000", "Rp"), 125000000);
  for (const [x, v] of [["230rb", 230000], ["230 ribu", 230000], ["Rp 230.000", 230000], ["230k", 230000], ["12,5rb", 12500], ["1.250rb", 1250000], ["1,5jt", 1500000], ["1.5 juta", 1500000]])
    assert.equal(parsePrice(x, "Rp"), v * 100, x);
  for (const x of ["12.50", "12,5", "rb", "2.30.0", "99999999999", "1.2.3rb", "", "abc", "1.2500"]) assert.equal(parsePrice(x, "Rp"), null, x);
  assert.equal(parsePrice("12.50", "RM"), 1250);
  assert.equal(fmtPrice(1250000, "Rp"), "12.500");
});

test("discounts with decimals", () => {
  for (const [x, v] of [["12.5", 12.5], ["12,5", 12.5], ["23.5%", 23.5], ["0", 0], ["100", 100]]) assert.equal(parsePercent(x), v);
  for (const x of ["", "101", "100.5", "-1", "abc", "1.234", "12.500"]) assert.equal(parsePercent(x), null, x);
});

test("which offer is best", () => {
  const A = { id: "A", percent: 12.5, price_cents: null, at: 1 }, B = { id: "B", percent: 12, price_cents: null, at: 2 };
  const P = { id: "P", percent: 0, price_cents: 23000, unit: "Box", at: 3 }, Q = { id: "Q", percent: 0, price_cents: 24000, unit: "Box", at: 4 }, S = { ...P, id: "S", unit: "Strip" };
  const ids = (r) => r.list.map((o) => o.id).join("");
  assert.equal(ids(rankOffers([B, A])), "AB");
  assert.equal(ids(rankOffers([Q, P])), "PQ");
  // both kinds: each has a winner, the discount is listed first
  const both = rankOffers([Q, B, P, A]);
  assert.deepEqual(both.winners.map((o) => o.id), ["A", "P"]);
  assert.equal(ids(both), "APBQ");
  assert.deepEqual([A, B, P, Q].map(both.isBest), [true, false, true, false]);
  // a cheap strip does not beat a box
  assert.deepEqual(rankOffers([P, Q, { ...S, price_cents: 3000 }]).winners.map((o) => o.id), ["P", "S"]);
  assert.equal(rankOffers([P, { ...Q, price_cents: 1, unit: "Bottle" }, { ...S, unit: "Botol", price_cents: 2 }], (u) => (u === "Bottle" ? "Botol" : u)).winners.length, 2);
  assert.equal(lineTotal({ qty: 3, price_cents: 23000, net: 1, percent: 0 }), 69000);
  assert.equal(lineTotal({ qty: 2, price_cents: 10000, net: 0, percent: 12.5 }), 17500);
});

test("ordering decimals and prices", async () => {
  await call("POST", "login", { password: "long enough" }, { "cf-connecting-ip": "4.4.4.4" });
  const [ali, peter] = (await call("GET", "suppliers")).list, { id } = await call("POST", "rounds", { title: "Two" });
  const link = "s/" + (await call("GET", "rounds/" + id)).round.code;
  for (const bad of [{ price_cents: 0, unit: "Box" }, { price_cents: 1.5, unit: "Box" }, { price_cents: 100 }, { price_cents: "5", unit: "Box" }])
    assert.equal((await call("POST", link, { supplier_id: ali.id, lines: [{ name: "Piriton 4mg", ...bad }] })).status, 400);
  await call("POST", link, { supplier_id: ali.id, lines: [{ name: "Panadol 500mg", percent: 23.7 }, { name: "Piriton 4mg", price_cents: 23000000, unit: "Box" }] });
  let d = await call("GET", "rounds/" + id); const n = names(d);
  assert.equal(d.offers.find((o) => o.medicine_id === n["Panadol 500mg"]).percent, 23.7);
  const cut = { medicine_id: n["Panadol 500mg"], qty: 1, unit: "Box", percent: 23.7, price_cents: null, net: 0 };
  const fixed = { medicine_id: n["Piriton 4mg"], qty: 2, unit: "Box", percent: 0, price_cents: 23000000, net: 1 };
  const order = (l) => call("POST", `rounds/${id}/orders`, { supplier_id: ali.id, lines: l });
  assert.equal((await order([{ ...fixed, price_cents: 22000000 }])).status, 409, "price changed");
  assert.equal((await order([{ ...fixed, unit: "Strip" }])).status, 409, "other unit");
  assert.equal((await order([{ ...fixed, net: 0 }])).status, 409, "not a discount");
  assert.equal((await order([cut, fixed])).status, 200);
  d = await call("GET", "rounds/" + id);
  assert.deepEqual(d.orders[0].lines.map((l) => [l.percent, l.price_cents, l.net]), [[23.7, null, 0], [0, 23000000, 1]]);
  assert.ok(!d.last.some((l) => l.price_cents === 23000000), "a supplier price is not the normal price");
  // a supplier can switch from a price to a discount
  await call("POST", link, { supplier_id: ali.id, lines: [{ name: "Piriton 4mg", percent: 5 }] });
  assert.equal((await call("GET", "rounds/" + id)).offers.find((o) => o.medicine_id === n["Piriton 4mg"]).price_cents, null);
});

test("one permanent link, a new order each day in Medan", async (t) => {
  assert.equal(dayOf(Date.parse("2026-12-27T16:59:59Z")), "2026-12-27"); // 23:59 in Medan
  assert.equal(dayOf(Date.parse("2026-12-27T17:00:00Z")), "2026-12-28");
  assert.equal(dayBefore("2027-01-01"), "2026-12-31");
  assert.equal(new Date(dayEnd("2026-12-27")).toISOString(), "2026-12-27T17:00:00.000Z");

  const real = Date.now; let now = "";
  t.after(() => { Date.now = real; });
  const at = (iso) => { now = iso; Date.now = () => Date.parse(now); };
  at("2030-03-01T10:00:00Z");
  await call("POST", "login", { password: "long enough" }, { "cf-connecting-ip": "5.5.5.5" });
  await call("PATCH", "settings", { lang: "id" });
  const { link } = await call("GET", "state"), url = "s/" + link, sup = (await call("GET", "suppliers")).list;
  const rounds = async () => (await call("GET", "rounds")).list.filter((r) => r.day);
  const send = (i, day, percent) => call("POST", url, { supplier_id: sup[i].id, day, lines: [{ name: "Panadol 500mg", percent }] });

  let page = await call("GET", url);
  assert.deepEqual([page.title, page.day], ["Pesanan 1 Mar 2030", "2030-03-01"]);
  assert.equal((await rounds()).length, 0, "opening the link creates nothing");
  assert.equal((await call("POST", url, { supplier_id: sup[0].id, day: page.day, lines: [] })).status, 400);
  assert.equal((await rounds()).length, 0);
  await Promise.all([send(0, page.day, 10), send(1, page.day, 12)]); // both at once: still one order
  assert.deepEqual((await rounds()).map((r) => [r.title, r.replied]), [["Pesanan 1 Mar 2030", 2]]);

  at("2030-03-01T17:05:00Z"); // 00:05 on 2 March
  assert.equal((await call("GET", url)).title, "Pesanan 2 Mar 2030");
  assert.equal((await send(0, "2030-03-01", 11)).day, "2030-03-01"); // typed before midnight
  assert.equal((await rounds()).length, 1);
  assert.equal((await send(0, "2030-03-02", 15)).day, "2030-03-02");
  assert.equal((await rounds()).length, 2);
  at("2030-03-09T03:00:00Z");
  assert.equal((await send(1, "2030-03-02", 9)).day, "2030-03-09"); // a page left open for a week
  assert.deepEqual((await rounds()).map((r) => r.day), ["2030-03-09", "2030-03-02", "2030-03-01"]);

  // closing a day stops that day only
  await call("PATCH", "rounds/" + (await rounds())[0].id, { closed: true });
  assert.equal((await call("GET", url)).closed, true);
  assert.equal((await send(0, "2030-03-09", 1)).status, 409);
  at("2030-03-10T03:00:00Z");
  assert.equal((await call("GET", url)).closed, false);

  // the dashboard never shows a day's own code, only the permanent link is given out
  const code = (await call("GET", "rounds/" + (await rounds())[0].id)).round.code;
  assert.equal((await call("GET", "s/" + code)).status, 404);
  const next = (await call("POST", "link", {})).link;
  assert.notEqual(next, link);
  assert.equal((await call("GET", url)).status, 404);
  assert.equal((await call("GET", "s/" + next)).status, 200);
});

test("a database from the first version keeps its data", async () => {
  const DB = fakeD1();
  await DB.batch([
    `CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE offers(round_id INTEGER NOT NULL, supplier_id INTEGER NOT NULL, medicine_id INTEGER NOT NULL, percent INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(round_id, supplier_id, medicine_id))`,
    `CREATE TABLE order_lines(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, medicine_id INTEGER NOT NULL, percent INTEGER NOT NULL, qty INTEGER NOT NULL, unit TEXT NOT NULL, price_cents INTEGER)`,
    `CREATE TABLE rounds(id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL, created INTEGER NOT NULL, closed INTEGER)`,
    `INSERT INTO rounds VALUES(1,'abcdefghjk','Old',5,NULL)`, `INSERT INTO rounds VALUES(2,'abcdefghjm','Old',6,NULL)`,
    `INSERT INTO settings VALUES('schema','2')`,
    `INSERT INTO offers VALUES(1,1,1,15,5)`, `INSERT INTO order_lines VALUES(1,1,1,15,2,'Box',1000)`].map((q) => DB.prepare(q)));
  for (const start of ["a", "b"]) { // two server starts
    const { handleApi: fresh } = await import("../src/worker.js?" + start);
    assert.equal((await fresh(new Request("https://x.test/api/state"), { DB })).status, 200);
  }
  const { handleApi: again } = await import("../src/worker.js?b");
  assert.equal((await again(new Request("https://x.test/api/s/abcdefghjk"), { DB })).status, 200, "links already sent still work");
  assert.match((await DB.prepare(`SELECT value FROM settings WHERE key='link'`).first()).value, /^[a-z0-9]{10}$/);
  await DB.prepare(`INSERT INTO offers VALUES(1,2,1,12.5,6,NULL,NULL)`).run();
  assert.deepEqual((await DB.prepare(`SELECT percent, price_cents FROM offers ORDER BY at`).all()).results, [{ percent: 15, price_cents: null }, { percent: 12.5, price_cents: null }]);
  assert.equal((await DB.prepare(`SELECT net FROM order_lines`).first()).net, 0);
});

test("language", async () => {
  cookie = "";
  await call("POST", "login", { password: "long enough" }, { "cf-connecting-ip": "3.3.3.3" });
  assert.equal((await call("GET", "state")).lang, "id");
  assert.equal((await call("POST", "suppliers", { name: "Peter" })).error, "Peter sudah ada di daftar.");
  await call("PATCH", "settings", { lang: "en" });
  assert.equal((await call("POST", "suppliers", { name: "Peter" })).error, "Peter is already in your list.");
  assert.equal((await call("PATCH", "settings", { lang: "xx" })).status, 400);
});

test("name matching", () => {
  const list = [{ name: "Panadol 500mg" }, { name: "Panadol 650mg" }, { name: "Piriton 4mg", other: ["Chlorpheniramine 4mg"] }];
  assert.deepEqual(searchNames(list, "pana 650").map((m) => m.name), ["Panadol 650mg"]);
  assert.equal(searchNames(list, "chlor")[0].name, "Piriton 4mg");
  assert.equal(searchNames(list, "panadl").length, 2);
  assert.deepEqual(similarNames(list, "Panadl 650").map((m) => m.name), ["Panadol 650mg"], "never a different strength");
});
