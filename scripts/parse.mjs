// Turns one row of the Pure Bhakti calendar table into the app's day record.
// dateText: the date cell's text, e.g. "4 Dec 2026\nFriday"
// paras: the text of each paragraph in the second cell, in order.
//   paras[0] is the tithi line, e.g. "Ekādaśī 08:15, K, Sunrise-Set 06:41-17:41, Citrā 20:17, Tithi hari-kathā"
//   the others are the "+..." lines (fasts, break-fast, festivals, appearance and disappearance days, notes).
// Day record: { d: "2026-12-04", t: "Ekādaśī", p: "K"|"G", r: "06:41", s: "17:41", e: [{ k, t }] }
// Event kinds k: fast (Ekādaśī vrata, t = its name), brk (break-fast window "06:41-09:22"),
//   xfast (other fast days), vais (appearance or disappearance), fest (festival or other observance), note.

const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const clean = s => String(s || "").replace(/\s+/g, " ").replace(/^\+\s*/, "").trim();

export function parseDate(text) {
  const m = String(text).match(/(\d{1,2})\s+([A-Z][a-z]{2})[a-z]*\s+(\d{4})/);
  if (!m || !MON[m[2]]) return null;
  return `${m[3]}-${String(MON[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export function parseEvent(raw) {
  const t = clean(raw).replace(/,?\s*Tithi hari-kathā\s*$/i, "").trim();
  if (!t) return null;
  // lines that only describe the sky, not observances
  if (/^\S+(\s+nakṣatra)?\s+up to\s+\*?\d/i.test(t)) return null;
  if (/^Sun enters /i.test(t)) return null;
  let m = t.match(/FASTING FOR\s+(.+?)\s+EKĀDAŚĪ/i);
  if (m) return { k: "fast", t: m[1].trim() };
  m = t.match(/^Break fast\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/i);
  if (m) return { k: "brk", t: `${m[1]}-${m[2]}` };
  m = t.match(/^Break fast\s+(?:soon\s+)?after\s+(\d{1,2}:\d{2})/i);
  if (m) return { k: "brk", t: `after ${m[1]}` };
  if (/additional break fast time/i.test(t)) return { k: "note", t: "Other break-fast times relate to Śrī Kṛṣṇa's birth star, Rohiṇī (see purebhakti.com)" };
  if (/^See introduction/i.test(t)) return null;
  // month-long Cāturmāsya vows are observances, not fast days
  if (/for one month|for a month/i.test(t)) return { k: "fest", t };
  if (/not suitable for fasting/i.test(t)) return { k: "note", t: "Ekādaśī tithi, not suitable for fasting (fast the following day)" };
  if (/eclipse/i.test(t)) return { k: "note", t: t.replace(/\(\s*Check visibility for your location\s*\)/i, "(check visibility for Hilo)") };
  if (/\bfast\b/i.test(t)) return { k: "xfast", t: t.replace(/\s+-\s+/g, " — ") };
  if (/[~-]\s*(dis)?(app?earr?ann?ce|ppearance)\b|^appearance of |^disappearance of /i.test(t))
    return { k: "vais", t: t.replace(/disppearance/i, "Disappearance").replace(/appearannce/i, "Appearance").replace(/ - (Appearance|Disappearance)$/, " ~ $1") };
  return { k: "fest", t };
}

export function parseRow(dateText, paras) {
  const d = parseDate(dateText);
  if (!d || !paras || !paras.length) return null;
  const head = clean(paras[0]);
  const tithi = head.split(/[\s,]+/)[0];
  const pk = (head.match(/,\s*([GK])\s*,/) || [])[1] || "";
  const rs = head.match(/Sunrise-Set\s+(\d{1,2}:\d{2})-(\d{1,2}:\d{2})/) || [];
  const e = paras.slice(1).map(parseEvent).filter(Boolean);
  return { d, t: tithi, p: pk, r: rs[1] || "", s: rs[2] || "", e };
}

// Sanity checks before a fresh scrape replaces the saved dates.
export function checkDays(days) {
  const problems = [];
  if (days.length < 60) problems.push(`only ${days.length} days`);
  if (!days.some(x => x.e.some(e => e.k === "fast"))) problems.push("no Ekādaśī fasts found");
  if (!days.some(x => x.e.some(e => e.k === "brk"))) problems.push("no break-fast times found");
  if (days.filter(x => !x.r).length > days.length / 10) problems.push("sunrise missing on many days");
  for (let i = 1; i < days.length; i++) if (days[i].d <= days[i - 1].d) { problems.push(`dates out of order at ${days[i].d}`); break; }
  return problems;
}
