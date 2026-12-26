// An offer is either a discount (percent) or a fixed price for one unit (price_cents + unit).
export const isPrice = (o) => o.price_cents != null;

// "12.5" or "12,5" -> 12.5. Up to 2 decimals, 0 to 100. Null when it is not a discount.
export function parsePercent(text) {
  const s = String(text).trim().replace(/\s*%$/, "").replace(",", ".");
  return /^\d{1,3}(\.\d{0,2})?$/.test(s) && +s <= 100 ? +s : null;
}

// Among discounts the highest percent wins; among prices the cheapest wins.
// A discount and a price (or prices for a box and a strip) are not the same kind of thing,
// so each kind has its own winner and the boss chooses between them.
// list: the winner of each kind first (discount before price), then the others.
export function rankOffers(offers, unitName = (u) => u) {
  const kind = (o) => (isPrice(o) ? "price " + unitName(o.unit) : "percent");
  const cost = (o) => (isPrice(o) ? o.price_cents : -o.percent);
  const groups = new Map();
  for (const o of [...offers].sort((a, b) => cost(a) - cost(b) || a.at - b.at)) groups.set(kind(o), [...(groups.get(kind(o)) || []), o]);
  const order = [...groups].sort(([a, x], [b, y]) => (b === "percent") - (a === "percent") || y.length - x.length).map(([, g]) => g);
  const winners = order.map((g) => g[0]);
  const winnerFor = (o) => groups.get(kind(o))[0];
  return { list: [...winners, ...order.flatMap((g) => g.slice(1))], winners, winnerFor, isBest: (o) => cost(o) === cost(winnerFor(o)) };
}

// Money for one order line. net=1 means price_cents is the price the supplier gave, so no discount is taken off.
export const lineTotal = (l) =>
  l.price_cents == null ? null : Math.round((l.qty * l.price_cents * (l.net ? 100 : 100 - l.percent)) / 100);
