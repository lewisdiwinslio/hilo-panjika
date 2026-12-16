// Builds two calendar feeds from data/hilo.json, for subscribing in Google Calendar (or any calendar app):
//   data/hilo-fasts.ics  Ekādaśī and other fast days (all-day) and each pāraṇa window (timed)
//   data/hilo-all.ics    the same, plus festivals and appearance and disappearance days (all-day)
// Run after the weekly fetch; node scripts/make-ics.mjs
import { readFile, writeFile } from "node:fs/promises";

const dir = new URL("../data/", import.meta.url);
const data = JSON.parse(await readFile(new URL("hilo.json", dir), "utf8"));
const days = data.days;
const SITE = "https://lewisdiwinslio.github.io/hilo-panjika/";
// stamp with the time the dates were fetched, so the files only change when the dates do
const stamp = new Date(data.fetched || Date.now()).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

const esc = s => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
// fold to 75 octets per line, as the format requires
const fold = line => {
  const out = []; let cur = "", bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ""; bytes = 0; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
};
const ymd = s => s.replace(/-/g, "");
const nextDay = s => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
// Hawaiʻi has no daylight saving: HST is always UTC−10
const utc = (date, hhmm) => { const [h, m] = hhmm.split(":").map(Number); const d = new Date(Date.UTC(...date.split("-").map((v, i) => i === 1 ? v - 1 : +v), h + 10, m)); return d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z"); };

const isFast = d => d.e.some(e => e.k === "fast" || e.k === "xfast");
const fastTitle = d => { const f = d.e.find(e => e.k === "fast"); return f ? `${f.t} Ekādaśī (fast)` : d.e.find(e => e.k === "xfast").t.split(/ ~ | — | - /)[0] + " (fast)"; };

function allDay(d, title, desc, uid) {
  return ["BEGIN:VEVENT", `UID:${uid}@hilo-panjika`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(d)}`, `DTEND;VALUE=DATE:${ymd(nextDay(d))}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`, "TRANSP:TRANSPARENT", `URL:${SITE}`, "END:VEVENT"];
}
function timed(date, from, to, title, desc, uid) {
  return ["BEGIN:VEVENT", `UID:${uid}@hilo-panjika`, `DTSTAMP:${stamp}`, `DTSTART:${utc(date, from)}`, `DTEND:${utc(date, to)}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`, `URL:${SITE}`, "END:VEVENT"];
}

function build(all) {
  const ev = [];
  days.forEach((d, i) => {
    if (isFast(d)) {
      const n = days.slice(i + 1, i + 5).find(x => x.e.some(e => e.k === "brk"));
      const w = n && n.e.find(e => e.k === "brk").t;
      const x = d.e.find(e => e.k === "xfast");
      ev.push(allDay(d.d, fastTitle(d), [x ? x.t : "", w ? `Break fast ${n.d}, ${w.startsWith("after") ? "soon " + w : w} HST.` : "", "Śrī Caitanya Pañjikā, Hilo"].filter(Boolean).join("\n"), `fast-${d.d}`));
    }
    const b = d.e.find(e => e.k === "brk");
    if (b) {
      let [from, to] = b.t.replace("after ", "").split("-");
      if (!to) { const [h, m] = from.split(":").map(Number); to = `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`; }
      ev.push(timed(d.d, from, to, "Break fast (pāraṇa)", `Break fast ${b.t.startsWith("after") ? "soon " + b.t : "between " + b.t} HST. Śrī Caitanya Pañjikā, Hilo`, `parana-${d.d}`));
    }
    if (all) d.e.forEach((e, j) => {
      if (e.k === "vais" || e.k === "fest") ev.push(allDay(d.d, e.t, (e.u ? `Hari-kathā: ${e.u}\n` : "") + "Śrī Caitanya Pañjikā, Hilo", `${e.k}-${d.d}-${j}`));
    });
  });
  const name = all ? "Hilo Vaiṣṇava Calendar" : "Hilo Ekādaśī & pāraṇa";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//hilo-panjika//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`, "X-WR-TIMEZONE:Pacific/Honolulu", "REFRESH-INTERVAL;VALUE=DURATION:P1D", "X-PUBLISHED-TTL:P1D",
    ...ev.flat(), "END:VCALENDAR"];
  return lines.map(fold).join("\r\n") + "\r\n";
}

await writeFile(new URL("hilo-fasts.ics", dir), build(false));
await writeFile(new URL("hilo-all.ics", dir), build(true));
console.log(`Feeds written from ${days.length} days`);
