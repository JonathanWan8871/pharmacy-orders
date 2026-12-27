import { h, busy, LOGO } from "./common.js";
import { t, count, setLang, money, parsePrice, tooSmall, isRupiah } from "./i18n.js";
import { parsePercent } from "./offers.js";
import { dayOf, dayBefore } from "./day.js";
import { nameKey, cleanName, searchNames } from "./names.js";

let onReturn; // set while a permanent-link page is open

// The supplier's list is kept on their own phone, so nothing is lost if they
// close the page, and nobody else with the link can see their discounts.
export async function mountSupplier(root, { api, code }) {
  const KEY = "offers:" + code;
  let saved = { who: null, by: {} };
  try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

  const say = (...k) => h("div", null, h("div.bub", null, k));
  const page = (title, sub, talk, foot, who) => {
    root.replaceChildren(h("div.chat", null,
      h("header", null, h("div.brand", null, h("img", { src: LOGO, alt: title }), h("b", null, sub)), who), talk, foot || h("div")));
  };

  page(t("Pharmacy"), "", h("div.talk", null, say(t("Opening…"))));
  let info;
  try { info = await api("GET", "s/" + code); } catch (e) {
    page(t("Pharmacy"), "", h("div.talk", null, say(e.message),
      e.status !== 404 && h("div", null, h("button.main", { onclick: () => mountSupplier(root, { api, code }) }, t("Try again")))));
    return;
  }
  setLang(info.lang);
  // what the supplier offers, as one comparable value
  const value = (l) => (l.price != null ? `${l.price}/${l.unit}` : l.percent);
  document.title = t("Send your offers to {0}", info.pharmacy);
  document.removeEventListener("visibilitychange", onReturn);
  if (info.day) {
    // The permanent link: every day starts empty. Anything typed yesterday but not sent yet is kept.
    if (saved.day !== info.day) {
      const keep = saved.day === dayBefore(info.day);
      for (const k of Object.keys(saved.by)) {
        const lines = keep ? saved.by[k].lines.filter((l) => l.sent !== value(l)).map(({ sent, ...l }) => l) : [];
        saved.by[k] = { lines, removed: [], note: "", at: null };
      }
      saved.day = info.day; save();
    }
    // Suppliers may leave the page open for days: load the new day when they come back to it.
    onReturn = () => {
      if (!document.hidden && root.isConnected && dayOf() !== info.day && !root.querySelector("#med")?.value) mountSupplier(root, { api, code });
    };
    document.addEventListener("visibilitychange", onReturn);
  }
  if (info.closed) {
    page(info.pharmacy, info.title, h("div.talk", null, say(t("This order is closed. Thank you for your help!"))));
    return;
  }

  const me = () => info.suppliers.find((s) => s.id === saved.who);
  // lines: [{name, percent, sent}] or [{name, price, unit, sent}] - sent is what the pharmacy already has
  const label = (l) => (l.price != null ? `${money(l.price, info.currency)} / ${t(l.unit)}` : l.percent + "%");
  const mine = () => (saved.by[saved.who] ||= { lines: [], removed: [], note: "", at: null });

  // Always at the top, so the supplier can see and change who they are.
  const whoPicker = () => h("label.who-am-i", null, h("span", null, t("I am")), h("select", { id: "who", onchange: (e) => { saved.who = +e.target.value || null; save(); me() ? chat() : chooseWho(); } },
    h("option", { value: "", selected: !me() }, t("Choose your name")), info.suppliers.map((s) => h("option", { value: s.id, selected: s.id === saved.who }, s.name))));

  function chooseWho() {
    page(info.pharmacy, info.title, h("div.talk", null,
      say(t("Hello! Please tap your name.")),
      h("div", null, h("div.names", null, info.suppliers.map((s) =>
        h("button", { onclick: () => { saved.who = s.id; save(); chat(); } }, s.name)))),
      say(info.suppliers.length ? t("Not in the list? Please ask the pharmacy to add you.") : t("The pharmacy has not added any suppliers yet."))), null, whoPicker());
  }

  function chat() {
    const talk = h("div.talk", { "aria-live": "polite" });
    const name = h("input", { id: "med", autocomplete: "off", autocapitalize: "words", spellcheck: "false", enterkeyhint: "next", placeholder: t("Type medicine name"), maxlength: 120 });
    const pct = h("input", { id: "pct", autocomplete: "off", enterkeyhint: "done", maxlength: 16 });
    const cur = info.currency || "", unitList = info.units;
    const unit = h("select", { id: "unit", onchange: () => { saved.unit = unit.value; save(); } }, unitList.map((u) => h("option", { value: u, selected: u === saved.unit }, t(u))));
    // The supplier gives either a discount or a price; the last choice is kept for the next medicine.
    const byPct = h("button", { type: "button", onclick: () => { setMode("percent"); pct.focus(); } }, t("Discount") + " %");
    const byPrice = h("button", { type: "button", onclick: () => { setMode("price"); pct.focus(); } }, t("Price") + (cur ? " " + cur : ""));
    const sign = h("b", { "aria-hidden": "true" }), valueBox = h("div.pct", null, sign, pct);
    const means = h("span.small"), per = h("div.per", null, means, h("span", null, t("per")), unit);
    function setMode(m) {
      if (saved.mode !== m) pct.value = "";
      saved.mode = m; save();
      const price = m === "price";
      byPct.setAttribute("aria-pressed", !price); byPrice.setAttribute("aria-pressed", price);
      valueBox.classList.toggle("price", price);
      sign.textContent = price ? cur : "%"; per.hidden = !price;
      // Rupiah needs letters (230rb), so it gets the normal keyboard.
      pct.setAttribute("inputmode", price && isRupiah(cur) ? "text" : "decimal");
      pct.setAttribute("aria-label", t(price ? "Price" : "Discount"));
      pct.placeholder = price ? (isRupiah(cur) ? "230rb" : "0.00") : "12.5";
      hint();
    }
    function hint() {
      err.hidden = true;
      const c = saved.mode === "price" ? parsePrice(pct.value, cur) : null;
      means.textContent = c != null && !tooSmall(c, cur) ? "= " + money(c, cur) : "";
    }
    const sugg = h("div.sugg", { hidden: true });
    const err = h("p.err", { role: "alert", hidden: true });
    const addBtn = h("button", { onclick: () => add() }, t("Add"));
    const sendBtn = h("button.main.wide", { onclick: () => busy(sendBtn, send) });
    const fail = (t, el) => { err.textContent = t; err.hidden = !t; if (t) el?.focus(); return false; };

    function add() {
      const n = cleanName(name.value), p = pct.value.trim();
      if (!nameKey(n)) return fail(t("Please type the medicine name."), name);
      const v = saved.mode === "price" ? { price: parsePrice(p, cur), unit: unit.value } : { percent: parsePercent(p) };
      if (v.percent === null) return fail(t("Please type the discount: a number from 0 to 100, for example 12.5."), pct);
      if (saved.mode === "price" && (v.price == null || tooSmall(v.price, cur)))
        return fail(isRupiah(cur) ? t("Please type the price, for example 230rb or 230.000.") : t("Please type the price, for example 12.50."), pct);
      const s = mine(), k = nameKey(n);
      const old = s.lines.find((l) => nameKey(l.name) === k);
      if (old) s.lines.splice(s.lines.indexOf(old), 1);
      s.lines.push({ name: old?.name ?? n, sent: old?.sent, ...v });
      s.removed = s.removed.filter((r) => nameKey(r) !== k);
      save(); fail("");
      name.value = pct.value = ""; hint(); sugg.hidden = true;
      draw(); name.focus();
      return true;
    }
    async function send() {
      // Typed but forgot to tap Add? Include it.
      if ((name.value.trim() || pct.value.trim()) && !add()) return;
      const s = mine();
      const todo = s.lines.filter((l) => l.sent !== value(l));
      if (!todo.length && !s.removed.length) return void fail(t("Please add a medicine first."), name);
      const note = root.querySelector("#note")?.value.trim() || "";
      const res = await api("POST", "s/" + code, { day: info.day, supplier_id: saved.who, lines: todo.map(({ name, percent, price, unit }) => (price != null ? { name, price_cents: price, unit } : { name, percent })), removed: s.removed, note });
      for (const l of todo) l.sent = value(l);
      Object.assign(s, { removed: [], note: "", at: Date.now() });
      save(); draw();
      document.activeElement?.blur();
      if (res.day !== info.day) { saved.day = res.day; save(); await mountSupplier(root, { api, code }); } // sent on a new day
    }
    const bubble = (l) => h("div.me", null, h(l.sent === value(l) ? "div.bub.offer.sent" : "div.bub.offer", null,
      h("span", null, l.name), h("mark", null, label(l)),
      h("button", { "aria-label": t("Change {0}", l.name), onclick: () => { name.value = l.name; setMode(l.price != null ? "price" : "percent");
        pct.value = l.price != null ? money(l.price, "").trim() : l.percent;
        if (l.price != null) unit.value = l.unit;
        hint(); sugg.hidden = true; pct.focus(); pct.select(); } }, t("Change")),
      h("button", { "aria-label": t("Remove {0}", l.name), onclick: () => {
        const s = mine(); s.lines = s.lines.filter((x) => x !== l);
        if (l.sent != null) s.removed.push(l.name);
        save(); draw();
      } }, t("Remove"))));

    function draw() {
      const s = mine(), done = s.lines.filter((l) => l.sent === value(l)), todo = s.lines.filter((l) => l.sent !== value(l));
      const typedNote = root.querySelector("#note")?.value ?? s.note;
      const pending = todo.length + s.removed.length;
      talk.replaceChildren(...[
        say(t("Hello {0}! Look at the photo we sent you. For each medicine you have, type the name and your discount or price.", me().name)),
        done.map(bubble),
        s.at && say(h("b", null, t("Thank you! We got your list.")), h("br"), t("{0} received. You can close this page, or add more below.", count(done.length, "medicine"))),
        todo.map(bubble),
        s.removed.length > 0 && h("div.me", null, h("div.bub", null, t("Take away: {0}", s.removed.join(", ")))),
        pending > 0 && h("div.me", null, h("div.bub", { style: "width:min(100%,460px)" }, h("label", null, t("Message to the pharmacy (if any)"),
          h("input", { id: "note", value: typedNote, maxlength: 500, placeholder: t("Example: buy 10 free 1"), autocomplete: "off", oninput: (e) => { s.note = e.target.value; save(); } })))),
      ].flat().filter(Boolean));
      sendBtn.hidden = !pending;
      sendBtn.textContent = todo.length ? t("Send {0}", count(todo.length, "medicine")) : t("Send changes");
      talk.scrollTop = talk.scrollHeight;
    }
    name.addEventListener("input", () => {
      const list = searchNames(info.medicines, name.value);
      const exact = list.length === 1 && nameKey(list[0].name) === nameKey(name.value);
      sugg.hidden = !list.length || exact;
      sugg.replaceChildren(...list.map((m) => h("button", { type: "button", onclick: () => { name.value = m.name; sugg.hidden = true; fail(""); pct.focus(); } }, m.name)));
      sugg.scrollTop = 0;
    });
    name.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); sugg.hidden = true; pct.focus(); } });
    pct.addEventListener("focus", () => { sugg.hidden = true; });
    pct.addEventListener("input", hint);
    pct.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } });

    page(info.pharmacy, info.title, talk,
      h("div.compose", null, h("div", null, sugg, err,
        h("div.add", null, h("label", null, t("Medicine"), name), h("div.give", null, h("div.seg", { role: "group", "aria-label": t("Discount or price") }, byPct, byPrice), valueBox, per), addBtn), sendBtn)),
      whoPicker());
    setMode(saved.mode === "price" ? "price" : "percent");
    draw();
  }
  me() ? chat() : chooseWho();
}
