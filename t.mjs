import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errs=[];
for (const rm of ['no-preference','reduce']) {
const ctx = await b.newContext({ viewport:{width:390,height:800}, isMobile:true, hasTouch:true, reducedMotion: rm });
const p = await ctx.newPage(); p.on('pageerror',e=>errs.push(rm+' '+e.message));
await p.goto('http://localhost:8765/#songs'); await p.waitForSelector('.pt-h');
const top=i=>p.locator('.pt-h').nth(i).evaluate(e=>Math.round(e.getBoundingClientRect().top));
// open part 3, then part 6 (below), header 6 should stay put through the animation
await p.locator('.pt-h').nth(3).tap(); await p.waitForTimeout(500);
await p.locator('.pt-h').nth(6).scrollIntoViewIfNeeded(); await p.evaluate(()=>scrollBy(0,-200));
const t0 = await top(6);
await p.locator('.pt-h').nth(6).tap();
const track=[]; for(let k=0;k<8;k++){ track.push(await top(6)); await p.waitForTimeout(45);} await p.waitForTimeout(300);
console.log(rm,'header 6 before',t0,'during',track.join(','),'after',await top(6),'open',await p.locator('.pt.open').getAttribute('data-part'), 'count', await p.locator('.pt.open').count());
// open part 1 (above) while 6 is open
const t1=await top(1).catch(()=>null);
await p.locator('.pt-h').nth(1).scrollIntoViewIfNeeded(); const b1=await top(1); await p.locator('.pt-h').nth(1).tap(); await p.waitForTimeout(600);
console.log(rm,'open part above: header 1',b1,'->',await top(1),'open',await p.locator('.pt.open').getAttribute('data-part'));
// close by tapping header again
await p.locator('.pt-h').nth(1).tap(); await p.waitForTimeout(500); console.log(rm,'closed count', await p.locator('.pt.open').count(), 'Close btn hidden', await p.locator('#sb-fold').evaluate(e=>e.hidden));
// rapid taps
for (const i of [2,4,2,5,7]) { await p.locator('.pt-h').nth(i).tap(); await p.waitForTimeout(60);} await p.waitForTimeout(700);
console.log(rm,'after rapid taps open', await p.locator('.pt.open').count(), await p.locator('.pt-h[aria-expanded=true]').count());
// pinned close
const o = await p.locator('.pt.open').getAttribute('data-part').catch(()=>null);
if (o!==null){ await p.locator('.pt.open .sb-row').nth(10).scrollIntoViewIfNeeded(); await p.locator('.pt.open .pt-h').tap(); await p.waitForTimeout(500); console.log(rm,'pinned close: open',await p.locator('.pt.open').count(),'header top', await top(+o)); }
// song open + next
await p.goto('http://localhost:8765/#song-10'); await p.waitForSelector('.sg'); await p.click('.sg-nav .nx'); await p.waitForTimeout(400); console.log(rm,'next ->',await p.evaluate(()=>location.hash), 'opacity', await p.locator('.sg').evaluate(e=>getComputedStyle(e).opacity));
await p.click('#sg-save'); await p.waitForTimeout(400);
// sheets
await p.goto('http://localhost:8765/'); await p.waitForSelector('.day'); await p.locator('.day').nth(2).click(); await p.waitForTimeout(400);
console.log(rm,'sheet open', await p.evaluate(()=>document.getElementById('sheet').open)); await p.goBack(); await p.waitForTimeout(400);
console.log(rm,'sheet after back', await p.evaluate(()=>document.getElementById('sheet').open), 'locked', await p.evaluate(()=>document.documentElement.classList.contains('locked')));
await p.locator('.day').nth(3).click(); await p.waitForTimeout(150); await p.click('#sheet-close'); await p.waitForTimeout(100); await p.locator('.day').nth(4).click(); await p.waitForTimeout(400);
console.log(rm,'reopen during close: open', await p.evaluate(()=>document.getElementById('sheet').open), await p.evaluate(()=>document.getElementById('sheet').className));
await p.goBack(); await p.waitForTimeout(400);
await p.click('#view-cal .look-btn'); await p.waitForTimeout(300); await p.click('#look-close'); await p.waitForTimeout(400); console.log(rm,'look dlg', await p.evaluate(()=>document.getElementById('lookdlg').open));
await p.click('.seg [data-v=month]'); await p.click('#m-next'); await p.waitForTimeout(400); await p.click('#m-prev'); await p.waitForTimeout(400); console.log(rm,'month ok', await p.locator('#month h3').innerText());
await ctx.close(); }
await b.close(); console.log('errors',errs);
