// An offer is either a discount (percent) or a fixed price for one unit (price_cents + unit).
export const isPrice = (o) => o.price_cents != null;

// "12.5" or "12,5" -> 12.5. Up to 2 decimals, 0 to 100. Null when it is not a discount.
export function parsePercent(text) {
  const s = String(text).trim().replace(/\s*%$/, "").replace(",", ".");
  return /^\d{1,3}(\.\d{0,2})?$/.test(s) && +s <= 100 ? +s : null;
}

// Puts the best offer first.
// Discounts compare by percent and prices compare by price, but a discount can only be compared
// with a price when we know the normal price of the same unit. Otherwise comparable is false,
// and the app must not claim that one is the best.
export function rankOffers(offers, normal = {}, sameUnit = (a, b) => a === b) {
  const prices = offers.filter(isPrice), cuts = offers.filter((o) => !isPrice(o));
  const oneUnit = prices.every((o) => sameUnit(o.unit, prices[0].unit));
  const known = normal.price_cents != null && prices.length > 0 && sameUnit(normal.unit, prices[0].unit);
  const comparable = offers.length < 2 || !prices.length || (oneUnit && (!cuts.length || known));
  const cost = (o) => (isPrice(o) ? o.price_cents : prices.length && known ? (normal.price_cents * (100 - o.percent)) / 100 : -o.percent);
  const list = [...offers].sort((a, b) =>
    comparable || isPrice(a) === isPrice(b) ? cost(a) - cost(b) || a.at - b.at : isPrice(a) - isPrice(b));
  const best = list.length ? cost(list[0]) : null;
  return { list, comparable, isBest: (o) => comparable && Math.abs(cost(o) - best) < 1e-6, sameUnits: oneUnit };
}

// Money for one order line. net=1 means price_cents is the price the supplier gave, so no discount is taken off.
export const lineTotal = (l) =>
  l.price_cents == null ? null : Math.round((l.qty * l.price_cents * (l.net ? 100 : 100 - l.percent)) / 100);
