// Moonrise and moonset for Hilo, worked out on the phone so they need no internet.
// The moon's position uses the main terms of the lunar theory in Jean Meeus, "Astronomical Algorithms" (ch. 47);
// rise and set are found by stepping through the day two hours at a time and fitting a curve to the moon's height
// (the stepping method of the SunCalc library by Vladimir Agafonkin, BSD-2-Clause). Checked against timeanddate.com's
// moonrise and moonset table for Hilo (March 2027): the same to the minute.
(() => {
  const RAD = Math.PI / 180, DAY = 864e5, J1970 = 2440588, J2000 = 2451545, OBL = RAD * 23.4393;
  const sin = Math.sin, cos = Math.cos;
  // [D, M, M', F, longitude (1e-6°), distance (1e-3 km)]
  const LR = [[0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],[0,0,2,0,213618,-569925],
    [0,1,0,0,-185116,48888],[0,0,0,2,-114332,-3149],[2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],[2,0,1,0,53322,-170733],
    [2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],[1,0,0,0,-34720,108743],[0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],
    [0,0,1,2,-12528,0],[0,0,1,-2,10980,79661],[4,0,-1,0,10675,-34782],[0,0,3,0,10034,-23210],[4,0,-2,0,8548,-21636],
    [2,1,-1,0,-7888,24208],[2,1,0,0,-6766,30824],[1,0,-1,0,-5163,-8379],[1,1,0,0,4987,-16675],[2,-1,1,0,4036,-12831],
    [2,0,2,0,3994,-10445],[4,0,0,0,3861,-11650],[2,0,-3,0,3665,14403],[0,1,-2,0,-2689,-7003],[2,0,-1,2,-2602,0],
    [2,-1,-2,0,2390,10056],[1,0,1,0,-2348,6322],[2,-2,0,0,2236,-9884]];
  // [D, M, M', F, latitude (1e-6°)]
  const B = [[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],[2,0,-1,1,55413],[2,0,-1,-1,46271],
    [2,0,0,1,32573],[0,0,2,1,17198],[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],[2,0,1,1,4200]];
  const norm = x => ((x % 360) + 360) % 360;
  const moon = date => {
    const d = date.valueOf() / DAY - 0.5 + J1970 - J2000, T = d / 36525;
    const Lp = norm(218.3164477 + 481267.88123421 * T), D = norm(297.8501921 + 445267.1114034 * T),
      M = norm(357.5291092 + 35999.0502909 * T), Mp = norm(134.9633964 + 477198.8675055 * T), F = norm(93.2720950 + 483202.0175233 * T);
    const E = 1 - 0.002516 * T;
    let l = 0, r = 0, b = 0;
    for (const [a, m, mp, f, cl, cr] of LR) {
      const arg = RAD * (a * D + m * M + mp * Mp + f * F), e = Math.abs(m) === 1 ? E : m ? E * E : 1;
      l += cl * e * sin(arg); r += cr * e * cos(arg);
    }
    for (const [a, m, mp, f, cb] of B) { const e = Math.abs(m) === 1 ? E : m ? E * E : 1; b += cb * e * sin(RAD * (a * D + m * M + mp * Mp + f * F)); }
    const lam = RAD * (Lp + l / 1e6), bet = RAD * (b / 1e6), dist = 385000.56 + r / 1000;
    const ra = Math.atan2(sin(lam) * cos(OBL) - Math.tan(bet) * sin(OBL), cos(lam));
    const dec = Math.asin(sin(bet) * cos(OBL) + cos(bet) * sin(OBL) * sin(lam));
    const gmst = RAD * norm(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T);
    return { ra, dec, dist, gmst };
  };
  // height of the moon above the standard rising altitude (0.7275 × parallax − 34′ refraction), in radians
  const above = (date, lat, lng) => {
    const m = moon(date), phi = RAD * lat, H = m.gmst + RAD * lng - m.ra;
    const h = Math.asin(sin(phi) * sin(m.dec) + cos(phi) * cos(m.dec) * cos(H));
    const par = Math.asin(6378.14 / m.dist);
    return h - (0.7275 * par - RAD * 0.5667);
  };
  const times = (start, lat, lng) => {
    const at = hrs => new Date(start.valueOf() + hrs * 36e5);
    let h0 = above(start, lat, lng), rise, set;
    for (let i = 1; i <= 24; i += 2) {
      const h1 = above(at(i), lat, lng), h2 = above(at(i + 1), lat, lng);
      const a = (h0 + h2) / 2 - h1, b = (h2 - h0) / 2, xe = -b / (2 * a), ye = (a * xe + b) * xe + h1, d = b * b - 4 * a * h1;
      let roots = 0, x1, x2;
      if (d >= 0) {
        const dx = Math.sqrt(d) / (Math.abs(a) * 2);
        x1 = xe - dx; x2 = xe + dx;
        if (Math.abs(x1) <= 1) roots++;
        if (Math.abs(x2) <= 1) roots++;
        if (x1 < -1) x1 = x2;
      }
      if (roots === 1) { if (h0 < 0) rise = i + x1; else set = i + x1; }
      else if (roots === 2) { rise = i + (ye < 0 ? x2 : x1); set = i + (ye < 0 ? x1 : x2); }
      if (rise && set) break;
      h0 = h2;
    }
    return { rise: rise ? at(rise) : null, set: set ? at(set) : null };
  };
  // Hilo, Hawaiʻi. Hawaiʻi keeps UTC−10 all year (no daylight saving).
  const HILO = { lat: 19.7297, lng: -155.09 };
  const midnight = ymd => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 10)); };
  const fmt = date => { if (!date) return null; const t = new Date(date.valueOf() - 10 * 36e5); let h = t.getUTCHours(); const m = String(t.getUTCMinutes()).padStart(2, '0'); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${m} ${ap}`; };
  // ---- eclipses seen from Hilo ----
  // The sun, from Meeus ch. 25 (low accuracy, about 0.01°).
  const sun = date => {
    const d = date.valueOf() / DAY - 0.5 + J1970 - J2000, T = d / 36525;
    const L0 = 280.46646 + 36000.76983 * T, M = RAD * (357.52911 + 35999.05029 * T), e = 0.016708634 - 0.000042037 * T;
    const C = (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
    const om = RAD * (125.04 - 1934.136 * T), lam = RAD * (L0 + C - 0.00569 - 0.00478 * sin(om)), eps = OBL + RAD * 0.00256 * cos(om);
    const v = M + RAD * C, R = 1.000001018 * (1 - e * e) / (1 + e * cos(v));
    return { ra: Math.atan2(cos(eps) * sin(lam), cos(lam)), dec: Math.asin(sin(eps) * sin(lam)), R, gmst: RAD * norm(280.46061837 + 360.98564736629 * d) };
  };
  const alt = (ra, dec, gmst, lat, lng) => { const phi = RAD * lat, H = gmst + RAD * lng - ra; return Math.asin(sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(H)); };
  // the moon as seen from a place on the earth's surface (Meeus ch. 40)
  // positions use Terrestrial Time, about 69 s ahead of clock time (ΔT); the earth's turning uses clock time
  const DT = 69e3, tt = date => new Date(date.valueOf() + DT);
  const topoMoon = (date, lat, lng) => {
    const m = { ...moon(tt(date)), gmst: moon(date).gmst }, u = Math.atan(0.99664719 * Math.tan(RAD * lat)), rs = 0.99664719 * sin(u), rc = cos(u);
    const sp = 6378.14 / m.dist, H = m.gmst + RAD * lng - m.ra;
    const da = Math.atan2(-rc * sp * sin(H), cos(m.dec) - rc * sp * cos(H));
    const dec = Math.atan2((sin(m.dec) - rs * sp) * cos(da), cos(m.dec) - rc * sp * cos(H));
    const h = alt(m.ra + da, dec, m.gmst, lat, lng);
    return { ra: m.ra + da, dec, sd: Math.asin(1737.4 / m.dist) * (1 + sin(h) * sp), h };
  };
  const sep = (a, b) => Math.acos(Math.min(1, sin(a.dec) * sin(b.dec) + cos(a.dec) * cos(b.dec) * cos(a.ra - b.ra)));
  // Minute by minute between two times: is the sun partly covered by the moon, with the sun up (solar)?
  // Is the moon above the horizon (lunar)? Gives the first and last such minute, and the deepest cover for a solar eclipse.
  const solar = (t0, t1, lat, lng) => {
    let first = null, last = null, best = 0, bestAt = null;
    for (let t = t0; t <= t1; t += 60000) {
      const d = new Date(t), S = { ...sun(tt(d)), gmst: sun(d).gmst }, sh = alt(S.ra, S.dec, S.gmst, lat, lng);
      if (sh < -RAD * 0.833) continue;
      const M = topoMoon(d, lat, lng), sdS = RAD * 0.26666 / S.R, gap = sdS + M.sd - sep(S, M);
      if (gap > 0) { first = first || d; last = d; const f = Math.min(1, gap / (2 * sdS)); if (f > best) { best = f; bestAt = d; } }
    }
    return { first, last, mag: best, max: bestAt };
  };
  const lunar = (t0, t1, lat, lng) => {
    let first = null, last = null;
    for (let t = t0; t <= t1; t += 60000) { const d = new Date(t); if (above(d, lat, lng) > 0) { first = first || d; last = d; } }
    return { first, last };
  };

  window.Moon = {
    // solar(start, end) / lunar(start, end), Dates → { first, last, … } as seen from Hilo, with times as '5:58 pm'
    eclipse: (kind, t0, t1) => {
      const r = kind === 'solar' ? solar(t0.valueOf(), t1.valueOf(), HILO.lat, HILO.lng) : lunar(t0.valueOf(), t1.valueOf(), HILO.lat, HILO.lng);
      return { seen: !!r.first, from: fmt(r.first), to: fmt(r.last), max: fmt(r.max), mag: r.mag };
    },
    // { rise: '6:12 pm', set: '5:46 am' } for 'YYYY-MM-DD' in Hilo; either can be null, as the moon doesn't rise or set every calendar day
    hilo: ymd => { const r = times(midnight(ymd), HILO.lat, HILO.lng); return { rise: fmt(r.rise), set: fmt(r.set) }; },
  };
})();
