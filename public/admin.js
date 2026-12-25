import { h, toast, copyText, busy } from "./common.js";
import { searchNames, similarNames } from "./names.js";
import { STARTER } from "./starter.js";
import { reportsPage } from "./reports.js";

export const fmtDate = (ms) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const fmtTime = (ms) => new Date(ms).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
const when = (ms) => (new Date(ms).toDateString() === new Date().toDateString() ? "today " : fmtDate(ms) + ", ") + fmtTime(ms);
const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const units = (n, u) => `${n} ${u.toLowerCase()}${n === 1 ? "" : /(x|s|ch|sh)$/i.test(u) ? "es" : "s"}`;
const net = (l) => (l.price_cents == null ? null : Math.round((l.qty * l.price_cents * (100 - l.percent)) / 100));

const CURRENCY = { "Asia/Kuala_Lumpur": "RM", "Asia/Kuching": "RM", "Asia/Singapore": "S$", "Asia/Jakarta": "Rp", "Asia/Manila": "₱",
  "Asia/Kolkata": "₹", "Asia/Calcutta": "₹", "Asia/Bangkok": "฿", "Asia/Hong_Kong": "HK$", "Europe/London": "£", "Africa/Lagos": "₦", "America/New_York": "$" };

export async function mountAdmin(root, { api, base, demo = false, onLink }) {
  let cfg, stopPage = () => {};
  const money = (c) => (cfg.currency ? cfg.currency + " " : "") + (c / 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ---------- dialogs ----------
  function dialog(title, ...kids) {
    const d = h("dialog", { "aria-label": title }, h("div.stack", null, h("h2", null, title), kids));
    d.addEventListener("close", () => d.remove());
    root.append(d);
    d.showModal();
    return d;
  }
  const confirmBox = (title, text, yes) => new Promise((ok) => {
    let answer = false;
    const d = dialog(title, h("p", null, text), h("div.row", null,
      h("button.main.grow", { onclick: () => { answer = true; d.close(); } }, yes),
      h("button.grow", { onclick: () => d.close() }, "No, go back")));
    d.addEventListener("close", () => ok(answer));
  });
  // A form dialog. run() may throw; the message is shown and the form stays open.
  function formBox(title, fields, saveText, run, ...extra) {
    const err = h("p.err", { role: "alert" });
    const btn = h("button.main.grow", { type: "submit" }, saveText);
    const form = h("form.stack", { onsubmit: async (e) => {
      e.preventDefault(); btn.disabled = true; err.textContent = "";
      try { await run(); d.close(); } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
    } }, fields, err, h("div.row", null, btn, h("button.grow", { type: "button", onclick: () => d.close() }, "Cancel")), extra);
    const d = dialog(title, form);
    return d;
  }

  // ---------- setup and login ----------
  function gate(state) {
    stopPage(); stopPage = () => {};
    const err = h("p.err", { role: "alert" });
    const pw = h("input", { type: "password", id: "pw", autocomplete: state.setup ? "new-password" : "current-password", required: true });
    const name = h("input", { id: "shop", required: true, autocomplete: "organization" });
    const cur = h("input", { id: "cur", value: CURRENCY[Intl.DateTimeFormat().resolvedOptions().timeZone] || "", maxlength: 6 });
    const btn = h("button.main.wide", { type: "submit" }, state.setup ? "Start" : "Log in");
    root.replaceChildren(h("form.login", { onsubmit: async (e) => {
      e.preventDefault(); btn.disabled = true; err.textContent = "";
      try {
        await api("POST", state.setup ? "setup" : "login", state.setup ? { name: name.value, currency: cur.value, password: pw.value } : { password: pw.value });
        await start();
      } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
    } },
      h("h1", null, state.setup ? "Set up your pharmacy" : state.name),
      state.setup && h("label", null, "Pharmacy name", name),
      state.setup && h("label", null, "Currency sign", cur),
      h("label", null, state.setup ? "Choose a password (at least 8 characters)" : "Password", pw),
      err, btn));
    root.querySelector("input").focus();
  }

  // ---------- frame ----------
  const TABS = [["orders", "Orders"], ["suppliers", "Suppliers"], ["medicines", "Medicines"], ["reports", "Reports"]];
  let main;
  function frame(tab) {
    main = h("main.page");
    root.replaceChildren(
      h("header.top", null, h("div", null, h("b", null, cfg.name), h("a.btn.link", { href: "#my-pharmacy" }, "Settings"))),
      h("nav.tabs", null, TABS.map(([id, t]) => h("a", { href: "#" + id, "aria-current": id === tab ? "page" : null }, t))), main);
  }
  async function route() {
    if (!cfg) return;
    stopPage(); stopPage = () => {};
    root.querySelectorAll("dialog").forEach((d) => d.remove());
    const [page, id] = (location.hash.slice(1) || "orders").split("-");
    const pages = { orders: ordersPage, order: roundPage, suppliers: suppliersPage, medicines: medicinesPage, my: settingsPage,
      reports: (el) => reportsPage(el, { api, money, demo }) };
    const go = pages[page] || ordersPage;
    frame(page === "order" ? "orders" : page);
    const el = main;
    el.append(h("p.hint", null, "Loading…"));
    scrollTo(0, 0);
    try { await go(el, +id); } catch (e) {
      if (e.status === 401) return start();
      el.replaceChildren(h("p.err", null, e.message), h("div", null, h("button", { onclick: route }, "Try again")));
    }
  }
  const go = (hash) => (location.hash === "#" + hash ? route() : (location.hash = hash));

  // ---------- orders list ----------
  async function ordersPage(el) {
    const rounds = await api("GET", "rounds");
    const add = h("button.main.wide", { style: "min-height:72px;font-size:23px", onclick: () => busy(add, async () => {
      const { id } = await api("POST", "rounds", { title: "Order " + fmtDate(Date.now()) });
      go("order-" + id);
    }) }, "Start a new order");
    el.replaceChildren(h("h1", null, "Orders"), add,
      rounds.length ? h("div.list", null, rounds.map((r) => h("a.item", { href: "#order-" + r.id },
        h("div", null, h("h3", null, r.title),
          h("p.hint", null, r.replied ? `${count(r.replied, "supplier")} replied, ${count(r.medicines, "medicine")}` : "No replies yet",
            r.orders > 0 && `, ${count(r.orders, "order")} sent`)),
        h("div.row", null, h(r.closed ? "span.pill" : "span.pill.on", null, r.closed ? "Closed" : "Open"), h("span.arrow", { "aria-hidden": "true" }, "›")))))
        : h("p.hint", null, "Tap the green button to get a link you can send to your suppliers."));
  }

  // ---------- one order: link, best offers, sending ----------
  async function roundPage(el, id) {
    let data = await api("GET", "rounds/" + id), seen = JSON.stringify(data);
    let view = "best", version = 0, alive = true;
    const picks = new Map(); // medicine_id -> what the boss filled in
    const saving = new Map(); // medicine_id -> timer
    let flying = 0;
    const loadPicks = () => { picks.clear(); for (const p of data.picks) picks.set(p.medicine_id, { ...p }); };
    loadPicks();

    const med = (i) => data.medicines.find((m) => m.id === i);
    const sup = (i) => data.suppliers.find((s) => s.id === i);
    const pick = (m) => {
      if (!picks.has(m)) {
        const l = data.last.find((x) => x.medicine_id === m);
        picks.set(m, { medicine_id: m, supplier_id: null, qty: 0, unit: l?.unit && cfg.units.includes(l.unit) ? l.unit : cfg.units[0], price_cents: l?.price_cents ?? null });
      }
      return picks.get(m);
    };
    const offersFor = (m) => data.offers.filter((o) => o.medicine_id === m).sort((a, b) => b.percent - a.percent || a.at - b.at);
    const chosen = (m) => { const o = offersFor(m); return o.find((x) => x.supplier_id === pick(m).supplier_id) || o[0]; };

    async function savePick(m) {
      clearTimeout(saving.get(m)); saving.delete(m); flying++;
      try { await api("PUT", `rounds/${id}/pick`, pick(m)); } finally { flying--; version++; }
    }
    function later(m) {
      version++;
      clearTimeout(saving.get(m));
      saving.set(m, setTimeout(() => savePick(m).catch((e) => toast(e.message)), 500));
    }
    async function reload() {
      await Promise.all([...saving.keys()].map(savePick));
      data = await api("GET", "rounds/" + id); seen = JSON.stringify(data); loadPicks(); if (alive) draw();
    }
    // New replies appear by themselves, but never while someone is typing.
    const timer = setInterval(async () => {
      const free = () => alive && !document.hidden && !saving.size && !flying && !el.contains(document.activeElement?.closest?.("input,select,textarea")) && !document.querySelector("dialog[open]");
      if (!free()) return;
      const v = version;
      try {
        const next = await api("GET", "rounds/" + id), text = JSON.stringify(next);
        if (text === seen || v !== version || !free()) return;
        const news = next.replies.length > data.replies.length;
        data = next; seen = text; loadPicks(); draw();
        if (news) toast((sup(data.replies.at(-1).supplier_id)?.name || "A supplier") + " sent discounts");
      } catch (e) { if (e.status === 401 && alive) start(); }
    }, 10000);
    stopPage = () => { alive = false; clearInterval(timer); for (const m of [...saving.keys()]) savePick(m).catch(() => {}); };

    // step 1
    function linkCard() {
      const link = `${base}/s/${data.round.code}`;
      const text = `Hello, please look at the photo of the medicines we need. Tap this link to tell us which ones you have and your discount:\n${link}`;
      const replied = new Map(data.replies.map((r) => [r.supplier_id, r]));
      const copy = h("button.grow", { onclick: async () => toast((await copyText(text)) ? "Copied. Now paste it in WhatsApp." : link) }, "Copy the link");
      const notes = data.replies.filter((r) => r.note);
      const send = !data.round.closed && [h("p", null, "Send your photos in WhatsApp as usual, then send this link."),
        h("div.row", null,
          h("a.btn.main.grow", { href: "https://wa.me/?text=" + encodeURIComponent(text), target: "_blank", rel: "noopener" }, "Send link on WhatsApp"), copy,
          onLink && h("button.grow", { onclick: () => onLink(data.round.code) }, "See what the supplier sees"))];
      // Once replies are in, the link moves out of the way so the discounts are near the top.
      const folded = send && replied.size > 0;
      return h("section.stack", null, h("h2", null, data.round.closed || folded ? "Supplier replies" : "Send the link to your suppliers"),
        !folded && send,
        data.suppliers.length ? h("ul.who", null, data.suppliers.map((s) => {
          const r = replied.get(s.id), n = data.offers.filter((o) => o.supplier_id === s.id).length;
          return h("li", null, h("b", null, s.name), " ", h("span.hint", null, r ? `sent ${count(n, "medicine")}, ${when(r.at)}` : "not yet"));
        })) : h("div.warn", null, h("p", null, h("b", null, "Add your suppliers first, "), "so they can tap their name when they open the link."), h("div", null, h("a.btn.main", { href: "#suppliers" }, "Add suppliers"))),
        notes.length > 0 && h("div.stack.card", null, h("h3", null, "Messages from suppliers"), notes.map((r) => h("p", null, h("b", null, sup(r.supplier_id)?.name + ": "), r.note))),
        folded && h("details", null, h("summary", null, "Send the link again"), h("div.stack", null, send)));
    }

    // names a supplier typed that are not in the list
    function checkNames() {
      const news = data.medicines.filter((m) => m.status === "new");
      if (!news.length) return null;
      return h("section.warn", null, h("h2", null, `Please check ${count(news.length, "new name")}`),
        h("p", null, "A supplier typed a name that is not in your list. Is it one of yours? We will remember your answer."),
        news.map((m) => askName(m, data.catalog, reload, data.offers.filter((o) => o.medicine_id === m.id).map((o) => `${sup(o.supplier_id)?.name} ${o.percent}%`).join(", "))));
    }

    function medRow(m, refresh) {
      const p = pick(m), offers = offersFor(m), c = chosen(m), best = offers[0].percent;
      const others = offers.filter((o) => o !== c);
      const qty = h("input", { id: "qty-" + m, inputmode: "numeric", value: p.qty || "", placeholder: "0", "aria-label": "How many " + med(m).name, maxlength: 6, autocomplete: "off", onfocus: (e) => e.target.select() });
      const total = h("p.small");
      const row = h("div.med");
      const paint = () => {
        row.classList.toggle("want", p.qty > 0);
        const n = net({ ...p, percent: c.percent });
        total.textContent = p.qty > 0 && n != null ? `${money(n)} after discount` : "";
      };
      const set = (v) => { p.qty = Math.max(0, Math.min(100000, v)); qty.value = p.qty || ""; later(m); paint(); refresh(); };
      qty.addEventListener("input", () => { const v = +qty.value.replace(/\D/g, ""); p.qty = Math.min(100000, v); qty.value = v ? p.qty : ""; later(m); paint(); refresh(); });
      const unit = h("select", { id: "unit-" + m, onchange: (e) => {
        p.unit = e.target.value;
        const l = data.last.find((x) => x.medicine_id === m && x.unit === p.unit);
        p.price_cents = l?.price_cents ?? null; cost.value = p.price_cents == null ? "" : (p.price_cents / 100).toFixed(2);
        later(m); paint(); refresh();
      } }, [...new Set([...cfg.units, p.unit])].filter(Boolean).map((u) => h("option", { value: u, selected: u === p.unit }, u)));
      const cost = h("input", { id: "price-" + m, inputmode: "decimal", placeholder: "optional", autocomplete: "off", value: p.price_cents == null ? "" : (p.price_cents / 100).toFixed(2), oninput: (e) => {
        const t = e.target.value.replace(",", ".").trim(), ok = /^\d{1,7}(\.\d{0,2})?$/.test(t);
        e.target.setAttribute("aria-invalid", !!t && !ok);
        p.price_cents = ok ? Math.round(+t * 100) : null; later(m); paint(); refresh();
      }, onblur: (e) => { e.target.value = p.price_cents == null ? "" : (p.price_cents / 100).toFixed(2); } });
      row.append(...[
        h("div.row.between", null, h("span.name", null, med(m).name), h("mark", null, c.percent + "%")),
        others.length > 0 && h("details", null,
          h("summary.small", null, c.percent < best ? `Best is ${best}% from ${sup(offers[0].supplier_id).name}` : `Others: ${others.map((o) => `${sup(o.supplier_id).name} ${o.percent}%`).join(", ")}`),
          h("div.stack", { style: "gap:8px" }, others.map((o) => h("button.choice", { onclick: () => { p.supplier_id = o === offers[0] ? null : o.supplier_id; later(m); draw(); toast(`${med(m).name} moved to ${sup(o.supplier_id).name}`); } },
            h("span", null, "Buy from " + sup(o.supplier_id).name), h("span", null, o.percent + "%"))))),
        h("div.want-row", null,
          h("div", null, h("label", { for: "qty-" + m, style: "margin-bottom:6px" }, "How many"), h("div.step", null,
            h("button", { "aria-label": "Less", onclick: () => set(p.qty - 1) }, "−"), qty, h("button", { "aria-label": "More", onclick: () => set(p.qty + 1) }, "+"))),
          h("label.f-unit", null, "Unit", unit),
          h("label.f-price", null, "Price for 1", cost)), total].filter(Boolean));
      paint();
      return row;
    }

    function supplierCard(s, meds) {
      const total = h("b"), btn = h("button.main", { onclick: () => busy(btn, async () => {
        const lines = meds.filter((m) => pick(m).qty > 0).map((m) => ({ medicine_id: m, qty: pick(m).qty, unit: pick(m).unit, price_cents: pick(m).price_cents, percent: chosen(m).percent }));
        if (!lines.length) return void toast("Put how many you need first.");
        try {
          await Promise.all([...saving.keys()].map(savePick));
          const { id: orderId } = await api("POST", `rounds/${id}/orders`, { supplier_id: s.id, lines });
          await reload();
          message(data.orders.find((o) => o.id === orderId));
        } catch (e) { if (e.status === 409) await reload(); throw e; }
      }) });
      const refresh = () => {
        const w = meds.filter((m) => pick(m).qty > 0), sums = w.map((m) => net({ ...pick(m), percent: chosen(m).percent }));
        btn.textContent = `Send order to ${s.name}` + (w.length ? ` (${w.length})` : "");
        total.textContent = w.length && sums.every((x) => x != null) ? "Total " + money(sums.reduce((a, b) => a + b, 0)) : "";
      };
      const el = h("section.sup", null, h("header", null, h("h2", null, s.name), h("span", null, count(meds.length, "medicine"))),
        meds.map((m) => medRow(m, () => refresh())), h("footer", null, total, btn));
      refresh();
      return el;
    }

    function message(o) {
      const s = sup(o.supplier_id);
      const text = `Hello ${s.name},\n\nWe would like to order:\n\n` +
        o.lines.map((l, i) => `${i + 1}. ${med(l.medicine_id).name}: ${units(l.qty, l.unit)} (${l.percent}% discount)`).join("\n") +
        `\n\nPlease confirm. Thank you.\n${cfg.name}`;
      const box = h("textarea", { id: "msg", rows: Math.min(14, o.lines.length + 9), "aria-label": "Message", value: text });
      const wa = h("a.btn.grow", { target: "_blank", rel: "noopener" }, "Open WhatsApp");
      const setLink = () => { wa.href = `https://wa.me/${s.phone || ""}?text=${encodeURIComponent(box.value)}`; };
      box.addEventListener("input", setLink); setLink();
      const d = dialog(`Order for ${s.name}`, h("p", null, "The order is saved. Now copy this message and send it to " + s.name + "."), box,
        h("div.row", null, h("button.main.grow", { onclick: async () => { const ok = await copyText(box.value); toast(ok ? "Copied. Now paste it in WhatsApp." : "Press and hold the message to copy it."); if (ok) d.close(); } }, "Copy message"), wa),
        h("button", { onclick: () => d.close() }, "Close"));
      box.blur();
    }

    function doneSection() {
      if (!data.orders.length) return null;
      return h("section.stack", null, h("h2", null, "Already ordered"), h("div.list", null, data.orders.map((o) => {
        const c = h("button.link", { style: "color:var(--red)", onclick: async () => {
          if (await confirmBox("Cancel this order?", `The medicines go back to the list. If you already sent the message, please tell ${sup(o.supplier_id).name} too.`, "Yes, cancel it"))
            busy(c, async () => { await api("POST", `orders/${o.id}/cancel`); await reload(); });
        } }, "Cancel order");
        return h("div.stack", { style: "gap:6px" }, h("div.row.between", null, h("h3", null, sup(o.supplier_id).name), h("span.hint", null, when(o.at))),
          o.lines.map((l) => h("p", null, `${med(l.medicine_id).name}: ${units(l.qty, l.unit)}, ${l.percent}%`)),
          h("div.row", null, h("button.link", { onclick: () => message(o) }, "Show message"), c));
      })));
    }

    function compareTable(meds) {
      const sups = data.suppliers.filter((s) => data.offers.some((o) => o.supplier_id === s.id));
      return h("div.scroll", { tabindex: "0", role: "region", "aria-label": "All discounts" }, h("table.cmp", null,
        h("thead", null, h("tr", null, h("th", null, "Medicine"), sups.map((s) => h("th.num", null, s.name)))),
        h("tbody", null, meds.map((m) => {
          const o = offersFor(m), best = o[0].percent;
          return h("tr", null, h("td", null, med(m).name), sups.map((s) => {
            const x = o.find((y) => y.supplier_id === s.id);
            return h("td.num", null, !x ? h("span.hint", null, "none") : x.percent === best ? h("mark", null, x.percent + "%") : x.percent + "%");
          }));
        }))));
    }

    function draw() {
      const ordered = new Set(data.orders.flatMap((o) => o.lines.map((l) => l.medicine_id)));
      const every = [...new Set(data.offers.map((o) => o.medicine_id))].sort((a, b) => med(a).name.localeCompare(med(b).name));
      const open = every.filter((m) => !ordered.has(m));
      const groups = new Map();
      for (const m of open) { const s = chosen(m).supplier_id; groups.set(s, [...(groups.get(s) || []), m]); }
      const cards = [...groups].sort((a, b) => b[1].length - a[1].length || sup(a[0]).name.localeCompare(sup(b[0]).name));
      const tab = (v, t) => h("button", { "aria-pressed": String(view === v), onclick: () => { view = v; draw(); } }, t);
      const close = h("button", { onclick: async () => {
        if (!data.round.closed && !(await confirmBox("Close this order?", "Suppliers can no longer send discounts with this link. You can open it again later.", "Yes, close it"))) return;
        busy(close, async () => { await api("PATCH", "rounds/" + id, { closed: !data.round.closed }); await reload(); });
      } }, data.round.closed ? "Open this order again" : "Close this order");
      el.replaceChildren(...[
        h("div", null, h("a", { href: "#orders", style: "color:var(--green);font-weight:700;display:inline-block;padding:8px 0" }, "‹ All orders"), h("div.row.between", null, h("h1", null, data.round.title),
          h("button.link", { onclick: () => { const t = h("input", { id: "title", value: data.round.title, maxlength: 60 }); formBox("Change the name", h("label", null, "Name", t), "Save", async () => { await api("PATCH", "rounds/" + id, { title: t.value }); await reload(); }); } }, "Rename"))),
        linkCard(), checkNames(),
        every.length > 0 && h("section.stack", null, h("div.row.between", null, h("h2", null, view === "best" ? "Best discounts" : "All discounts"), h("div.seg", null, tab("best", "Best only"), tab("all", "Compare all"))),
          view === "all" ? compareTable(every) : cards.length ? [h("p", null, "Each medicine is under the supplier with the best discount. Put how many you need, then send."), cards.map(([s, meds]) => supplierCard(sup(s), meds))]
            : h("p", null, "Everything here is ordered.")),
        !every.length && h("p.card", null, "The best discounts will appear here when suppliers reply. This page updates by itself."),
        doneSection(), h("div", null, close)].filter(Boolean));
    }
    draw();
  }

  // "Is Panadl the same as Panadol 500mg?"
  function askName(m, catalog, done, from) {
    const same = async (btn, into) => {
      if (await confirmBox("Same medicine?", `“${m.name}” is the same as “${into.name}”. Please make sure the strength is the same too.`, "Yes, same medicine"))
        busy(btn, async () => { await api("POST", `medicines/${m.id}/merge`, { into: into.id }); await done(); });
    };
    const find = h("div", { hidden: true }), box = h("input", { id: "find-" + m.id, placeholder: "Type to search your list", autocomplete: "off", "aria-label": "Search your list" }), hits = h("div.stack", { style: "gap:8px;margin-top:8px" });
    box.addEventListener("input", () => hits.replaceChildren(...searchNames(catalog, box.value).map((c) => h("button.choice", { onclick: (e) => same(e.currentTarget, c) }, c.name))));
    find.append(box, hits);
    const isNew = h("button", { onclick: () => busy(isNew, async () => { await api("POST", `medicines/${m.id}/confirm`); await done(); }) }, "No, add as a new medicine");
    return h("div.ask", null, h("h3", null, m.name, from && h("span.hint", null, "  " + from)),
      similarNames(catalog, m.name).map((c) => h("button.main", { onclick: (e) => same(e.currentTarget, c) }, "Same as " + c.name)),
      h("div.row", null, isNew, catalog.length > 0 && h("button.link", { onclick: () => { find.hidden = false; box.focus(); } }, "Find in my list")), find);
  }

  // ---------- suppliers ----------
  async function suppliersPage(el) {
    const list = await api("GET", "suppliers");
    const edit = (s) => {
      const n = h("input", { id: "s-name", value: s?.name || "", maxlength: 60, autocomplete: "off" }), p = h("input", { id: "s-phone", type: "tel", value: s?.phone || "", autocomplete: "off", placeholder: "60123456789" });
      const d = formBox(s ? "Change supplier" : "Add a supplier", [h("label", null, "Name", n), h("label", null, "WhatsApp number ", h("span.hint", null, "optional, with country code"), p)], "Save", async () => {
        await api(s ? "PATCH" : "POST", s ? "suppliers/" + s.id : "suppliers", { name: n.value, phone: p.value }); await suppliersPage(el);
      }, s && h("button.danger", { type: "button", onclick: async () => {
        d.close();
        if (await confirmBox(`Remove ${s.name}?`, "They will no longer be in the list for new orders. Old records stay in your reports.", "Yes, remove")) {
          try { await api("DELETE", "suppliers/" + s.id); await suppliersPage(el); } catch (e) { toast(e.message); }
        }
      } }, "Remove this supplier"));
    };
    el.replaceChildren(h("h1", null, "Suppliers"), h("p", null, "Suppliers tap their name from this list when they open your link."),
      h("button.main.wide", { onclick: () => edit() }, "Add a supplier"),
      list.length ? h("div.list", null, list.map((s) => h("div.row.between", null, h("div", null, h("h3", null, s.name), s.phone && h("p.hint", null, "+" + s.phone)), h("button", { "aria-label": "Change " + s.name, onclick: () => edit(s) }, "Change")))) : "");
  }

  // ---------- medicines ----------
  async function medicinesPage(el) {
    const list = await api("GET", "medicines"), ok = list.filter((m) => m.status === "ok"), news = list.filter((m) => m.status === "new");
    const again = () => medicinesPage(el);
    const addMany = () => {
      const t = h("textarea", { id: "m-names", rows: 8, placeholder: "Panadol 500mg\nPiriton 4mg" });
      formBox("Add medicines", h("label", null, "One medicine on each line, with the strength. You can paste a whole column from Excel.", t), "Add", async () => {
        const r = await api("POST", "medicines", { names: t.value.split(/\r?\n/) });
        toast(count(r.added, "medicine") + " added" + (r.skipped ? `, ${r.skipped} already in the list` : "")); await again();
      });
    };
    const edit = (m) => {
      const n = h("input", { id: "m-name", value: m.name, maxlength: 120 }), o = h("textarea", { id: "m-other", rows: 3, value: m.other.join("\n") });
      const d = formBox("Change medicine", [h("label", null, "Name and strength", n), h("label", null, "Other names suppliers use ", h("span.hint", null, "one on each line"), o)], "Save", async () => {
        await api("PATCH", "medicines/" + m.id, { name: n.value, other: o.value.split(/\r?\n/) }); await again();
      }, h("button.danger", { type: "button", onclick: async () => {
        d.close();
        if (await confirmBox(`Remove ${m.name}?`, "Suppliers will no longer see it as a suggestion. Old records stay in your reports.", "Yes, remove")) {
          try { await api("DELETE", "medicines/" + m.id); await again(); } catch (e) { toast(e.message); }
        }
      } }, "Remove this medicine"));
    };
    const rows = h("div.list"), search = h("input", { id: "m-search", placeholder: "Search", "aria-label": "Search medicines", autocomplete: "off" });
    const draw = () => {
      const q = search.value.trim(), hit = q ? searchNames(ok, q, 60) : ok.slice(0, 60);
      rows.replaceChildren(...hit.map((m) => h("div.row.between", null, h("div", { style: "flex:1" }, h("h3", null, m.name), m.other.length > 0 && h("p.hint", null, "Also: " + m.other.join(", "))),
        h("button", { "aria-label": "Change " + m.name, onclick: () => edit(m) }, "Change"))),
        ...(!hit.length && q ? [h("p", null, "Nothing found.")] : []), ...(!q && ok.length > 60 ? [h("p.hint", null, `Showing 60 of ${ok.length}. Type above to find the others.`)] : []));
    };
    search.addEventListener("input", draw); draw();
    const starter = h("button", { onclick: () => busy(starter, async () => { const r = await api("POST", "medicines", { names: STARTER }); toast(count(r.added, "medicine") + " added"); await again(); }) }, `Start with ${STARTER.length} common medicines`);
    el.replaceChildren(...[h("h1", null, "Medicines"), h("p", null, "These names appear as suggestions while a supplier is typing."),
      h("div.row", null, h("button.main.grow", { onclick: addMany }, "Add medicines"), !ok.length && starter),
      news.length > 0 && h("section.warn", null, h("h2", null, `Please check ${count(news.length, "new name")}`), news.map((m) => askName(m, ok, again))),
      ok.length > 0 && h("div.stack", null, h("h2", null, `Your list (${ok.length})`), search, rows)].filter(Boolean));
  }

  // ---------- settings ----------
  async function settingsPage(el) {
    const n = h("input", { id: "c-name", value: cfg.name }), c = h("input", { id: "c-cur", value: cfg.currency, maxlength: 6 }), u = h("textarea", { id: "c-units", rows: 5, value: cfg.units.join("\n") });
    const a = h("input", { id: "p-old", type: "password", autocomplete: "current-password" }), b = h("input", { id: "p-new", type: "password", autocomplete: "new-password" });
    const s1 = h("button.main", { onclick: () => busy(s1, async () => { await api("PATCH", "settings", { name: n.value, currency: c.value, units: u.value.split(/\r?\n/) }); cfg = await api("GET", "state"); toast("Saved"); route(); }) }, "Save");
    const s2 = h("button.main", { onclick: () => busy(s2, async () => { await api("PATCH", "settings", { password: a.value, new_password: b.value }); a.value = b.value = ""; toast("Password changed"); }) }, "Change password");
    const out = h("button", { onclick: () => busy(out, async () => { await api("POST", "logout", {}); await start(); }) }, "Log out");
    el.replaceChildren(...[h("h1", null, "Settings"), h("section.stack", { style: "max-width:560px" }, h("label", null, "Pharmacy name", n), h("label", null, "Currency sign", c), h("label", null, "Units ", h("span.hint", null, "one on each line"), u), h("div", null, s1)),
      !demo && h("section.stack", { style: "max-width:560px" }, h("h2", null, "Password"), h("label", null, "Current password", a), h("label", null, "New password (at least 8 characters)", b), h("div.row", null, s2, out))].filter(Boolean));
  }

  async function start() {
    let s;
    try { s = await api("GET", "state"); } catch (e) {
      root.replaceChildren(h("div.login", null, h("p.err", null, e.message), h("button.main", { onclick: start }, "Try again")));
      return;
    }
    if (s.setup || s.login) { cfg = null; return gate(s); }
    cfg = s;
    await route();
  }
  addEventListener("hashchange", route);
  await start();
  return () => { stopPage(); removeEventListener("hashchange", route); };
}
