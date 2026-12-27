import { SCHEMA, UPGRADES } from "./schema.js";
import { tr, LANGS, DEFAULT_LANG } from "../public/i18n.js";
import { dayOf, dayBefore, dayEnd, dayName } from "../public/day.js";
import { nameKey, cleanName } from "../public/names.js";

// Lists are passed to SQL as one JSON value (json_each) so that a long list is
// still one query: Cloudflare's free plan limits queries and values per request.

class Oops extends Error {
  constructor(status, message, ...args) { super(message); this.status = status; this.args = args; }
}
const bad = (m, ...args) => { throw new Oops(400, m, ...args); };
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

const DAY = 86400000;
const SESSION_DAYS = 180;
const DEFAULTS = { name: "", currency: "", units: ["Box", "Strip", "Bottle"] };

// ---------- small helpers ----------
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

function linkCode() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789"; // no look-alikes (i, l, o, 0, 1)
  let out = "";
  while (out.length < 10) for (const b of crypto.getRandomValues(new Uint8Array(16))) {
    if (b < 248 && out.length < 10) out += abc[b % 31];
  }
  return out;
}

// 10,000 rounds keeps login inside the free plan's CPU limit; guessing is also rate-limited.
async function hashPassword(pw, salt = randomHex(16)) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", iterations: 10000, salt: new TextEncoder().encode(salt) }, key, 256);
  return `${salt}:${hex(bits)}`;
}
async function passwordOk(pw, stored) {
  const a = await hashPassword(String(pw ?? ""), stored.split(":")[0]);
  let diff = a.length ^ stored.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ stored.charCodeAt(i);
  return diff === 0;
}

const int = (v, min, max, what) =>
  Number.isInteger(v) && v >= min && v <= max ? v : bad(what || "Please check your entry.");
// Discounts may have up to 2 decimals (12.5).
const okPct = (v) => typeof v === "number" && v >= 0 && v <= 100 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const pct = (v, name) => (okPct(v) ? v : bad("Please check the discount for {0}.", name));
const price = (v) => (v == null ? null : int(v, 0, 1e13, "Please check the price."));

async function body(req) {
  if (!(req.headers.get("content-type") || "").includes("application/json")) bad("Bad request.");
  const text = await req.text();
  if (text.length > 400000) throw new Oops(413, "That is too much to send at once.");
  let data;
  try { data = JSON.parse(text); } catch { bad("Bad request."); }
  return data && typeof data === "object" ? data : bad("Bad request.");
}

const all = async (st) => (await st.all()).results;

async function getSettings(db) {
  const rows = await all(db.prepare(`SELECT key, value FROM settings`));
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    pw: s.pw, link: s.link, name: s.name ?? DEFAULTS.name, currency: s.currency ?? DEFAULTS.currency,
    lang: LANGS[s.lang] ? s.lang : DEFAULT_LANG,
    units: s.units ? JSON.parse(s.units) : DEFAULTS.units,
  };
}
const setSetting = (db, k, v) =>
  db.prepare(`INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2`).bind(k, v);

function settingsWrites(db, b) {
  const out = [];
  if (b.name !== undefined) out.push(setSetting(db, "name", cleanName(b.name) || bad("Please type the pharmacy name.")));
  if (b.currency !== undefined) out.push(setSetting(db, "currency", cleanName(b.currency).slice(0, 6)));
  if (b.lang !== undefined) out.push(setSetting(db, "lang", LANGS[b.lang] ? b.lang : bad("Please check your entry.")));
  if (b.units !== undefined) {
    if (!Array.isArray(b.units)) bad("Please check your entry.");
    const units = [...new Set(b.units.map((u) => cleanName(u).slice(0, 20)).filter(Boolean))].slice(0, 20);
    out.push(setSetting(db, "units", JSON.stringify(units.length ? units : DEFAULTS.units)));
  }
  return out;
}
const newPassword = (p) =>
  typeof p === "string" && p.length >= 8 && p.length <= 200 ? hashPassword(p) : bad("The password needs at least 8 characters.");

// ---------- login ----------
const cookieToken = (req) => /(?:^|;\s*)sid=([0-9a-f]{64})/.exec(req.headers.get("cookie") || "")?.[1];

export async function cookieAuth(req, db) {
  const t = cookieToken(req);
  if (!t) return false;
  return !!(await db.prepare(`SELECT 1 ok FROM sessions WHERE token_hash=? AND expires>?`).bind(await sha(t), Date.now()).first());
}
async function startSession(req, db) {
  const token = randomHex(32), now = Date.now();
  await db.batch([
    db.prepare(`DELETE FROM sessions WHERE expires<?`).bind(now),
    db.prepare(`INSERT INTO sessions(token_hash,expires) VALUES(?,?)`).bind(await sha(token), now + SESSION_DAYS * DAY),
  ]);
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return { "set-cookie": `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}` };
}

// ---------- supplier side (no login; the link's code is the key) ----------
const orderTitle = (day, lang) => tr(lang, "Order {0}", dayName(day, lang === "id" ? "id-ID" : "en-GB"));

// The permanent link always leads to one day's order. It is only written when the first supplier replies,
// so days without replies leave nothing behind.
async function dayRound(db, day, lang, create) {
  const find = () => db.prepare(`SELECT id, title, closed, day FROM rounds WHERE day=?`).bind(day).first();
  const found = await find();
  if (found || !create) return found || { title: orderTitle(day, lang), closed: null, day };
  await db.prepare(`INSERT INTO rounds(code,title,created,day) VALUES(?,?,?,?) ON CONFLICT(day) DO NOTHING`)
    .bind(linkCode(), orderTitle(day, lang), Math.min(Date.now(), dayEnd(day) - 1), day).run();
  return find();
}

async function supplierApi(req, db, code) {
  const own = await getSettings(db), daily = code === own.link;
  let round = daily ? await dayRound(db, dayOf(), own.lang) : await db.prepare(`SELECT id, title, closed FROM rounds WHERE code=? AND day IS NULL`).bind(code).first();
  if (!round) throw new Oops(404, "This link does not work. Please ask the pharmacy for a new link.");

  if (req.method === "GET") {
    const s = own;
    if (round.closed) return json({ lang: s.lang, pharmacy: s.name, title: round.title, day: round.day, closed: true });
    // Never send other suppliers' discounts here: everyone with the link can read this.
    const [suppliers, medicines, aliases] = await Promise.all([
      all(db.prepare(`SELECT id, name FROM suppliers WHERE active=1 ORDER BY name COLLATE NOCASE`)),
      all(db.prepare(`SELECT id, name FROM medicines WHERE active=1 AND status='ok' ORDER BY name COLLATE NOCASE`)),
      all(db.prepare(`SELECT medicine_id, name FROM aliases`)),
    ]);
    const byId = new Map(medicines.map((m) => [m.id, { name: m.name }]));
    for (const a of aliases) { const m = byId.get(a.medicine_id); if (m) (m.other ||= []).push(a.name); }
    return json({ lang: s.lang, pharmacy: s.name, title: round.title, day: round.day, closed: false, suppliers, currency: s.currency, units: s.units, medicines: [...byId.values()] });
  }
  if (req.method !== "POST") throw new Oops(405, "Not allowed.");

  const b = await body(req);
  // A page opened before midnight and sent just after it still belongs to the day it shows.
  if (daily && b.day === dayBefore(round.day)) round = await dayRound(db, b.day, own.lang);
  if (round.closed) throw new Oops(409, "This order is already closed. Please contact the pharmacy.");
  const sup = Number.isInteger(b.supplier_id) &&
    (await db.prepare(`SELECT id FROM suppliers WHERE id=? AND active=1`).bind(b.supplier_id).first());
  if (!sup) bad("Please choose your name again.");
  if (!Array.isArray(b.lines) || b.lines.length > 500) bad("Please add at least one medicine.");

  const lines = new Map();
  for (const l of b.lines) {
    const name = cleanName(l?.name), k = nameKey(name);
    if (!k) bad("One medicine has no name.");
    lines.delete(k);
    if (l.price_cents != null) {
      const unit = cleanName(l.unit).slice(0, 20) || bad("Please choose a unit.");
      if (!Number.isInteger(l.price_cents) || l.price_cents < 1 || l.price_cents > 1e13) bad("Please check the price for {0}.", name);
      lines.set(k, { k, name, p: 0, c: l.price_cents, u: unit });
    } else lines.set(k, { k, name, p: pct(l.percent, name), c: null, u: null });
  }
  const removed = (Array.isArray(b.removed) ? b.removed.slice(0, 500) : []).map(nameKey).filter((k) => k && !lines.has(k));
  if (!lines.size && !removed.length) bad("Please add at least one medicine.");
  const note = String(b.note ?? "").trim().slice(0, 500);
  const L = JSON.stringify([...lines.values()]), now = Date.now();
  if (daily && !round.id) round = await dayRound(db, round.day, own.lang, true);

  await db.batch([
    // Names we have never seen are kept as 'new' for the pharmacy to check.
    db.prepare(`INSERT INTO medicines(name,key,status)
      SELECT value->>'name', value->>'k', 'new' FROM json_each(?1)
      WHERE value->>'k' NOT IN (SELECT key FROM aliases)
      ON CONFLICT(key) DO UPDATE SET active=1, status='new' WHERE active=0`).bind(L),
    db.prepare(`DELETE FROM offers WHERE round_id=?1 AND supplier_id=?2 AND medicine_id IN (
      SELECT COALESCE((SELECT medicine_id FROM aliases WHERE key=j.value),(SELECT id FROM medicines WHERE key=j.value))
      FROM json_each(?3) j)`).bind(round.id, sup.id, JSON.stringify(removed)),
    db.prepare(`INSERT INTO offers(round_id,supplier_id,medicine_id,percent,at,price_cents,unit)
      SELECT ?1, ?2, COALESCE((SELECT medicine_id FROM aliases WHERE key=j.value->>'k'),(SELECT id FROM medicines WHERE key=j.value->>'k')),
        j.value->>'p', ?3, j.value->>'c', j.value->>'u' FROM json_each(?4) j WHERE true
      ON CONFLICT(round_id,supplier_id,medicine_id) DO UPDATE SET
        at=CASE WHEN percent=excluded.percent AND price_cents IS excluded.price_cents AND unit IS excluded.unit THEN at ELSE excluded.at END,
        percent=excluded.percent, price_cents=excluded.price_cents, unit=excluded.unit`)
      .bind(round.id, sup.id, now, L),
    db.prepare(`INSERT INTO replies(round_id,supplier_id,at,note) VALUES(?,?,?,?)`).bind(round.id, sup.id, now, note),
  ]);
  return json({ ok: true, count: lines.size, day: round.day });
}

// ---------- pharmacy side (login needed) ----------
async function medicineList(db) {
  const [meds, aliases] = await Promise.all([
    all(db.prepare(`SELECT id, name, status FROM medicines WHERE active=1 ORDER BY name COLLATE NOCASE`)),
    all(db.prepare(`SELECT medicine_id, name FROM aliases ORDER BY name`)),
  ]);
  const byId = new Map(meds.map((m) => [m.id, { ...m, other: [] }]));
  for (const a of aliases) byId.get(a.medicine_id)?.other.push(a.name);
  return [...byId.values()];
}

async function roundDetail(db, id) {
  const q = (sql) => db.prepare(sql).bind(id);
  const [round, suppliers, replies, offers, medicines, picks, orders, lines, last] = (await db.batch([
    q(`SELECT id, code, title, created, closed, day FROM rounds WHERE id=?`),
    q(`SELECT id, name, phone, active FROM suppliers WHERE active=1
       OR id IN (SELECT supplier_id FROM replies WHERE round_id=?1) ORDER BY name COLLATE NOCASE`),
    q(`SELECT supplier_id, at, note FROM replies WHERE round_id=? ORDER BY at`),
    q(`SELECT supplier_id, medicine_id, percent, price_cents, unit, at FROM offers WHERE round_id=?`),
    q(`SELECT id, name, status FROM medicines WHERE id IN (SELECT medicine_id FROM offers WHERE round_id=?1
       UNION SELECT l.medicine_id FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.round_id=?1)`),
    q(`SELECT medicine_id, supplier_id, qty, unit, price_cents FROM picks WHERE round_id=?`),
    q(`SELECT id, supplier_id, at FROM orders WHERE round_id=? AND cancelled IS NULL ORDER BY at`),
    q(`SELECT l.order_id, l.medicine_id, l.percent, l.qty, l.unit, l.price_cents, l.net FROM order_lines l
       JOIN orders o ON o.id=l.order_id WHERE o.round_id=? AND o.cancelled IS NULL ORDER BY l.id`),
    // Unit and normal price used last time, so they need not be typed again. (MAX makes SQLite return the newest row.)
    q(`SELECT l.medicine_id, l.unit, l.price_cents, MAX(l.id) newest FROM order_lines l JOIN orders o ON o.id=l.order_id
       WHERE o.cancelled IS NULL AND l.net=0 AND l.medicine_id IN (SELECT medicine_id FROM offers WHERE round_id=?)
       GROUP BY l.medicine_id, l.unit ORDER BY newest DESC`),
  ])).map((r) => r.results);
  if (!round[0]) throw new Oops(404, "That order was not found.");
  const out = {
    round: round[0], suppliers, replies, offers, medicines, picks, last,
    orders: orders.map((o) => ({ ...o, lines: lines.filter((l) => l.order_id === o.id) })),
  };
  if (medicines.some((m) => m.status === "new")) out.catalog = (await medicineList(db)).filter((m) => m.status === "ok");
  return out;
}

async function placeOrder(db, roundId, b) {
  int(b.supplier_id, 1, 1e12);
  if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > 500) bad("Put how many you need first.");
  const seen = new Set();
  const lines = b.lines.map((l) => {
    const m = int(l?.medicine_id, 1, 1e12);
    if (seen.has(m)) bad("The same medicine is in the order twice.");
    seen.add(m);
    return { m, q: int(l.qty, 1, 100000, "Please check how many you need."), u: cleanName(l.unit).slice(0, 20) || bad("Please choose a unit."),
      c: price(l.price_cents), p: okPct(l.percent) ? l.percent : bad("Please check the discount."),
      // n=1: the supplier gave a price, and c is that price
      n: l.net ? 1 : 0 };
  });
  const L = JSON.stringify(lines), token = randomHex(12);
  // The order is only written if every discount is still what the boss saw,
  // and none of these medicines was already ordered in this round.
  const [, , , placed] = await db.batch([
    db.prepare(`INSERT INTO orders(token,round_id,supplier_id,at) SELECT ?1,?2,?3,?4 WHERE
      (SELECT COUNT(*) FROM json_each(?5) j JOIN offers f ON f.round_id=?2 AND f.supplier_id=?3
         AND f.medicine_id=j.value->>'m' AND f.percent=j.value->>'p'
         AND ((j.value->>'n'=0 AND f.price_cents IS NULL) OR (j.value->>'n'=1 AND f.price_cents=j.value->>'c' AND f.unit=j.value->>'u'))) = ?6
      AND NOT EXISTS (SELECT 1 FROM json_each(?5) j JOIN order_lines l ON l.medicine_id=j.value->>'m'
         JOIN orders o ON o.id=l.order_id WHERE o.round_id=?2 AND o.cancelled IS NULL)`)
      .bind(token, roundId, b.supplier_id, Date.now(), L, lines.length),
    db.prepare(`INSERT INTO order_lines(order_id,medicine_id,percent,qty,unit,price_cents,net)
      SELECT o.id, j.value->>'m', j.value->>'p', j.value->>'q', j.value->>'u', j.value->>'c', j.value->>'n'
      FROM orders o, json_each(?2) j WHERE o.token=?1`).bind(token, L),
    db.prepare(`DELETE FROM picks WHERE round_id=?1 AND medicine_id IN (SELECT value->>'m' FROM json_each(?2))
      AND EXISTS (SELECT 1 FROM orders WHERE token=?3)`).bind(roundId, L, token),
    db.prepare(`SELECT id FROM orders WHERE token=?`).bind(token),
  ]);
  if (!placed.results[0]) throw new Oops(409, "Something changed: an offer was updated or already ordered. Please check the list and try again.");
  return json({ id: placed.results[0].id });
}

async function mergeMedicine(db, from, into) {
  if (from === into) bad("Please choose a different medicine.");
  const n = await db.prepare(`SELECT COUNT(*) n FROM medicines WHERE id IN (?,?)`).bind(from, into).first("n");
  if (n !== 2) throw new Oops(404, "That medicine was not found.");
  const q = (sql) => db.prepare(sql).bind(from, into);
  await db.batch([
    // If one supplier gave both names in one round, the later discount stays.
    q(`DELETE FROM offers WHERE medicine_id=?2 AND EXISTS (SELECT 1 FROM offers x WHERE x.medicine_id=?1
       AND x.round_id=offers.round_id AND x.supplier_id=offers.supplier_id AND x.at>=offers.at)`),
    q(`UPDATE OR IGNORE offers SET medicine_id=?2 WHERE medicine_id=?1`),
    db.prepare(`DELETE FROM offers WHERE medicine_id=?`).bind(from),
    db.prepare(`DELETE FROM picks WHERE medicine_id=?`).bind(from),
    q(`UPDATE order_lines SET medicine_id=?2 WHERE medicine_id=?1`),
    q(`UPDATE aliases SET medicine_id=?2 WHERE medicine_id=?1`),
    // Remembered, so the same wording is recognised next time.
    q(`INSERT INTO aliases(key,name,medicine_id) SELECT key,name,?2 FROM medicines WHERE id=?1
       ON CONFLICT(key) DO UPDATE SET medicine_id=?2`),
    db.prepare(`DELETE FROM medicines WHERE id=?`).bind(from),
  ]);
}

async function saveMedicine(db, id, b) {
  const name = cleanName(b.name), key = nameKey(name);
  if (!key) bad("Please type the medicine name.");
  const other = [...new Map((Array.isArray(b.other) ? b.other : []).slice(0, 50)
    .map((n) => [nameKey(n), cleanName(n)]).filter(([k]) => k && k !== key))].map(([k, n]) => ({ k, n }));
  const O = JSON.stringify(other), K = JSON.stringify([key, ...other.map((o) => o.k)]);
  const clash = await db.prepare(`SELECT name FROM medicines WHERE id<>?1 AND key IN (SELECT value FROM json_each(?2))
    UNION SELECT name FROM aliases WHERE medicine_id<>?1 AND key IN (SELECT value FROM json_each(?2)) LIMIT 1`).bind(id, K).first();
  if (clash) throw new Oops(409, '"{0}" is already used by another medicine.', clash.name);
  await db.batch([
    db.prepare(`UPDATE medicines SET name=?, key=?, status='ok' WHERE id=?`).bind(name, key, id),
    db.prepare(`DELETE FROM aliases WHERE medicine_id=?`).bind(id),
    db.prepare(`INSERT INTO aliases(key,name,medicine_id) SELECT value->>'k', value->>'n', ?1 FROM json_each(?2)`).bind(id, O),
  ]);
}

const supplierFields = (b) => {
  const name = cleanName(b.name), phone = String(b.phone ?? "").replace(/\D/g, "").slice(0, 15);
  if (!nameKey(name)) bad("Please type the supplier's name.");
  if (phone.startsWith("0")) bad("Start the phone number with the country code, for example 62 for Indonesia.");
  return { name, key: nameKey(name), phone };
};

async function report(db, from, to) {
  const [lines, offers, replies, rounds, suppliers, medicines] = (await db.batch([
    db.prepare(`SELECT o.id order_id, o.at, o.supplier_id, l.medicine_id, l.percent, l.qty, l.unit, l.price_cents, l.net
      FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.cancelled IS NULL AND o.at>=?1 AND o.at<?2 ORDER BY o.at DESC, l.id`).bind(from, to),
    db.prepare(`SELECT f.round_id, f.supplier_id, f.medicine_id, f.percent, f.price_cents, f.unit FROM offers f
      JOIN rounds r ON r.id=f.round_id WHERE r.created>=?1 AND r.created<?2`).bind(from, to),
    db.prepare(`SELECT DISTINCT p.round_id, p.supplier_id FROM replies p JOIN rounds r ON r.id=p.round_id
      WHERE r.created>=?1 AND r.created<?2`).bind(from, to),
    db.prepare(`SELECT id, title, created FROM rounds WHERE created>=?1 AND created<?2 ORDER BY created`).bind(from, to),
    db.prepare(`SELECT id, name, active FROM suppliers ORDER BY name COLLATE NOCASE`),
    db.prepare(`SELECT id, name FROM medicines`),
  ])).map((r) => r.results);
  return json({ lines, offers, replies, rounds, suppliers, medicines });
}

async function adminApi(req, db, path) {
  const m = req.method, url = new URL(req.url);
  const [what, idText, action] = path.split("/");
  const id = /^\d{1,12}$/.test(idText || "") ? +idText : null;
  const route = `${m} ${what}${idText ? "/:id" : ""}${action ? "/" + action : ""}`;
  if (idText && id === null) throw new Oops(404, "Not found.");

  switch (route) {
    case "GET rounds":
      return json(await all(db.prepare(`SELECT r.id, r.title, r.created, r.closed, r.day,
        (SELECT COUNT(DISTINCT supplier_id) FROM replies WHERE round_id=r.id) replied,
        (SELECT COUNT(DISTINCT medicine_id) FROM offers WHERE round_id=r.id) medicines,
        (SELECT COUNT(*) FROM orders WHERE round_id=r.id AND cancelled IS NULL) orders
        FROM rounds r ORDER BY COALESCE(r.day, date(r.created/1000, 'unixepoch', '+7 hours')) DESC, r.created DESC LIMIT 200`)));
    case "POST rounds": {
      const b = await body(req);
      const r = await db.prepare(`INSERT INTO rounds(code,title,created) VALUES(?,?,?) RETURNING id`)
        .bind(linkCode(), cleanName(b.title) || "Order", Date.now()).first();
      return json(r);
    }
    case "GET rounds/:id": return json(await roundDetail(db, id));
    case "PATCH rounds/:id": {
      const b = await body(req);
      if (b.title !== undefined) await db.prepare(`UPDATE rounds SET title=? WHERE id=?`).bind(cleanName(b.title) || bad("Please type a name."), id).run();
      if (b.closed !== undefined) await db.prepare(`UPDATE rounds SET closed=? WHERE id=?`).bind(b.closed ? Date.now() : null, id).run();
      return json({ ok: true });
    }
    case "PUT rounds/:id/pick": {
      const b = await body(req);
      await db.prepare(`INSERT INTO picks(round_id,medicine_id,supplier_id,qty,unit,price_cents) VALUES(?1,?2,?3,?4,?5,?6)
        ON CONFLICT(round_id,medicine_id) DO UPDATE SET supplier_id=?3, qty=?4, unit=?5, price_cents=?6`)
        .bind(id, int(b.medicine_id, 1, 1e12), b.supplier_id == null ? null : int(b.supplier_id, 1, 1e12),
          int(b.qty, 0, 100000, "Please check how many you need."), cleanName(b.unit).slice(0, 20), price(b.price_cents)).run();
      return json({ ok: true });
    }
    case "POST rounds/:id/orders": return placeOrder(db, id, await body(req));
    case "POST orders/:id/cancel":
      await db.prepare(`UPDATE orders SET cancelled=? WHERE id=? AND cancelled IS NULL`).bind(Date.now(), id).run();
      return json({ ok: true });

    case "GET suppliers": return json(await all(db.prepare(`SELECT id, name, phone FROM suppliers WHERE active=1 ORDER BY name COLLATE NOCASE`)));
    case "POST suppliers": {
      const s = supplierFields(await body(req));
      // Adding a removed supplier again brings back their history.
      const r = await db.prepare(`INSERT INTO suppliers(name,key,phone) VALUES(?1,?2,?3)
        ON CONFLICT(key) DO UPDATE SET active=1, name=?1, phone=?3 WHERE active=0 RETURNING id`).bind(s.name, s.key, s.phone).first();
      if (!r) throw new Oops(409, "{0} is already in your list.", s.name);
      return json(r);
    }
    case "PATCH suppliers/:id": {
      const s = supplierFields(await body(req));
      if (await db.prepare(`SELECT 1 x FROM suppliers WHERE key=? AND id<>?`).bind(s.key, id).first())
        throw new Oops(409, "The name {0} is already used. If that supplier was removed, add them again instead.", s.name);
      await db.prepare(`UPDATE suppliers SET name=?, key=?, phone=? WHERE id=?`).bind(s.name, s.key, s.phone, id).run();
      return json({ ok: true });
    }
    case "DELETE suppliers/:id":
      await db.prepare(`UPDATE suppliers SET active=0 WHERE id=?`).bind(id).run();
      return json({ ok: true });

    case "GET medicines": return json(await medicineList(db));
    case "POST medicines": {
      const b = await body(req);
      const names = [...new Map((Array.isArray(b.names) ? b.names.slice(0, 5000).reverse() : []) // reversed: the first spelling wins
        .map((n) => [nameKey(n), cleanName(n)]).filter(([k]) => k))].map(([k, n]) => ({ k, n })).reverse();
      if (!names.length) bad("Please type at least one medicine name.");
      const r = await all(db.prepare(`INSERT INTO medicines(name,key) SELECT value->>'n', value->>'k' FROM json_each(?1)
        WHERE value->>'k' NOT IN (SELECT key FROM aliases)
        ON CONFLICT(key) DO UPDATE SET active=1, status='ok', name=excluded.name WHERE active=0 OR status='new' RETURNING id`)
        .bind(JSON.stringify(names)));
      return json({ added: r.length, skipped: names.length - r.length });
    }
    case "PATCH medicines/:id": await saveMedicine(db, id, await body(req)); return json({ ok: true });
    case "POST medicines/:id/confirm":
      await db.prepare(`UPDATE medicines SET status='ok' WHERE id=?`).bind(id).run();
      return json({ ok: true });
    case "POST medicines/:id/merge":
      await mergeMedicine(db, id, int((await body(req)).into, 1, 1e12));
      return json({ ok: true });
    case "DELETE medicines/:id":
      await db.batch([
        db.prepare(`UPDATE medicines SET active=0 WHERE id=?`).bind(id),
        db.prepare(`DELETE FROM aliases WHERE medicine_id=?`).bind(id),
      ]);
      return json({ ok: true });

    case "GET report": {
      const from = +url.searchParams.get("from"), to = +url.searchParams.get("to");
      if (!Number.isFinite(from) || !Number.isFinite(to)) bad("Please check the dates.");
      return report(db, from, to);
    }
    case "POST link": { // a new permanent link; the old one stops working at once
      const link = linkCode();
      await setSetting(db, "link", link).run();
      return json({ link });
    }
    case "PATCH settings": {
      const b = await body(req), writes = settingsWrites(db, b);
      if (b.new_password !== undefined) {
        const s = await getSettings(db);
        if (!(await passwordOk(b.password, s.pw))) throw new Oops(403, "The current password is not right.");
        const t = cookieToken(req);
        writes.push(setSetting(db, "pw", await newPassword(b.new_password)),
          db.prepare(`DELETE FROM sessions WHERE token_hash<>?`).bind(t ? await sha(t) : ""));
      }
      if (writes.length) await db.batch(writes);
      return json({ ok: true });
    }
  }
  throw new Oops(404, "Not found.");
}

// ---------- entry ----------
let ready;
async function prepareDb(db) {
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  if (await db.prepare(`SELECT 1 x FROM settings WHERE key='schema' AND value='3'`).first()) return;
  for (const u of UPGRADES) {
    // New databases, and a second server starting at the same moment, already have the column.
    try { await db.prepare(u).run(); } catch (e) { if (!/duplicate column/i.test(String(e?.message))) throw e; }
  }
  await db.prepare(`INSERT INTO settings(key,value) VALUES('link',?) ON CONFLICT(key) DO NOTHING`).bind(linkCode()).run();
  await setSetting(db, "schema", "3").run();
}
const ensureSchema = (db) => (ready ||= prepareDb(db).catch((e) => { ready = null; throw e; }));

export async function handleApi(req, env, auth = cookieAuth) {
  const db = env.DB, url = new URL(req.url), path = url.pathname.replace(/^\/api\//, "");
  try {
    await ensureSchema(db);
    const origin = req.headers.get("origin");
    if (req.method !== "GET" && origin && origin !== url.origin) throw new Oops(403, "Not allowed.");

    const sup = /^s\/([a-z0-9]{10})$/.exec(path);
    if (sup) return await supplierApi(req, db, sup[1]);

    if (path === "state" && req.method === "GET") {
      const [s, inn] = await Promise.all([getSettings(db), auth(req, db)]);
      if (!s.pw) return json({ setup: true, lang: s.lang });
      if (!inn) return json({ login: true, lang: s.lang, name: s.name });
      return json({ link: s.link, lang: s.lang, name: s.name, currency: s.currency, units: s.units });
    }
    if (path === "setup" && req.method === "POST") {
      const b = await body(req);
      const pw = await newPassword(b.password);
      const writes = settingsWrites(db, { name: b.name ?? "", currency: b.currency ?? "" });
      // DO NOTHING: only the first setup can set the password.
      const r = await db.prepare(`INSERT INTO settings(key,value) VALUES('pw',?) ON CONFLICT DO NOTHING RETURNING key`).bind(pw).first();
      if (!r) throw new Oops(409, "This is already set up. Please log in.");
      await db.batch(writes);
      return json({ ok: true }, 200, await startSession(req, db));
    }
    if (path === "login" && req.method === "POST") {
      const b = await body(req), ip = req.headers.get("cf-connecting-ip") || "local", now = Date.now();
      const fails = await db.prepare(`SELECT COUNT(*) n FROM login_fails WHERE ip=? AND at>?`).bind(ip, now - 900000).first("n");
      if (fails >= 10) throw new Oops(429, "Too many tries. Please wait 15 minutes.");
      const s = await getSettings(db);
      if (!s.pw || !(await passwordOk(b.password, s.pw))) {
        await db.batch([
          db.prepare(`DELETE FROM login_fails WHERE at<?`).bind(now - 900000),
          db.prepare(`INSERT INTO login_fails(ip,at) VALUES(?,?)`).bind(ip, now),
        ]);
        throw new Oops(403, "That password is not right. Please try again.");
      }
      return json({ ok: true }, 200, await startSession(req, db));
    }
    if (!(await auth(req, db))) throw new Oops(401, "Please log in again.");
    if (path === "logout" && req.method === "POST") {
      const t = cookieToken(req);
      if (t) await db.prepare(`DELETE FROM sessions WHERE token_hash=?`).bind(await sha(t)).run();
      return json({ ok: true }, 200, { "set-cookie": "sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" });
    }
    return await adminApi(req, db, path);
  } catch (e) {
    const known = e instanceof Oops;
    if (!known) console.error(e);
    let lang = DEFAULT_LANG;
    try { lang = (await getSettings(db)).lang; } catch {}
    return known ? json({ error: tr(lang, e.message, ...e.args) }, e.status)
      : json({ error: tr(lang, "Something went wrong. Please try again.") }, 500);
  }
}

const PAGE_HEADERS = {
  "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex",
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) return handleApi(req, env);
    if (url.pathname === "/") url.pathname = "/index.html";
    else if (url.pathname.startsWith("/s/")) url.pathname = "/supplier.html";
    const res = await env.ASSETS.fetch(new Request(url, req));
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(PAGE_HEADERS)) out.headers.set(k, v);
    return out;
  },
};
