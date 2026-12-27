import { h, toast, copyText, busy, LOGO } from "./common.js";
import { searchNames, similarNames } from "./names.js";
import { t, count, units, fmtDate, fmtPrice, money as fmtMoney, parsePrice, locale, setLang, LANGS } from "./i18n.js";
import { isPrice, rankOffers, lineTotal as net } from "./offers.js";
import { dayOf } from "./day.js";
import { STARTER } from "./starter.js";
import { reportsPage } from "./reports.js";

const fmtTime = (ms) => new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const when = (ms) => (new Date(ms).toDateString() === new Date().toDateString() ? t("today {0}", fmtTime(ms)) : `${fmtDate(ms)}, ${fmtTime(ms)}`);

const CURRENCY = { "Asia/Kuala_Lumpur": "RM", "Asia/Kuching": "RM", "Asia/Singapore": "S$", "Asia/Jakarta": "Rp", "Asia/Makassar": "Rp", "Asia/Jayapura": "Rp", "Asia/Pontianak": "Rp", "Asia/Manila": "₱",
  "Asia/Kolkata": "₹", "Asia/Calcutta": "₹", "Asia/Bangkok": "฿", "Asia/Hong_Kong": "HK$", "Europe/London": "£", "Africa/Lagos": "₦", "America/New_York": "$" };

export async function mountAdmin(root, { api, base, demo = false, onLink }) {
  let cfg, stopPage = () => {};
  const money = (c) => fmtMoney(c, cfg.currency), showPrice = (c) => (c == null ? "" : fmtPrice(c, cfg.currency));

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
      h("button.grow", { onclick: () => d.close() }, t("No, go back"))));
    d.addEventListener("close", () => ok(answer));
  });
  // A form dialog. run() may throw; the message is shown and the form stays open.
  function formBox(title, fields, saveText, run, ...extra) {
    const err = h("p.err", { role: "alert" });
    const btn = h("button.main.grow", { type: "submit" }, saveText);
    const form = h("form.stack", { onsubmit: async (e) => {
      e.preventDefault(); btn.disabled = true; err.textContent = "";
      try { await run(); d.close(); } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
    } }, fields, err, h("div.row", null, btn, h("button.grow", { type: "button", onclick: () => d.close() }, t("Cancel"))), extra);
    const d = dialog(title, form);
    return d;
  }

  // ---------- setup and login ----------
  function gate(state) {
    stopPage(); stopPage = () => {};
    const err = h("p.err", { role: "alert" });
    const pw = h("input", { type: "password", id: "pw", autocomplete: state.setup ? "new-password" : "current-password", required: true });
    const name = h("input", { id: "shop", required: true, autocomplete: "organization" });
    const cur = h("input", { id: "cur", value: CURRENCY[Intl.DateTimeFormat().resolvedOptions().timeZone] || "Rp", maxlength: 6 });
    const btn = h("button.main.wide", { type: "submit" }, state.setup ? t("Start") : t("Log in"));
    root.replaceChildren(h("form.login", { onsubmit: async (e) => {
      e.preventDefault(); btn.disabled = true; err.textContent = "";
      try {
        await api("POST", state.setup ? "setup" : "login", state.setup ? { name: name.value, currency: cur.value, password: pw.value } : { password: pw.value });
        await start();
      } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
    } },
      h("img", { src: LOGO, alt: "", style: "width:210px" }),
      h("h1", null, state.setup ? t("Set up your pharmacy") : state.name),
      state.setup && h("label", null, t("Pharmacy name"), name),
      state.setup && h("label", null, t("Currency sign"), cur),
      h("label", null, state.setup ? t("Choose a password (at least 8 characters)") : t("Password"), pw),
      err, btn));
    root.querySelector("input").focus();
  }

  // ---------- frame ----------
  const TABS = [["orders", "Orders"], ["suppliers", "Suppliers"], ["medicines", "Medicines"], ["reports", "Reports"]];
  let main;
  function frame(tab) {
    main = h("main.page");
    root.replaceChildren(
      h("header.top", null, h("div", null, h("div.brand", null, h("img", { src: LOGO, alt: cfg.name })), h("a.btn.link", { href: "#my-pharmacy" }, t("Settings")))),
      h("nav.tabs", null, TABS.map(([id, label]) => h("a", { href: "#" + id, "aria-current": id === tab ? "page" : null }, t(label)))), main);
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
    el.append(h("p.hint", null, t("Loading…")));
    scrollTo(0, 0);
    try { await go(el, +id); } catch (e) {
      if (e.status === 401) return start();
      el.replaceChildren(h("p.err", null, e.message), h("div", null, h("button", { onclick: route }, t("Try again"))));
    }
  }
  const go = (hash) => (location.hash === "#" + hash ? route() : (location.hash = hash));

  // ---------- orders list ----------
  const dailyText = () => t("Hello, please save this link. Every time we send a photo of the medicines we need, open it to tell us which ones you have and your discount or price. The link is always the same:\n{0}", `${base}/s/${cfg.link}`);
  function shareButtons(text, code) {
    const copy = h("button.grow", { onclick: async () => toast((await copyText(text)) ? t("Copied. Now paste it in WhatsApp.") : `${base}/s/${code}`) }, t("Copy the link"));
    return h("div.row", null, h("a.btn.main.grow", { href: "https://wa.me/?text=" + encodeURIComponent(text), target: "_blank", rel: "noopener" }, t("Send link on WhatsApp")), copy,
      onLink && h("button.grow", { onclick: () => onLink(code) }, t("See what the supplier sees")));
  }

  async function ordersPage(el) {
    let rounds = await api("GET", "rounds"), alive = true;
    const list = h("div.stack");
    const draw = () => list.replaceChildren(...[
      !rounds.some((r) => r.day === dayOf()) && h("p.card", null, t("Today's order will appear here when the first supplier replies.")),
      rounds.length > 0 && h("div.list", null, rounds.map((r) => h("a.item", { href: "#order-" + r.id },
        h("div", null, h("h3", null, r.title, r.day === dayOf() && [" ", h("mark", null, t("Today"))]),
          h("p.hint", null, r.replied ? t("{0} replied, {1}", count(r.replied, "supplier"), count(r.medicines, "medicine")) : t("No replies yet"),
            r.orders > 0 && t(", {0} sent", count(r.orders, "order")))),
        h("div.row", null, h(r.closed ? "span.pill" : "span.pill.on", null, r.closed ? t("Closed") : t("Open")), h("span.arrow", { "aria-hidden": "true" }, "›")))))].filter(Boolean));
    const timer = setInterval(async () => {
      if (!alive || document.hidden) return;
      try { const next = await api("GET", "rounds"); if (alive && JSON.stringify(next) !== JSON.stringify(rounds)) { rounds = next; draw(); } } catch {}
    }, 15000);
    stopPage = () => { alive = false; clearInterval(timer); };

    const change = h("button", { onclick: async () => {
      if (await confirmBox(t("Change the link?"), t("The old link stops working straight away. You will need to send the new link to all your suppliers."), t("Yes, change it")))
        busy(change, async () => { cfg.link = (await api("POST", "link", {})).link; toast(t("The link was changed. Send the new one to your suppliers.")); route(); });
    } }, t("Change the link"));
    const extra = h("button", { onclick: () => busy(extra, async () => {
      const { id } = await api("POST", "rounds", { title: t("Extra order {0}", fmtDate(Date.now())) });
      go("order-" + id);
    }) }, t("Start an extra order with its own link"));
    const linkParts = [h("p", null, t("Send this link once. Suppliers use the same link every day, and each day gets its own order.")),
      shareButtons(dailyText(), cfg.link), h("details", null, h("summary", null, t("More options")), h("div.row", null, change, extra))];
    draw();
    el.replaceChildren(h("h1", null, t("Orders")),
      // The link is only sent once, so it folds away when daily orders are coming in.
      rounds.some((r) => r.day) ? h("details", null, h("summary", null, t("Your supplier link")), h("section.stack.card", null, linkParts))
        : h("section.stack.card", null, h("h2", null, t("Your supplier link")), linkParts),
      list);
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
        picks.set(m, { medicine_id: m, supplier_id: null, qty: 0, unit: cfg.units.find((u) => l && t(u) === t(l.unit)) || cfg.units[0], price_cents: l?.price_cents ?? null });
      }
      return picks.get(m);
    };
    const rank = (m) => rankOffers(data.offers.filter((o) => o.medicine_id === m), t);
    const offersFor = (m) => rank(m).list;
    const show = (o) => (isPrice(o) ? `${money(o.price_cents)} / ${t(o.unit)}` : o.percent + "%");
    // What would be ordered: a supplier's price fixes the unit and the price.
    const lineFor = (m) => {
      const p = pick(m), c = chosen(m);
      return isPrice(c) ? { medicine_id: m, qty: p.qty, unit: c.unit, price_cents: c.price_cents, percent: 0, net: 1 }
        : { medicine_id: m, qty: p.qty, unit: p.unit, price_cents: p.price_cents, percent: c.percent, net: 0 };
    };
    const lineText = (l) => (l.net ? t("price {0}", money(l.price_cents)) : t("{0}% discount", l.percent));
    // The supplier a medicine goes to: the boss's own choice, or else the best offer.
    // Null when there is more than one kind of offer (% and Rp): then the boss must choose first.
    const chosen = (m) => {
      const r = rank(m), own = pick(m).supplier_id;
      return r.list.find((o) => o.supplier_id === own) || (r.winners.length > 1 ? null : r.list[0]);
    };
    const choose = (m, o) => {
      const r = rank(m);
      pick(m).supplier_id = r.winners.length === 1 && o === r.list[0] ? null : o.supplier_id;
      later(m); draw(); toast(t("{0} moved to {1}", med(m).name, sup(o.supplier_id).name));
    };
    const winnerText = (o) => t(isPrice(o) ? "Cheapest price: {0} from {1}" : "Highest discount: {0} from {1}", show(o), sup(o.supplier_id).name);
    const winnerButton = (m, o) => h("button.choice", { onclick: () => choose(m, o) }, h("span", null, winnerText(o)), h("span", null, t("Choose")));
    const otherOffers = (m, others, title) => others.length > 0 && h("details", null, h("summary.small", null, title || t("Others: {0}", others.map((o) => `${sup(o.supplier_id).name} ${show(o)}`).join(", "))),
      h("div.stack", { style: "gap:8px" }, others.map((o) => h("button.choice", { onclick: () => choose(m, o) }, h("span", null, t("Buy from {0}", sup(o.supplier_id).name)), h("span", null, show(o))))));

    function reviewSection(meds) {
      return h("section.warn", null, h("h2", null, t("Choose a supplier for {0}", count(meds.length, "medicine"))),
        h("p", null, t("These offers cannot be compared automatically: a discount and a price, or prices for different units. Nothing is ordered until you choose.")),
        meds.map((m) => { const r = rank(m); return h("div.ask", null, h("h3", null, med(m).name), r.winners.map((o) => winnerButton(m, o)), otherOffers(m, r.list.slice(r.winners.length))); }));
    }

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
        if (news) toast(t("{0} sent offers", sup(data.replies.at(-1).supplier_id)?.name || t("A supplier")));
      } catch (e) { if (e.status === 401 && alive) start(); }
    }, 10000);
    stopPage = () => { alive = false; clearInterval(timer); for (const m of [...saving.keys()]) savePick(m).catch(() => {}); };

    // step 1
    function linkCard() {
      const daily = !!data.round.day, code = daily ? cfg.link : data.round.code;
      const text = daily ? dailyText() : t("Hello, please look at the photo of the medicines we need. Tap this link to tell us which ones you have and your discount or price:\n{0}", `${base}/s/${code}`);
      const replied = new Map(data.replies.map((r) => [r.supplier_id, r]));
      const notes = data.replies.filter((r) => r.note);
      const send = !data.round.closed && [!daily && h("p", null, t("Send your photos in WhatsApp as usual, then send this link.")), shareButtons(text, code)];
      // Once replies are in, the link moves out of the way so the discounts are near the top.
      const folded = send && replied.size > 0;
      return h("section.stack", null, h("h2", null, data.round.closed || folded ? t("Supplier replies") : t("Send the link to your suppliers")),
        !folded && send,
        data.suppliers.length ? h("ul.who", null, data.suppliers.map((s) => {
          const r = replied.get(s.id), n = data.offers.filter((o) => o.supplier_id === s.id).length;
          return h("li", null, h("b", null, s.name), " ", h("span.hint", null, r ? t("sent {0}, {1}", count(n, "medicine"), when(r.at)) : t("not yet")));
        })) : h("div.warn", null, h("p", null, h("b", null, t("Add your suppliers first, ")), t("so they can tap their name when they open the link.")), h("div", null, h("a.btn.main", { href: "#suppliers" }, t("Add suppliers")))),
        notes.length > 0 && h("div.stack.card", null, h("h3", null, t("Messages from suppliers")), notes.map((r) => h("p", null, h("b", null, sup(r.supplier_id)?.name + ": "), r.note))),
        folded && h("details", null, h("summary", null, t("Send the link again")), h("div.stack", null, send)));
    }

    // names a supplier typed that are not in the list
    function checkNames() {
      const news = data.medicines.filter((m) => m.status === "new");
      if (!news.length) return null;
      return h("section.warn", null, h("h2", null, t("Please check {0}", count(news.length, "new name"))),
        h("p", null, t("A supplier typed a name that is not in your list. Is it one of yours? We will remember your answer.")),
        news.map((m) => askName(m, data.catalog, reload, data.offers.filter((o) => o.medicine_id === m.id).map((o) => `${sup(o.supplier_id)?.name} ${show(o)}`).join(", "))));
    }

    function medRow(m, refresh) {
      const p = pick(m), r = rank(m), offers = r.list, c = chosen(m), fixed = isPrice(c);
      const best = r.winnerFor(c), rivals = r.winners.filter((o) => o !== best); // winners of the other kind
      const others = offers.filter((o) => o !== c && !rivals.includes(o));
      const qty = h("input", { id: "qty-" + m, inputmode: "numeric", value: p.qty || "", placeholder: "0", "aria-label": t("How many {0}", med(m).name), maxlength: 6, autocomplete: "off", onfocus: (e) => e.target.select() });
      const total = h("p.small");
      const row = h("div.med");
      const paint = () => {
        row.classList.toggle("want", p.qty > 0);
        const n = net(lineFor(m));
        total.textContent = p.qty > 0 && n != null ? (fixed ? t("Total: {0}", money(n)) : t("{0} after discount", money(n))) : "";
      };
      const set = (v) => { p.qty = Math.max(0, Math.min(100000, v)); qty.value = p.qty || ""; later(m); paint(); refresh(); };
      qty.addEventListener("input", () => { const v = +qty.value.replace(/\D/g, ""); p.qty = Math.min(100000, v); qty.value = v ? p.qty : ""; later(m); paint(); refresh(); });
      const unit = h("select", { id: "unit-" + m, onchange: (e) => {
        p.unit = e.target.value;
        const l = data.last.find((x) => x.medicine_id === m && t(x.unit) === t(p.unit));
        p.price_cents = l?.price_cents ?? null; cost.value = showPrice(p.price_cents);
        later(m); paint(); refresh();
      } }, [...new Set([...cfg.units, p.unit])].filter(Boolean).map((u) => h("option", { value: u, selected: u === p.unit }, t(u))));
      const cost = h("input", { id: "price-" + m, inputmode: "decimal", placeholder: t("optional"), autocomplete: "off", value: showPrice(p.price_cents), oninput: (e) => {
        p.price_cents = parsePrice(e.target.value, cfg.currency);
        e.target.setAttribute("aria-invalid", !!e.target.value.trim() && p.price_cents == null); later(m); paint(); refresh();
      }, onblur: (e) => { if (p.price_cents != null) e.target.value = showPrice(p.price_cents); } });
      row.append(...[
        h("div.row.between", null, h("span.name", null, med(m).name), h(r.isBest(c) ? "mark" : "mark.plain", null, show(c))),
        rivals.map((o) => winnerButton(m, o)),
        otherOffers(m, others, !r.isBest(c) && t("Best is {0} from {1}", show(best), sup(best.supplier_id).name)),
        h("div.want-row", null,
          h("div", null, h("label", { for: "qty-" + m, style: "margin-bottom:6px" }, t("How many")), h("div.step", null,
            h("button", { "aria-label": t("Less"), onclick: () => set(p.qty - 1) }, "−"), qty, h("button", { "aria-label": t("More"), onclick: () => set(p.qty + 1) }, "+"))),
          !fixed && h("label.f-unit", null, t("Unit"), unit),
          !fixed && h("label.f-price", null, t("Price for 1"), cost)), total].flat().filter(Boolean));
      paint();
      return row;
    }

    function supplierCard(s, meds) {
      const total = h("b"), btn = h("button.main", { onclick: () => busy(btn, async () => {
        const lines = meds.filter((m) => pick(m).qty > 0).map(lineFor);
        if (!lines.length) return void toast("Put how many you need first.");
        try {
          await Promise.all([...saving.keys()].map(savePick));
          const { id: orderId } = await api("POST", `rounds/${id}/orders`, { supplier_id: s.id, lines });
          await reload();
          message(data.orders.find((o) => o.id === orderId));
        } catch (e) { if (e.status === 409) await reload(); throw e; }
      }) });
      const refresh = () => {
        const w = meds.filter((m) => pick(m).qty > 0), sums = w.map((m) => net(lineFor(m)));
        btn.textContent = t("Send order to {0}", s.name) + (w.length ? ` (${w.length})` : "");
        total.textContent = w.length && sums.every((x) => x != null) ? t("Total {0}", money(sums.reduce((a, b) => a + b, 0))) : "";
      };
      const el = h("section.sup", null, h("header", null, h("h2", null, s.name), h("span", null, count(meds.length, "medicine"))),
        meds.map((m) => medRow(m, () => refresh())), h("footer", null, total, btn));
      refresh();
      return el;
    }

    function message(o) {
      const s = sup(o.supplier_id);
      const text = t("Hello {0},\n\nWe would like to order:\n\n", s.name) +
        o.lines.map((l, i) => `${i + 1}. ${med(l.medicine_id).name}: ${units(l.qty, l.unit)} (${lineText(l)})`).join("\n") +
        t("\n\nPlease confirm. Thank you.\n") + cfg.name;
      const box = h("textarea", { id: "msg", rows: Math.min(14, o.lines.length + 9), "aria-label": t("Message"), value: text });
      const wa = h("a.btn.grow", { target: "_blank", rel: "noopener" }, t("Open WhatsApp"));
      const setLink = () => { wa.href = `https://wa.me/${s.phone || ""}?text=${encodeURIComponent(box.value)}`; };
      box.addEventListener("input", setLink); setLink();
      const d = dialog(t("Order for {0}", s.name), h("p", null, t("The order is saved. Now copy this message and send it to {0}.", s.name)), box,
        h("div.row", null, h("button.main.grow", { onclick: async () => { const ok = await copyText(box.value); toast(ok ? t("Copied. Now paste it in WhatsApp.") : t("Press and hold the message to copy it.")); if (ok) d.close(); } }, t("Copy message")), wa),
        h("button", { onclick: () => d.close() }, t("Close")));
      box.blur();
    }

    function doneSection() {
      if (!data.orders.length) return null;
      return h("section.stack", null, h("h2", null, t("Already ordered")), h("div.list", null, data.orders.map((o) => {
        const c = h("button.link", { style: "color:var(--red)", onclick: async () => {
          if (await confirmBox(t("Cancel this order?"), t("The medicines go back to the list. If you already sent the message, please tell {0} too.", sup(o.supplier_id).name), t("Yes, cancel it")))
            busy(c, async () => { await api("POST", `orders/${o.id}/cancel`); await reload(); });
        } }, t("Cancel order"));
        return h("div.stack", { style: "gap:6px" }, h("div.row.between", null, h("h3", null, sup(o.supplier_id).name), h("span.hint", null, when(o.at))),
          o.lines.map((l) => h("p", null, `${med(l.medicine_id).name}: ${units(l.qty, l.unit)}, ${lineText(l)}`)),
          h("div.row", null, h("button.link", { onclick: () => message(o) }, t("Show message")), c));
      })));
    }

    function compareTable(meds) {
      const sups = data.suppliers.filter((s) => data.offers.some((o) => o.supplier_id === s.id));
      return h("div.scroll", { tabindex: "0", role: "region", "aria-label": t("All offers") }, h("table.cmp", null,
        h("thead", null, h("tr", null, h("th", null, t("Medicine")), sups.map((s) => h("th.num", null, s.name)))),
        h("tbody", null, meds.map((m) => {
          const r = rank(m), o = r.list;
          return h("tr", null, h("td", null, med(m).name), sups.map((s) => {
            const x = o.find((y) => y.supplier_id === s.id);
            return h("td.num", null, !x ? h("span.hint", null, "–") : r.isBest(x) ? h("mark", null, show(x)) : show(x));
          }));
        }))));
    }

    function draw() {
      const ordered = new Set(data.orders.flatMap((o) => o.lines.map((l) => l.medicine_id)));
      const every = [...new Set(data.offers.map((o) => o.medicine_id))].sort((a, b) => med(a).name.localeCompare(med(b).name));
      const open = every.filter((m) => !ordered.has(m));
      const groups = new Map();
      const review = open.filter((m) => !chosen(m));
      for (const m of open) { const s = chosen(m)?.supplier_id; if (!s) continue; groups.set(s, [...(groups.get(s) || []), m]); }
      const cards = [...groups].sort((a, b) => b[1].length - a[1].length || sup(a[0]).name.localeCompare(sup(b[0]).name));
      const tab = (v, label) => h("button", { "aria-pressed": String(view === v), onclick: () => { view = v; draw(); } }, label);
      const close = h("button", { onclick: async () => {
        if (!data.round.closed && !(await confirmBox(t("Close this order?"), t(data.round.day ? "Suppliers can no longer send offers for this day. The link works again for the next day." : "Suppliers can no longer send offers with this link. You can open it again later."), t("Yes, close it")))) return;
        busy(close, async () => { await api("PATCH", "rounds/" + id, { closed: !data.round.closed }); await reload(); });
      } }, data.round.closed ? t("Open this order again") : t("Close this order"));
      el.replaceChildren(...[
        h("div", null, h("a", { href: "#orders", style: "color:var(--green);font-weight:700;display:inline-block;padding:8px 0" }, t("‹ All orders")), h("div.row.between", null, h("h1", null, data.round.title),
          h("button.link", { onclick: () => { const box = h("input", { id: "title", value: data.round.title, maxlength: 60 }); formBox(t("Change the name"), h("label", null, t("Name"), box), t("Save"), async () => { await api("PATCH", "rounds/" + id, { title: box.value }); await reload(); }); } }, t("Rename")))),
        linkCard(), checkNames(),
        every.length > 0 && h("section.stack", null, h("div.row.between", null, h("h2", null, view === "best" ? t("Best offers") : t("All offers")), h("div.seg", null, tab("best", t("Best only")), tab("all", t("Compare all")))),
          view === "all" ? compareTable(every) : [review.length > 0 && reviewSection(review), cards.length ? [h("p", null, t("Each medicine is under the supplier with the best offer. Put how many you need, then send.")), cards.map(([s, meds]) => supplierCard(sup(s), meds))]
            : !review.length && h("p", null, t("Everything here is ordered."))]),
        !every.length && h("p.card", null, t("The best offers will appear here when suppliers reply. This page updates by itself.")),
        doneSection(), h("div", null, close)].filter(Boolean));
    }
    draw();
  }

  // "Is Panadl the same as Panadol 500mg?"
  function askName(m, catalog, done, from) {
    const same = async (btn, into) => {
      if (await confirmBox(t("Same medicine?"), t("“{0}” is the same as “{1}”. Please make sure the strength is the same too.", m.name, into.name), t("Yes, same medicine")))
        busy(btn, async () => { await api("POST", `medicines/${m.id}/merge`, { into: into.id }); await done(); });
    };
    const find = h("div", { hidden: true }), box = h("input", { id: "find-" + m.id, placeholder: t("Type to search your list"), autocomplete: "off", "aria-label": t("Search your list") }), hits = h("div.stack", { style: "gap:8px;margin-top:8px" });
    box.addEventListener("input", () => hits.replaceChildren(...searchNames(catalog, box.value).map((c) => h("button.choice", { onclick: (e) => same(e.currentTarget, c) }, c.name))));
    find.append(box, hits);
    const isNew = h("button", { onclick: () => busy(isNew, async () => { await api("POST", `medicines/${m.id}/confirm`); await done(); }) }, t("No, add as a new medicine"));
    return h("div.ask", null, h("h3", null, m.name, from && h("span.hint", null, "  " + from)),
      similarNames(catalog, m.name).map((c) => h("button.main", { onclick: (e) => same(e.currentTarget, c) }, t("Same as {0}", c.name))),
      h("div.row", null, isNew, catalog.length > 0 && h("button.link", { onclick: () => { find.hidden = false; box.focus(); } }, t("Find in my list"))), find);
  }

  // ---------- suppliers ----------
  async function suppliersPage(el) {
    const list = await api("GET", "suppliers");
    const edit = (s) => {
      const n = h("input", { id: "s-name", value: s?.name || "", maxlength: 60, autocomplete: "off" }), p = h("input", { id: "s-phone", type: "tel", value: s?.phone || "", autocomplete: "off", placeholder: "6281234567890" });
      const d = formBox(s ? t("Change supplier") : t("Add a supplier"), [h("label", null, t("Name"), n), h("label", null, t("WhatsApp number"), " ", h("span.hint", null, t("optional, with country code")), p)], t("Save"), async () => {
        await api(s ? "PATCH" : "POST", s ? "suppliers/" + s.id : "suppliers", { name: n.value, phone: p.value }); await suppliersPage(el);
      }, s && h("button.danger", { type: "button", onclick: async () => {
        d.close();
        if (await confirmBox(t("Remove {0}?", s.name), t("They will no longer be in the list for new orders. Old records stay in your reports."), t("Yes, remove"))) {
          try { await api("DELETE", "suppliers/" + s.id); await suppliersPage(el); } catch (e) { toast(e.message); }
        }
      } }, t("Remove this supplier")));
    };
    el.replaceChildren(h("h1", null, t("Suppliers")), h("p", null, t("Suppliers tap their name from this list when they open your link.")),
      h("button.main.wide", { onclick: () => edit() }, t("Add a supplier")),
      list.length ? h("div.list", null, list.map((s) => h("div.row.between", null, h("div", null, h("h3", null, s.name), s.phone && h("p.hint", null, "+" + s.phone)), h("button", { "aria-label": t("Change {0}", s.name), onclick: () => edit(s) }, t("Change"))))) : "");
  }

  // ---------- medicines ----------
  async function medicinesPage(el) {
    const list = await api("GET", "medicines"), ok = list.filter((m) => m.status === "ok"), news = list.filter((m) => m.status === "new");
    const again = () => medicinesPage(el);
    const addMany = () => {
      const box = h("textarea", { id: "m-names", rows: 8, placeholder: "Panadol 500mg\nPiriton 4mg" });
      formBox(t("Add medicines"), h("label", null, t("One medicine on each line, with the strength. You can paste a whole column from Excel."), box), t("Add"), async () => {
        const r = await api("POST", "medicines", { names: box.value.split(/\r?\n/) });
        toast(t("{0} added", count(r.added, "medicine")) + (r.skipped ? t(", {0} already in the list", r.skipped) : "")); await again();
      });
    };
    const edit = (m) => {
      const n = h("input", { id: "m-name", value: m.name, maxlength: 120 }), o = h("textarea", { id: "m-other", rows: 3, value: m.other.join("\n") });
      const d = formBox(t("Change medicine"), [h("label", null, t("Name and strength"), n), h("label", null, t("Other names suppliers use"), " ", h("span.hint", null, t("one on each line")), o)], t("Save"), async () => {
        await api("PATCH", "medicines/" + m.id, { name: n.value, other: o.value.split(/\r?\n/) }); await again();
      }, h("button.danger", { type: "button", onclick: async () => {
        d.close();
        if (await confirmBox(t("Remove {0}?", m.name), t("Suppliers will no longer see it as a suggestion. Old records stay in your reports."), t("Yes, remove"))) {
          try { await api("DELETE", "medicines/" + m.id); await again(); } catch (e) { toast(e.message); }
        }
      } }, t("Remove this medicine")));
    };
    const rows = h("div.list"), search = h("input", { id: "m-search", placeholder: t("Search"), "aria-label": t("Search medicines"), autocomplete: "off" });
    const draw = () => {
      const q = search.value.trim(), hit = q ? searchNames(ok, q, 60) : ok.slice(0, 60);
      rows.replaceChildren(...hit.map((m) => h("div.row.between", null, h("div", { style: "flex:1" }, h("h3", null, m.name), m.other.length > 0 && h("p.hint", null, t("Also: {0}", m.other.join(", ")))),
        h("button", { "aria-label": t("Change {0}", m.name), onclick: () => edit(m) }, t("Change")))),
        ...(!hit.length && q ? [h("p", null, t("Nothing found."))] : []), ...(!q && ok.length > 60 ? [h("p.hint", null, t("Showing 60 of {0}. Type above to find the others.", ok.length))] : []));
    };
    search.addEventListener("input", draw); draw();
    const starter = h("button", { onclick: () => busy(starter, async () => { const r = await api("POST", "medicines", { names: STARTER }); toast(t("{0} added", count(r.added, "medicine"))); await again(); }) }, t("Start with {0} common medicines", STARTER.length));
    el.replaceChildren(...[h("h1", null, t("Medicines")), h("p", null, t("These names appear as suggestions while a supplier is typing.")),
      h("div.row", null, h("button.main.grow", { onclick: addMany }, t("Add medicines")), !ok.length && starter),
      news.length > 0 && h("section.warn", null, h("h2", null, t("Please check {0}", count(news.length, "new name"))), news.map((m) => askName(m, ok, again))),
      ok.length > 0 && h("div.stack", null, h("h2", null, t("Your list ({0})", ok.length)), search, rows)].filter(Boolean));
  }

  // ---------- settings ----------
  async function settingsPage(el) {
    const n = h("input", { id: "c-name", value: cfg.name }), c = h("input", { id: "c-cur", value: cfg.currency, maxlength: 6 }), u = h("textarea", { id: "c-units", rows: 5, value: cfg.units.map((x) => t(x)).join("\n") });
    const lg = h("select", { id: "c-lang" }, Object.entries(LANGS).map(([k, v]) => h("option", { value: k, selected: k === cfg.lang }, v)));
    const a = h("input", { id: "p-old", type: "password", autocomplete: "current-password" }), b = h("input", { id: "p-new", type: "password", autocomplete: "new-password" });
    const s1 = h("button.main", { onclick: () => busy(s1, async () => { await api("PATCH", "settings", { name: n.value, currency: c.value, lang: lg.value, units: u.value.split(/\r?\n/) }); cfg = await api("GET", "state"); setLang(cfg.lang); toast("Saved"); route(); }) }, t("Save"));
    const s2 = h("button.main", { onclick: () => busy(s2, async () => { await api("PATCH", "settings", { password: a.value, new_password: b.value }); a.value = b.value = ""; toast("Password changed"); }) }, t("Change password"));
    const out = h("button", { onclick: () => busy(out, async () => { await api("POST", "logout", {}); await start(); }) }, t("Log out"));
    el.replaceChildren(...[h("h1", null, t("Settings")), h("section.stack", { style: "max-width:560px" }, h("label", null, t("Pharmacy name"), n), h("label", null, t("Language"), lg), h("label", null, t("Currency sign"), c), h("label", null, t("Units"), " ", h("span.hint", null, t("one on each line")), u), h("div", null, s1)),
      !demo && h("section.stack", { style: "max-width:560px" }, h("h2", null, t("Password")), h("label", null, t("Current password"), a), h("label", null, t("New password (at least 8 characters)"), b), h("div.row", null, s2, out))].filter(Boolean));
  }

  async function start() {
    let s;
    try { s = await api("GET", "state"); } catch (e) {
      root.replaceChildren(h("div.login", null, h("p.err", null, e.message), h("button.main", { onclick: start }, t("Try again"))));
      return;
    }
    setLang(s.lang);
    if (s.setup || s.login) { cfg = null; return gate(s); }
    cfg = s;
    await route();
  }
  addEventListener("hashchange", route);
  await start();
  return () => { stopPage(); removeEventListener("hashchange", route); };
}
