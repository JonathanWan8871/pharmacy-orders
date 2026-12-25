// Medicine-name matching, shared by the server and both pages.

// "Panadol 500 mg" and "panadol-500MG" are the same medicine.
export const nameKey = (s) =>
  String(s).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}.%+/]/gu, "").slice(0, 160);

export const cleanName = (s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 120);

const numbers = (s) => (String(s).match(/\d+(\.\d+)?/g) || []).map(Number).sort((a, b) => a - b).join(",");
const letters = (s) => nameKey(s).replace(/[^\p{L}\p{M}]/gu, "");

function similarity(a, b) {
  const grams = (s) => {
    const out = new Map();
    for (let i = 0; i < s.length - 1; i++) out.set(s.slice(i, i + 2), (out.get(s.slice(i, i + 2)) || 0) + 1);
    return out;
  };
  if (a.length < 2 || b.length < 2) return 0;
  const A = grams(a), B = grams(b);
  let hit = 0;
  for (const [g, n] of A) hit += Math.min(n, B.get(g) || 0);
  return (2 * hit) / (a.length + b.length - 2);
}

// Suggestions while typing. list: [{name, other:[...]}]
export function searchNames(list, query, max = 6) {
  const words = cleanName(query).split(" ").map(nameKey).filter(Boolean);
  if (!words.length) return [];
  const whole = words.join("");
  const scored = [];
  for (const m of list) {
    let best = 0;
    for (const n of [m.name, ...(m.other || [])]) {
      const k = nameKey(n);
      let s = 0;
      if (k === whole) s = 4;
      else if (k.startsWith(whole)) s = 3;
      else if (k.includes(whole) || words.every((w) => k.includes(w))) s = 2;
      else if (whole.length >= 4) {
        // Spelling mistakes: compare with the start of the name, so half-typed words match too.
        const q = letters(query), t = letters(n);
        const sim = Math.max(similarity(q, t), similarity(q, t.slice(0, q.length)));
        if (sim >= 0.55) s = sim;
      }
      if (s > best) best = s;
    }
    if (best) scored.push([best, m]);
  }
  // Spelling guesses are only shown when nothing really matches.
  const real = scored.filter((x) => x[0] >= 2);
  return (real.length ? real : scored).sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name, "en", { numeric: true })).slice(0, max).map((x) => x[1]);
}

// "Is this the same as...?" Never suggests a different strength (500mg vs 650mg).
export function similarNames(list, name, max = 3) {
  const n = numbers(name), q = letters(name);
  const scored = [];
  for (const m of list) {
    let best = 0;
    for (const x of [m.name, ...(m.other || [])]) {
      const xn = numbers(x);
      if (n && xn && n !== xn) continue;
      const t = letters(x);
      let s = similarity(q, t);
      if (q.length >= 4 && t.length >= 4 && (t.startsWith(q) || q.startsWith(t))) s = Math.max(s, 0.7);
      if (s > best) best = s;
    }
    if (best >= 0.5) scored.push([best, m]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, max).map((x) => x[1]);
}
