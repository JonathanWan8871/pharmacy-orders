// The real app running fully inside one browser page, with sample data and nothing saved.
import initSqlJs from "sql.js/dist/sql-asm.js";
import { handleApi } from "../src/worker.js";
import { mountAdmin } from "../public/admin.js";
import { mountSupplier } from "../public/supplier.js";
import { SCHEMA } from "../src/schema.js";
import { STARTER } from "../public/starter.js";
import { fmtDate } from "../public/i18n.js";
import { dayOf } from "../public/day.js";
import { nameKey } from "../public/names.js";

const SQL = await initSqlJs(), db = new SQL.Database();
const rows = (sql, args = []) => {
  const st = db.prepare(sql), out = [];
  try { st.bind(args.length ? Object.fromEntries(args.map((v, i) => ["?" + (i + 1), v])) : []); } catch { st.bind(args); }
  if (args.length && !/\?\d/.test(sql)) { st.reset(); st.bind(args); }
  while (st.step()) out.push(st.getAsObject());
  st.free();
  return out;
};
const prepare = (sql, args = []) => ({
  bind: (...a) => prepare(sql, a), _run: () => ({ results: rows(sql, args) }),
  all: async () => ({ results: rows(sql, args) }), run: async () => ({ results: rows(sql, args) }),
  first: async (c) => { const r = rows(sql, args)[0] ?? null; return c && r ? r[c] : r; },
});
const env = { DB: { prepare, batch: async (l) => {
  db.run("BEGIN");
  try { const o = l.map((s) => s._run()); db.run("COMMIT"); return o; } catch (e) { db.run("ROLLBACK"); throw e; }
} } };
async function api(method, path, data) {
  const res = await handleApi(new Request("https://demo.invalid/api/" + path, { method, headers: data ? { "content-type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined }), env, async () => true);
  const out = await res.json();
  if (!res.ok) throw Object.assign(new Error(out.error), { status: res.status });
  return out;
}

// ---------- sample data ----------
SCHEMA.forEach((s) => db.run(s));
db.run(`INSERT INTO settings VALUES('pw','x:x'),('link','sample2229'),('name','Apotik Gamma'),('currency','Rp')`);
["Budi", "Sari", "Hendra", "Dewi"].forEach((n) => db.run(`INSERT INTO suppliers(name,key) VALUES(?,?)`, [n, nameKey(n)]));
STARTER.forEach((n) => db.run(`INSERT INTO medicines(name,key) VALUES(?,?)`, [n, nameKey(n)]));
const idOf = (n) => rows(`SELECT id FROM medicines WHERE name=?`, [n])[0].id;
// name, usual discount from each supplier, price, unit, quantity
const MEDS = [["Paracetamol 500mg", [15, 18.5, 12, null], 2500000, "Box", 10], ["Amlodipine 5mg", [22.5, 14, null, 17], 3600000, "Box", 6], ["Metformin 500mg", [10, 12, 16, null], 2800000, "Box", 8],
  ["Cetirizine 10mg", [null, 20, 25, 15], 1800000, "Box", 5], ["Amoxicillin 500mg", [28, 21, null, 24], 4400000, "Box", 4], ["Omeprazole 20mg", [19, null, 14, 23], 3300000, "Box", 6],
  ["Lactulose syrup", [null, 11, 8, 13], 3000000, "Bottle", 6], ["Simvastatin 20mg", [26, 20, 23, null], 3900000, "Box", 5]];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const now = Date.now(), DAY = 86400000, title = (t) => "Pesanan " + fmtDate(t);
[84, 70, 55, 41, 27, 13].forEach((ago, k) => {
  const t = now - ago * DAY, r = k + 1, offers = [];
  db.run(`INSERT INTO rounds(id,code,title,created,closed,day) VALUES(?,?,?,?,?,?)`, [r, "sample222" + (r + 1), title(t), t, t + 2 * DAY, dayOf(t)]);
  MEDS.forEach(([n, p]) => p.forEach((base, s) => {
    if (base == null || (s === 3 && k % 3 === 1)) return;
    const pct = Math.max(1, Math.round((base - 3 + k * 0.7 + (rnd() * 6 - 3)) * 2) / 2);
    offers.push([n, s + 1, pct]);
    db.run(`INSERT INTO offers(round_id,supplier_id,medicine_id,percent,at) VALUES(?,?,?,?,?)`, [r, s + 1, idOf(n), pct, t + 3600000]);
  }));
  for (const s of new Set(offers.map((o) => o[1]))) db.run(`INSERT INTO replies(round_id,supplier_id,at) VALUES(?,?,?)`, [r, s, t + 3600000]);
  for (const [n, , price, unit, qty] of MEDS) {
    if (rnd() < 0.3) continue;
    const [, s, pct] = offers.filter((o) => o[0] === n).sort((a, b) => b[2] - a[2])[0];
    db.run(`INSERT OR IGNORE INTO orders(token,round_id,supplier_id,at) VALUES(?,?,?,?)`, [r + "-" + s, r, s, t + 2 * 3600000]);
    db.run(`INSERT INTO order_lines(order_id,medicine_id,percent,qty,unit,price_cents) SELECT id,?,?,?,?,? FROM orders WHERE token=?`, [idOf(n), pct, qty + Math.round(rnd() * 4), unit, price, r + "-" + s]);
  }
});
const CODE = "sample2229";
db.run(`INSERT INTO rounds(id,code,title,created,day) VALUES(7,?,?,?,?)`, ["hiddenday2", title(now), now - 60000, dayOf(now)]);
// two suppliers give a price instead of a discount
const PRICES = { "Cetirizine 10mg2": 1300000, "Simvastatin 20mg0": 2950000 };
for (const s of [0, 1, 2]) await api("POST", "s/" + CODE, { supplier_id: s + 1, note: s === 1 ? "Amoxicillin beli 10 gratis 1" : "",
  lines: MEDS.filter((m) => m[1][s] != null).map((m) => ({ name: s === 1 && m[0].startsWith("Para") ? "Paracetmol 500" : m[0], ...(PRICES[m[0] + s] ? { price_cents: PRICES[m[0] + s], unit: "Box" } : { percent: m[1][s] }) })) });

// ---------- two views ----------
const $ = (id) => document.getElementById(id);
let code = CODE;
async function show(which) {
  $("t-shop").setAttribute("aria-pressed", which === "shop"); $("t-sup").setAttribute("aria-pressed", which === "sup");
  $("shop").hidden = which !== "shop"; $("sup").hidden = which !== "sup";
  if (which === "sup") await mountSupplier($("sup"), { api, code });
  else dispatchEvent(new Event("hashchange"));
}
$("t-shop").onclick = () => show("shop");
$("t-sup").onclick = () => show("sup");
try { localStorage.removeItem("offers:" + CODE); } catch {}
if (!location.hash) { try { history.replaceState(null, "", "#orders"); } catch { location.hash = "orders"; } }
$("wait").remove();
await mountAdmin($("shop"), { api, base: "https://your-pharmacy.example", demo: true, onLink: (c) => { code = c; show("sup"); } });
