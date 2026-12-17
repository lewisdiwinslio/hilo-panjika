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
  if (/eclipse/i.test(t)) return eclipse(t);
  if (/\bfast\b/i.test(t)) return { k: "xfast", t: t.replace(/\s+-\s+/g, " — ") };
  if (/[~-]\s*(dis)?(app?earr?ann?ce|ppearance)\b|^appearance of |^disappearance of |\s(appearance|disappearance)( festival)?$/i.test(t))
    return { k: "vais", t: t.replace(/disppearance/i, "Disappearance").replace(/appearannce/i, "Appearance").replace(/ - (Appearance|Disappearance)$/, " ~ $1") };
  return { k: "fest", t };
}

// paras items are strings or { text, href }; href is the purebhakti.com hari-kathā link in that paragraph, if any.
// masa is the month name from the table's header rows, e.g. "Keśava".
// Extra day fields: te tithi end ("08:15", "*04:45" = after midnight, "--:--" = runs past the next sunrise),
//   n nakṣatra and ne its end time, m māsa, h the day's hari-kathā link; events may carry u, their own link.
const TAGS = /^https:\/\/(www\.)?purebhakti\.com\/tags\//;
// "annular solar eclipse: (Check visibility…) 02:57:51 [HST (UTC -10), Feb 6] - start of eclipse 04:04:05 […] - …"
// becomes one short line, with each phase kept in x for the day's panel.
export function eclipse(t) {
  const name = t.split(":")[0].trim();
  const ph = [...t.matchAll(/(\d{1,2}:\d{2}):\d{2}\s*\[[^\]]*?,\s*([A-Z][a-z]{2} \d{1,2})\]\s*-\s*(.+?)(?=\s+\d{1,2}:\d{2}:\d{2}\s*\[|$)/g)]
    .map(m => ({ time: m[1], day: m[2], what: m[3].trim().replace(/ofannularity/i, "of annularity").replace(/^Maximum/, "maximum") }));
  const Name = name.charAt(0).toUpperCase() + name.slice(1);
  if (!ph.length) return { k: "note", t: `${Name} (check visibility for Hilo)` };
  const a = ph[0], b = ph.at(-1);
  const span = a.day === b.day ? `${a.day}, ${a.time}–${b.time}` : `${a.day} ${a.time} – ${b.day} ${b.time}`;
  return { k: "note", t: `${Name}, ${span} HST (check visibility for Hilo)`, x: ph.map(p => `${p.day} ${p.time} — ${p.what}`) };
}

export function parseRow(dateText, paras, masa) {
  const d = parseDate(dateText);
  if (!d || !paras || !paras.length) return null;
  const P = paras.map(x => typeof x === "string" ? { text: x } : x);
  const head = clean(P[0].text);
  const hm = head.match(/^(\S+)\s+(\*?[\d-]{1,2}:[\d-]{2}),\s*([GK]),\s*Sunrise-Set\s+(\d{1,2}:\d{2})-(\d{1,2}:\d{2}),\s*(.+?)\s+(\*?[\d-]{1,2}:[\d-]{2})/);
  const tithi = (hm ? hm[1] : head.split(/[\s,]+/)[0]).replace(/^Astamī$/, "Aṣṭamī");   // the site spells it without its dots
  const pk = hm ? hm[3] : (head.match(/,\s*([GK])\s*,/) || [])[1] || "";
  const rs = hm ? [, hm[4], hm[5]] : head.match(/Sunrise-Set\s+(\d{1,2}:\d{2})-(\d{1,2}:\d{2})/) || [];
  const e = [];
  for (const x of P.slice(1)) {
    const ev = parseEvent(x.text);
    if (!ev) continue;
    if (x.href && TAGS.test(x.href) && (ev.k === "vais" || ev.k === "fest" || ev.k === "xfast")) ev.u = x.href;
    e.push(ev);
  }
  const day = { d, t: tithi, p: pk, r: rs[1] || "", s: rs[2] || "", e };
  if (hm) { day.te = hm[2]; day.n = hm[6]; day.ne = hm[7]; }
  if (masa) day.m = masa;
  if (P[0].href && TAGS.test(P[0].href)) day.h = P[0].href;
  return day;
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
