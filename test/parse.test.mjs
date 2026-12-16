// node test/parse.test.mjs — checks the parser on rows copied from the Hilo calendar page (15 Dec 2026).
import assert from "node:assert/strict";
import { parseRow, checkDays } from "../scripts/parse.mjs";

const r1 = parseRow("4 Dec 2026\nFriday", [
  "Ekādaśī 08:15, K, Sunrise-Set 06:41-17:41, Citrā 20:17",
  "+ŚUDDHA EKĀDAŚĪ VRATA: FASTING FOR Utpannā EKĀDAŚĪ",
  "+Śrīla Narahari Sarakāra Ṭhākura ~ Disappearance",
]);
assert.deepEqual(r1, { d: "2026-12-04", t: "Ekādaśī", p: "K", r: "06:41", s: "17:41", te: "08:15", n: "Citrā", ne: "20:17", e: [
  { k: "fast", t: "Utpannā" }, { k: "vais", t: "Śrīla Narahari Sarakāra Ṭhākura ~ Disappearance" }] });

const r2 = parseRow("19 Mar 2027\nFriday", [
  "Dvādaśī 07:48, G, Sunrise-Set 06:25-18:31, Āśleṣā 10:01",
  "+Trayodaśī up to *05:16",
  "+Break fast 06:25 - 07:48 HST (UTC -10)",
  "+Śrī Mādhavendra Purī ~ Disappearance",
]);
assert.deepEqual(r2.e, [{ k: "brk", t: "06:25-07:48" }, { k: "vais", t: "Śrī Mādhavendra Purī ~ Disappearance" }]);
assert.equal(r2.p, "G");

const r3 = parseRow("21 Mar 2027 Sunday", [
  "Pūrṇimā *00:44, G, Sunrise-Set 06:23-18:32, P.Phalgunī 06:36, Tithi hari-kathā",
  "+U.Phalgunī nakṣatra up to *05:15",
  "+Śrī Gaura Pūrṇimā - Appearance of Śrī Kṛṣṇa Caitanya Mahāprabhu - Fast till moonrise, then Ekādaśī preparations only",
]);
assert.equal(r3.e.length, 1);
assert.equal(r3.e[0].k, "xfast");

const r4 = parseRow("19 Dec 2026 Saturday", [
  "Ekādaśī *04:45, G, Sunrise-Set 06:49-17:46, Aśvinī 23:24, Tithi hari-kathā",
  "+(not suitable for fasting, see following day)",
  "+Advent of Śrīmad Bhagavad-gītā ~ Śrī Krishna spoke Gītā to Arjuna",
  "+Śrī Śrīmad Bhakti Suhṛt Akiñcana Gosvāmī Mahārāja ~ disppearance",
  "+Daśamī up to *06:40, Tithi hari-kathā",
  "+Sun enters Sagittarius",
  "+annular solar eclipse: ( Check visibility for your location ) 02:57:51 [HST (UTC -10), Feb 6] - start of eclipse",
]);
assert.deepEqual(r4.e.map(e => e.k), ["note", "fest", "vais", "note"]);
assert.match(r4.e[2].t, /~ Disappearance$/);
assert.match(r4.e[3].t, /check visibility for Hilo/);
assert.equal(r4.e[3].t, "Annular solar eclipse, Feb 6, 02:57–02:57 HST (check visibility for Hilo)");

const r5 = parseRow("2 May 2027 Sunday", ["Dvādaśī 11:02, K, Sunrise-Set 05:52-18:46", "+Break fast soon after 10:30 HST (UTC -10)"]);
assert.deepEqual(r5.e, [{ k: "brk", t: "after 10:30" }]);
const r6 = parseRow("17 Jul 2027 Saturday", ["Pūrṇimā 10:00, G, Sunrise-Set 05:58-19:16",
  "+Fast from sak, green leafy vegetables, for one month", "+See introduction for other Vrata fast items and observances",
  "+[*above additional break fast time(s) given in respect to Sri Kṛṣṇa's birth star, Rohinī (more info click here) ]"]);
assert.deepEqual(r6.e.map(e => e.k), ["fest", "note"]);

const r7 = parseRow("7 May 2027 Friday", ["Dvitīyā 10:00, G, Sunrise-Set 05:48-18:50",
  "+Śrī Śrīmad Bhakti Vicāra Yāyāvara Gosvāmī Mahārāja - Appearance", "+Śrī Śrīmad Bhakti Vilāsa Tīrtha Gosvāmī Mahārāja ~ Appearannce"]);
assert.deepEqual(r7.e.map(e => e.k), ["vais", "vais"]);
assert.match(r7.e[0].t, /~ Appearance$/);

const r8 = parseRow("10 Jan 2027 Sunday", [
  { text: "Tritīyā 17:59, G, Sunrise-Set 06:57-17:59, Dhaniṣṭhā *02:22, Tithi hari-kathā", href: "https://www.purebhakti.com/tags/289" },
  { text: "+Śrīla Jīva Gosvāmī ~ Disappearance", href: "https://www.purebhakti.com/tags/387,289" },
  { text: "+Śrī Jagadīśa Paṇḍita ~ Disappearance", href: "" },
], "Nārāyaṇa");
assert.deepEqual(r8, { d: "2027-01-10", t: "Tritīyā", p: "G", r: "06:57", s: "17:59", te: "17:59", n: "Dhaniṣṭhā", ne: "*02:22", m: "Nārāyaṇa",
  h: "https://www.purebhakti.com/tags/289", e: [
  { k: "vais", t: "Śrīla Jīva Gosvāmī ~ Disappearance", u: "https://www.purebhakti.com/tags/387,289" },
  { k: "vais", t: "Śrī Jagadīśa Paṇḍita ~ Disappearance" }] });
const r9 = parseRow("15 Dec 2026", ["Saptamī --:--, G, Sunrise-Set 06:47-17:44, Śatabhiṣā 22:31"]);
assert.equal(r9.te, "--:--"); assert.equal(r9.n, "Śatabhiṣā");
const r10 = parseRow("9 Dec 2026", ["Pratipat 17:17, G, Sunrise-Set 06:44-17:42, Mūlā --:--, Tithi hari-kathā"]);
assert.equal(r10.ne, "--:--");

const ec = parseRow("1 Aug 2027", ["Navamī 10:00, K, Sunrise-Set 06:00-19:00",
  "+total solar eclipse: ( Check visibility for your location ) 21:30:17 [HST (UTC -10), Aug 1] - start of eclipse 22:23:29 [HST (UTC -10), Aug 1] - start ofannularity/totality 00:06:39 [HST (UTC -10), Aug 2] - maximum eclipse point 02:43:08 [HST (UTC -10), Aug 2] - end of eclipse"]).e[0];
assert.equal(ec.t, "Total solar eclipse, Aug 1 21:30 – Aug 2 02:43 HST (check visibility for Hilo)");
assert.deepEqual(ec.x, ["Aug 1 21:30 — start of eclipse", "Aug 1 22:23 — start of annularity/totality", "Aug 2 00:06 — maximum eclipse point", "Aug 2 02:43 — end of eclipse"]);
const mis = parseRow("13 Jun 2027", ["Ṣaṣṭhī 10:00, G, Sunrise-Set 05:40-19:10",
  "+Śrīmatī Gaṇgāmātā Gosvāminī Appearance", "+Tridaṇḍisvāmī Śrīla Bhaktivedānta Swāmī Mahārāja's Appearance Festival", "+Rādhā-Govinda Jhūlana-yātrā ends"]);
assert.deepEqual(mis.e.map(e => e.k), ["vais", "vais", "fest"]);

assert.equal(parseRow("DATE", ["Tithi (ends)"]), null);
assert.ok(checkDays([r1]).length > 0);
console.log("parse tests passed");
