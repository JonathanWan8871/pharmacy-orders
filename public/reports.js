import { h, busy } from "./common.js";
import { isPrice, lineTotal as paid } from "./offers.js";
import { t, units, fmtDate } from "./i18n.js";

const DAY = 86400000;
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const pc = (n) => (n == null ? "-" : (Math.round(n * 10) / 10) + "%");
// (Map.groupBy is missing on older phones)
const groupBy = (a, f) => a.reduce((m, x) => m.set(f(x), [...(m.get(f(x)) || []), x]), new Map());
let period = "3m"; // remembered while the page is open

const PERIODS = [["month", "This month"], ["3m", "3 months"], ["year", "1 year"], ["all", "All"]];
function range() {
  const now = new Date(), to = Date.now() + DAY;
  if (period === "month") return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), to];
  if (period === "3m") return [new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()).getTime(), to];
  if (period === "year") return [new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()).getTime(), to];
  return [0, to];
}

export async function reportsPage(el, { api, money, demo }) {
  const [from, to] = range();
  const d = await api("GET", `report?from=${from}&to=${to}`);
  const supName = new Map(d.suppliers.map((s) => [s.id, s.name])), medName = new Map(d.medicines.map((m) => [m.id, m.name]));
  const full = (l) => l.qty * l.price_cents;
  // Discounts and prices from suppliers are different things: percentages never include price offers.
  const cuts = d.offers.filter((o) => !isPrice(o)), cutLines = d.lines.filter((l) => !l.net), fixedLines = d.lines.length - cutLines.length;
  const priced = d.lines.filter((l) => l.price_cents != null), missing = d.lines.length - priced.length;
  const sum = (a, f) => a.reduce((x, l) => x + f(l), 0);
  const spent = sum(priced, paid), saved = sum(priced.filter((l) => !l.net), (l) => full(l) - paid(l));

  // the best discount for each medicine in each round
  const best = new Map();
  for (const o of cuts) { const k = o.round_id + ":" + o.medicine_id; best.set(k, Math.max(best.get(k) ?? -1, o.percent)); }

  const seg = h("div.seg.noprint", null, PERIODS.map(([k, label]) => h("button", { "aria-pressed": String(k === period), onclick: () => { period = k; reportsPage(el, { api, money, demo }).catch(() => {}); } }, t(label))));
  const head = [h("h1", null, t("Reports")), h("div", null, seg)];
  if (!d.offers.length && !d.lines.length) return el.replaceChildren(...head, h("p", null, t("Nothing here for this period yet. Reports fill up as suppliers reply and you send orders.")));

  // ---- discount trend: one line, chosen by medicine and supplier ----
  const pickMed = h("select", { id: "r-med" }, h("option", { value: "" }, t("All medicines")),
    [...new Set(d.offers.map((o) => o.medicine_id))].sort((a, b) => medName.get(a).localeCompare(medName.get(b))).map((m) => h("option", { value: m }, medName.get(m))));
  const pickSup = h("select", { id: "r-sup" }, h("option", { value: "" }, t("Best of all suppliers")),
    [...new Set(d.offers.map((o) => o.supplier_id))].sort((a, b) => supName.get(a).localeCompare(supName.get(b))).map((s) => h("option", { value: s }, supName.get(s))));
  const chartBox = h("div");
  function drawTrend() {
    const m = +pickMed.value || null, s = +pickSup.value || null, points = [];
    for (const r of d.rounds) {
      const offers = cuts.filter((o) => o.round_id === r.id && (!m || o.medicine_id === m) && (!s || o.supplier_id === s));
      if (!offers.length) continue;
      const v = s ? avg(offers.map((o) => o.percent)) : avg([...new Set(offers.map((o) => o.medicine_id))].map((x) => best.get(r.id + ":" + x)));
      const who = m && !s ? offers.filter((o) => o.percent === v).map((o) => supName.get(o.supplier_id)).join(", ") : "";
      points.push({ x: r.created, y: v, title: r.title, who });
    }
    const what = s ? (m ? t("{0}: discount for {1}", supName.get(s), medName.get(m)) : t("{0}: average discount for all medicines", supName.get(s)))
      : m ? t("Best discount for {0}", medName.get(m)) : t("Average best discount for all medicines");
    chartBox.replaceChildren(h("p", null, h("b", null, what)), points.length ? lineChart(points, what) : h("p", null, t("No discounts for this choice, only prices.")),
      points.length > 0 && h("details", null, h("summary", null, t("Show as a table")), h("div.scroll", null, h("table", null, h("thead", null, h("tr", null, h("th", null, t("Order")), h("th.num", null, t("Discount")), h("th", null, t("Supplier")))),
        h("tbody", null, points.map((p) => h("tr", null, h("td", null, p.title), h("td.num", null, pc(p.y)), h("td", null, p.who || (s ? supName.get(s) : t("various"))))))))) || "", ...priceTrend(m, s));
  }
  // The price itself, for one medicine: the lowest per order, in the unit most often used.
  function priceTrend(m, s) {
    const offers = d.offers.filter((o) => m && isPrice(o) && o.medicine_id === m && (!s || o.supplier_id === s));
    if (!offers.length) return [];
    const [unit] = [...groupBy(offers, (o) => t(o.unit))].sort((a, b) => b[1].length - a[1].length)[0];
    const points = d.rounds.flatMap((r) => {
      const x = offers.filter((o) => o.round_id === r.id && t(o.unit) === unit).sort((a, b) => a.price_cents - b.price_cents)[0];
      return x ? [{ x: r.created, y: x.price_cents, title: r.title, who: supName.get(x.supplier_id) }] : [];
    });
    const what = t("Lowest price for {0}, per {1}", medName.get(m), unit.toLowerCase());
    return [h("p", { style: "margin-top:22px" }, h("b", null, what)), lineChart(points, what, money),
      h("details", null, h("summary", null, t("Show as a table")), table(["Order", "#Price", "Supplier"], points.map((p) => [p.title, money(p.y), p.who])))];
  }
  pickMed.addEventListener("change", drawTrend); pickSup.addEventListener("change", drawTrend);

  // ---- suppliers ----
  const sup = d.suppliers.map((s) => {
    const offers = d.offers.filter((o) => o.supplier_id === s.id && !isPrice(o)), lines = d.lines.filter((l) => l.supplier_id === s.id);
    return { name: s.name, active: s.active, replied: d.replies.filter((r) => r.supplier_id === s.id).length, avg: avg(offers.map((o) => o.percent)),
      wins: offers.filter((o) => o.percent === best.get(o.round_id + ":" + o.medicine_id)).length, offers: offers.length,
      orders: new Set(lines.map((l) => l.order_id)).size, spent: sum(lines.filter((l) => l.price_cents != null), paid) };
  }).filter((s) => s.offers || s.replied || s.orders || s.active).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
  const top = Math.max(...sup.map((s) => s.avg || 0), 1);

  // ---- medicines bought ----
  const meds = [...groupBy(d.lines, (l) => l.medicine_id)].map(([m, ls]) => ({
    name: medName.get(m), last: ls[0], times: ls.length,
    qty: [...groupBy(ls, (l) => t(l.unit))].map(([u, x]) => units(sum(x, (l) => l.qty), u)).join(", "),
    spent: ls.some((l) => l.price_cents != null) ? sum(ls.filter((l) => l.price_cents != null), paid) : null,
    top: ls.filter((l) => !l.net).reduce((a, b) => (a && a.percent >= b.percent ? a : b), null),
  })).sort((a, b) => (b.spent ?? -1) - (a.spent ?? -1) || a.name.localeCompare(b.name));

  const table = (heads, rows) => h("div.scroll", null, h("table", null, h("thead", null, h("tr", null, heads.map((x) => h(x[0] === "#" ? "th.num" : "th", null, t(x.replace("#", "")))))),
    h("tbody", null, rows.map((r) => h("tr", null, r.map((c, i) => h(heads[i][0] === "#" ? "td.num" : "td", null, c)))))));

  const csvBtn = h("button", { onclick: () => busy(csvBtn, async () => {
    const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replaceAll('"', '""') + '"'; };
    const iso = (ms) => { const x = new Date(ms); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
    const rows = [[t("Date"), t("Supplier"), t("Medicine"), t("Quantity"), t("Unit"), t("Discount %"), t("Price for 1"), t("Total after discount")],
      ...d.lines.map((l) => [iso(l.at), supName.get(l.supplier_id), medName.get(l.medicine_id), l.qty, t(l.unit), l.net ? "" : l.percent, l.price_cents == null ? "" : (l.price_cents / 100).toFixed(2), l.price_cents == null ? "" : (paid(l) / 100).toFixed(2)])];
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
    h("a", { href: url, download: `${t("purchases")}-${iso(Date.now())}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }) }, t("Download for Excel"));

  let shown = 30;
  const history = h("div.stack");
  const drawHistory = () => history.replaceChildren(table(["Date", "Medicine", "Supplier", "#Quantity", "#Discount", "#Price for 1", "#Total paid"],
    d.lines.slice(0, shown).map((l) => [fmtDate(l.at), medName.get(l.medicine_id), supName.get(l.supplier_id), units(l.qty, l.unit), l.net ? "-" : l.percent + "%", l.price_cents == null ? "-" : money(l.price_cents), l.price_cents == null ? "-" : money(paid(l))])),
    d.lines.length > shown ? h("div", null, h("button", { onclick: () => { shown = Infinity; drawHistory(); } }, t("Show all {0}", d.lines.length))) : "");
  drawHistory();

  const tile = (label, v, note) => h("div", null, h("span.hint", null, label), h("strong", null, v), note && h("span.small.hint", null, note));
  el.replaceChildren(...head,
    h("div.tiles", null, tile(t("Total paid"), priced.length ? money(spent) : "-"), tile(t("Saved by discounts"), priced.length ? money(saved) : "-"),
      tile(t("Average discount bought at"), pc(avg(cutLines.map((l) => l.percent)))), tile(t("Orders sent"), String(new Set(d.lines.map((l) => l.order_id)).size))),
    missing > 0 ? h("p.hint", null, t("{0} of {1} items have no price filled in, so they are not in the totals.", missing, d.lines.length)) : "",
    fixedLines > 0 ? h("p.hint", null, t("{0} items were bought at a price from the supplier, so they are not in the discount figures.", fixedLines)) : "",
    d.offers.length ? h("section.stack", null, h("h2", null, t("Discount trend")), h("div.row.noprint", null, h("label.grow", null, t("Medicine"), pickMed), h("label.grow", null, t("Supplier"), pickSup)), chartBox) : "",
    h("section.stack", null, h("h2", null, t("Suppliers")), h("div", null, h("p", { style: "margin-bottom:6px" }, h("b", null, t("Average discount offered"))), sup.filter((s) => s.avg != null).map((s) => h("div.bar", null, h("span", null, s.name), h("i", { style: `width:${(s.avg / top) * 100}%` }), h("b.num", null, pc(s.avg))))),
      table(["Supplier", "#Replied", "#Had the best discount", "#Orders", "#Total paid"], sup.map((s) => [s.name, t("{0} of {1}", s.replied, d.rounds.length), t("{0} of {1}", s.wins, s.offers), String(s.orders), money(s.spent)]))),
    meds.length ? h("section.stack", null, h("h2", null, t("Medicines bought")), table(["Medicine", "#Bought", "#Total paid", "Last time", "Highest discount"],
      meds.map((m) => [m.name, m.qty, m.spent == null ? "-" : money(m.spent), `${m.last.net ? money(m.last.price_cents) : m.last.percent + "%"} ${supName.get(m.last.supplier_id)}, ${fmtDate(m.last.at)}`, m.top ? `${m.top.percent}% ${supName.get(m.top.supplier_id)}` : "-"]))) : "",
    d.lines.length ? h("section.stack", null, h("div.row.between", null, h("h2", null, t("Everything you bought")), !demo && h("div.row.noprint", null, csvBtn, h("button", { onclick: () => print() }, t("Print")))), history) : "");
  if (d.offers.length) drawTrend(); // after it is on the page, so the chart knows its width
}

function lineChart(points, label, fmt) {
  const axis = fmt || ((v) => v + "%"), full = fmt || pc;
  const NS = "http://www.w3.org/2000/svg";
  const s = (tag, a, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
  const svg = s("svg", { role: "img", "aria-label": label }), tip = h("div.tip", { hidden: true });
  const box = h("div.chart", null, svg, tip);
  const H = 260, L = fmt ? 104 : 52, R = 26, T = 26, B = 32;
  const high = Math.max(...points.map((p) => p.y));
  const step = fmt ? 10 ** Math.floor(Math.log10(high)) : 10; // round the top of the axis up
  const max = Math.max(fmt ? 1 : 10, Math.ceil(high / step) * step);
  let at = [];
  const draw = () => {
    const W = box.clientWidth || 600, x0 = points[0].x, x1 = points.at(-1).x;
    const X = (v) => (x1 === x0 ? (L + W - R) / 2 : L + ((v - x0) / (x1 - x0)) * (W - L - R)), Y = (v) => H - B - (v / max) * (H - T - B);
    at = points.map((p) => [X(p.x), Y(p.y)]);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const kids = [];
    for (const v of [0, max / 2, max]) kids.push(s("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: "#c9d3ce", "stroke-width": 1 }), s("text", { x: L - 8, y: Y(v) + 5, "text-anchor": "end" }, axis(v)));
    kids.push(s("polyline", { points: at.map((p) => p.join()).join(" "), fill: "none", stroke: "#0d5d62", "stroke-width": 2, "stroke-linejoin": "round" }));
    at.forEach(([x, y]) => kids.push(s("circle", { cx: x, cy: y, r: 5, fill: "#0d5d62", stroke: "#fff", "stroke-width": 2 })));
    const name = (i, anchor) => s("text", { x: at[i][0], y: H - 6, "text-anchor": anchor }, fmtDate(points[i].x, { day: "numeric", month: "short" }));
    if (points.length === 1) kids.push(name(0, "middle")); else kids.push(name(0, "start"), name(points.length - 1, "end"));
    const n = points.length - 1;
    kids.push(s("text", { x: at[n][0], y: at[n][1] - 12, "text-anchor": n ? "end" : "middle", style: "fill:var(--ink);font-weight:700" }, full(points[n].y)));
    svg.replaceChildren(...kids);
  };
  svg.addEventListener("pointermove", (e) => {
    const x = e.clientX - svg.getBoundingClientRect().left;
    let i = 0; at.forEach((p, j) => { if (Math.abs(p[0] - x) < Math.abs(at[i][0] - x)) i = j; });
    const p = points[i];
    tip.replaceChildren(h("b", null, full(p.y)), h("br"), p.title, ...(p.who ? [h("br"), p.who] : []));
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    tip.style.left = Math.max(half, Math.min(box.clientWidth - half, at[i][0])) + "px"; tip.style.top = at[i][1] + "px";
  });
  svg.addEventListener("pointerleave", () => { tip.hidden = true; });
  const ro = new ResizeObserver(draw); ro.observe(box);
  requestAnimationFrame(draw);
  return box;
}
