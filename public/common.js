import { t } from "./i18n.js";
// Tiny helpers shared by both pages. Text always goes in as text, never as HTML.
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split(".");
  const el = document.createElement(name || "div");
  if (cls.length) el.className = cls.join(" ");
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value" || k === "checked" || k === "disabled") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return el;
}

export async function httpApi(method, path, data) {
  let res;
  try {
    res = await fetch("/api/" + path, {
      method, headers: data ? { "content-type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined,
    });
  } catch { throw Object.assign(new Error(t("No internet connection. Please try again.")), { status: 0 }); }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(out.error || t("Something went wrong. Please try again.")), { status: res.status });
  return out;
}

let toastTimer;
export function toast(text) {
  document.querySelector(".toast")?.remove();
  document.body.append(h("div.toast", { role: "status" }, text));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => document.querySelector(".toast")?.remove(), 3800);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const t = h("textarea", { value: text, style: "position:fixed;opacity:0" });
  (document.querySelector("dialog[open]") || document.body).append(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch {}
  t.remove();
  return ok;
}

// Runs a button's action once, showing errors in a toast.
export async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  try { await fn(); } catch (e) { toast(e.message); } finally { btn.disabled = false; }
}

// The demo is served from another folder, so the address is worked out from this file or the page.
export const LOGO = new URL("logo.svg", document.baseURI.replace(/\/s\/[^/]*$/, "/")).pathname;
