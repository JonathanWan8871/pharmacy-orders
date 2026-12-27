// The pharmacy is in Medan (WIB, UTC+7, no summer time). A new day starts at midnight there,
// wherever the phone or the server is.
const WIB = 7 * 3600000;
export const dayOf = (ms = Date.now()) => new Date(ms + WIB).toISOString().slice(0, 10); // "2026-12-27"
export const dayBefore = (day) => new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);
export const dayEnd = (day) => Date.parse(day) + 86400000 - WIB; // midnight after that day, in ms
export const dayName = (day, locale) =>
  new Date(Date.parse(day)).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
