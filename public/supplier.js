import { h, busy, LOGO } from "./common.js";
import { t, count, setLang } from "./i18n.js";
import { nameKey, cleanName, searchNames } from "./names.js";

// The supplier's list is kept on their own phone, so nothing is lost if they
// close the page, and nobody else with the link can see their discounts.
export async function mountSupplier(root, { api, code }) {
  const KEY = "offers:" + code;
  let saved = { who: null, by: {} };
  try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

  const say = (...k) => h("div", null, h("div.bub", null, k));
  const page = (title, sub, talk, foot, right) => {
    root.replaceChildren(h("div.chat", null,
      h("header", null, h("div.brand", null, h("img", { src: LOGO, alt: title }), h("span.small", null, sub)), right), talk, foot || h("div")));
  };

  page(t("Pharmacy"), "", h("div.talk", null, say(t("Opening…"))));
  let info;
  try { info = await api("GET", "s/" + code); } catch (e) {
    page(t("Pharmacy"), "", h("div.talk", null, say(e.message),
      e.status !== 404 && h("div", null, h("button.main", { onclick: () => mountSupplier(root, { api, code }) }, t("Try again")))));
    return;
  }
  setLang(info.lang);
  document.title = t("Send your discounts to {0}", info.pharmacy);
  if (info.closed) {
    page(info.pharmacy, info.title, h("div.talk", null, say(t("This order is closed. Thank you for your help!"))));
    return;
  }

  const me = () => info.suppliers.find((s) => s.id === saved.who);
  // lines: [{name, percent, sent}] - sent is the percent the pharmacy already has
  const mine = () => (saved.by[saved.who] ||= { lines: [], removed: [], note: "", at: null });

  function chooseWho() {
    page(info.pharmacy, info.title, h("div.talk", null,
      say(t("Hello! Please tap your name.")),
      h("div", null, h("div.names", null, info.suppliers.map((s) =>
        h("button", { onclick: () => { saved.who = s.id; save(); chat(); } }, s.name)))),
      say(info.suppliers.length ? t("Not in the list? Please ask the pharmacy to add you.") : t("The pharmacy has not added any suppliers yet."))));
  }

  function chat() {
    const talk = h("div.talk", { "aria-live": "polite" });
    const name = h("input", { id: "med", autocomplete: "off", autocapitalize: "words", spellcheck: "false", enterkeyhint: "next", placeholder: t("Type medicine name"), maxlength: 120 });
    const pct = h("input", { id: "pct", inputmode: "numeric", autocomplete: "off", enterkeyhint: "done", placeholder: "0", maxlength: 3 });
    const sugg = h("div.sugg", { hidden: true });
    const err = h("p.err", { role: "alert", hidden: true });
    const addBtn = h("button", { onclick: () => add() }, t("Add"));
    const sendBtn = h("button.main.wide", { onclick: () => busy(sendBtn, send) });
    const fail = (t, el) => { err.textContent = t; err.hidden = !t; if (t) el?.focus(); return false; };

    function add() {
      const n = cleanName(name.value), p = pct.value.trim();
      if (!nameKey(n)) return fail(t("Please type the medicine name."), name);
      if (!/^\d{1,3}$/.test(p) || +p > 100) return fail(t("Please type the discount: a number from 0 to 100."), pct);
      const s = mine(), k = nameKey(n);
      const old = s.lines.find((l) => nameKey(l.name) === k);
      if (old) { old.percent = +p; s.lines.splice(s.lines.indexOf(old), 1); s.lines.push(old); }
      else s.lines.push({ name: n, percent: +p });
      s.removed = s.removed.filter((r) => nameKey(r) !== k);
      save(); fail("");
      name.value = pct.value = ""; sugg.hidden = true;
      draw(); name.focus();
      return true;
    }
    async function send() {
      // Typed but forgot to tap Add? Include it.
      if ((name.value.trim() || pct.value.trim()) && !add()) return;
      const s = mine();
      const todo = s.lines.filter((l) => l.sent !== l.percent);
      if (!todo.length && !s.removed.length) return void fail(t("Please add a medicine first."), name);
      const note = root.querySelector("#note")?.value.trim() || "";
      await api("POST", "s/" + code, { supplier_id: saved.who, lines: todo.map(({ name, percent }) => ({ name, percent })), removed: s.removed, note });
      for (const l of todo) l.sent = l.percent;
      Object.assign(s, { removed: [], note: "", at: Date.now() });
      save(); draw();
      document.activeElement?.blur();
    }
    const bubble = (l) => h("div.me", null, h(l.sent === l.percent ? "div.bub.offer.sent" : "div.bub.offer", null,
      h("span", null, l.name), h("mark", null, l.percent + "%"),
      h("button", { "aria-label": t("Change {0}", l.name), onclick: () => { name.value = l.name; pct.value = l.percent; sugg.hidden = true; pct.focus(); pct.select(); } }, t("Change")),
      h("button", { "aria-label": t("Remove {0}", l.name), onclick: () => {
        const s = mine(); s.lines = s.lines.filter((x) => x !== l);
        if (l.sent != null) s.removed.push(l.name);
        save(); draw();
      } }, t("Remove"))));

    function draw() {
      const s = mine(), done = s.lines.filter((l) => l.sent === l.percent), todo = s.lines.filter((l) => l.sent !== l.percent);
      const typedNote = root.querySelector("#note")?.value ?? s.note;
      const pending = todo.length + s.removed.length;
      talk.replaceChildren(...[
        say(t("Hello {0}! Look at the photo we sent you. For each medicine you have, type the name and your discount.", me().name)),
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
    pct.addEventListener("input", () => { pct.value = pct.value.replace(/\D/g, ""); });
    pct.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } });

    page(info.pharmacy, info.title, talk,
      h("div.compose", null, h("div", null, sugg, err,
        h("div.add", null, h("label", null, t("Medicine"), name), h("label.pct", null, t("Discount"), pct, h("b", { "aria-hidden": "true" }, "%")), addBtn), sendBtn)),
      h("button.link", { onclick: () => { saved.who = null; save(); chooseWho(); } }, t("Not {0}?", me().name)));
    draw();
  }
  me() ? chat() : chooseWho();
}
