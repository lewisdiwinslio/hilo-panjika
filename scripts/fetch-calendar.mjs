// Reads the Hilo calendar from purebhakti.com the way a person would (time zone -10:00 Hawaii, then Hilo),
// and writes data/hilo.json. Run by .github/workflows/update-calendar.yml; locally: node scripts/fetch-calendar.mjs
// It leaves the saved file alone if the page can't be read or the result looks wrong.
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
import { parseRow, checkDays } from "./parse.mjs";

const PAGE = "https://www.purebhakti.com/resources/vaisnava-calendar";
const OUT = new URL("../data/hilo.json", import.meta.url);

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 90000 });

  // 1. time zone
  const tz = page.locator("select").filter({ has: page.locator("option", { hasText: "-10:00 Hawaii" }) }).first();
  await tz.waitFor({ timeout: 60000 });
  const tzValue = await tz.locator("option", { hasText: "-10:00 Hawaii" }).first().getAttribute("value");
  await tz.selectOption(tzValue ?? { label: "-10:00 Hawaii" });
  await page.getByRole("button", { name: /Submit Time Zone/i }).click();

  // 2. nearby location
  const loc = page.locator("select").filter({ has: page.locator("option", { hasText: "Hilo" }) }).first();
  await loc.waitFor({ timeout: 60000 });
  const hiloOpt = loc.locator("option", { hasText: "Hilo" }).first();
  const hiloLabel = (await hiloOpt.textContent()).trim();
  const hiloValue = await hiloOpt.getAttribute("value");
  await loc.selectOption(hiloValue ?? { label: hiloLabel });
  await page.getByRole("button", { name: /Get Calendar/i }).click();
  await page.getByText(/Current Location:\s*Hilo/i).waitFor({ timeout: 90000 });

  // the page adds months as it is scrolled or as they arrive: scroll to the end until the row count stops growing
  const count = () => page.locator("table tr td").count();
  let last = -1, steady = 0;
  for (let i = 0; i < 120 && steady < 4; i++) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1500);
    const n = await count();
    steady = n === last ? steady + 1 : 0;
    last = n;
  }
  console.log(`Table cells after loading: ${last}`);

  // 3. rows: month headers (th) set the māsa; day rows have a date cell and a cell of paragraphs
  const rows = await page.$$eval("table tr", trs => {
    let masa = "";
    const out = [];
    for (const tr of trs) {
      const tds = tr.querySelectorAll("td");
      if (tds.length < 2) {
        const m = tr.innerText.match(/([^\s-]+)\s+Māsa/);
        if (m) masa = m[1];
        continue;
      }
      const ps = [...tds[1].querySelectorAll("p")];
      const paras = (ps.length ? ps : [tds[1]]).map(p => {
        const a = [...p.querySelectorAll("a[href]")].find(a => /\/tags\//.test(a.href));
        return { text: p.innerText, href: a ? a.href : "" };
      });
      out.push({ date: tds[0].innerText, paras, masa });
    }
    return out;
  });

  const days = rows.map(r => parseRow(r.date, r.paras, r.masa)).filter(Boolean);
  const problems = checkDays(days);
  if (problems.length) throw new Error("Calendar looks wrong, keeping the saved dates: " + problems.join("; "));

  const updated = (await page.getByText(/Last updated:/i).first().textContent().catch(() => "") || "").replace(/.*Last updated:\s*/i, "").trim();
  const data = {
    source: PAGE,
    location: hiloLabel.replace(/\s+-10:00$/, ""),
    calendarUpdated: updated,
    fetched: new Date().toISOString(),
    days,
  };

  // write only when the dates themselves changed, so the repo isn't touched every week for nothing
  let old = null;
  try { old = JSON.parse(await readFile(OUT, "utf8")); } catch {}
  const same = old && JSON.stringify(old.days) === JSON.stringify(days) && old.calendarUpdated === updated;
  if (same) { console.log(`No change: ${days.length} days, ${days[0].d} to ${days.at(-1).d}`); }
  else {
    await writeFile(OUT, JSON.stringify(data, null, 0).replace(/\},\{"d"/g, '},\n{"d"') + "\n");
    console.log(`Saved ${days.length} days, ${days[0].d} to ${days.at(-1).d} (calendar updated ${updated || "?"})`);
  }
} finally {
  await browser.close();
}
