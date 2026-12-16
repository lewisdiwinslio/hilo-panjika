import { chromium } from 'playwright';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});const errs=[];
for(const look of ['gallery','sandhya','mount']){
 const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1.5});const p=await c.newPage();p.on('pageerror',e=>errs.push(look+' '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(look+' console '+m.text())});
 await p.clock.setFixedTime(new Date('2026-12-15T19:30:00-10:00'));
 await p.addInitScript(l=>{localStorage.setItem('hvc-look',l)},look);
 await p.goto('http://localhost:8765/');await p.waitForSelector('#days .day');await p.waitForTimeout(700);
 await p.screenshot({path:`/tmp/r2/${look}-a-home.png`,fullPage:true,clip:{x:0,y:0,width:390,height:2300}});
 await p.click('.seg button[data-v=month]');await p.locator('#cal-h').evaluate(e=>e.scrollIntoView());await p.waitForTimeout(300);
 await p.screenshot({path:`/tmp/r2/${look}-b-month.png`});
 await p.click('.seg button[data-v=list]');
 await p.evaluate(()=>{location.hash='day-2026-12-20'});await p.waitForTimeout(500);await p.screenshot({path:`/tmp/r2/${look}-c-ek.png`});
 await p.evaluate(()=>document.getElementById('sheet').scrollTo(0,9999));await p.screenshot({path:`/tmp/r2/${look}-d-ek2.png`});
 await p.evaluate(()=>{history.replaceState(null,'','/');location.hash='day-2026-12-15'});await p.waitForTimeout(500);await p.evaluate(()=>document.getElementById('sheet').scrollTo(0,9999));await p.screenshot({path:`/tmp/r2/${look}-e-today.png`});
 await p.goto('http://localhost:8765/#songs');await p.waitForTimeout(900);await p.screenshot({path:`/tmp/r2/${look}-f-songs.png`,fullPage:true,clip:{x:0,y:0,width:390,height:1600}});
 await p.goto('http://localhost:8765/#song-1');await p.waitForTimeout(800);await p.screenshot({path:`/tmp/r2/${look}-g-song.png`});
 await p.goto('http://localhost:8765/#about-5');await p.waitForTimeout(800);await p.screenshot({path:`/tmp/r2/${look}-h-about.png`});
 await c.close();}
console.log(errs.join('\n')||'no errors');await b.close();
