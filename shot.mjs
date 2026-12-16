import { chromium } from 'playwright';
const out=process.argv[2];
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
for(const look of ['gallery','sandhya','mount']){
 const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1.5});const p=await c.newPage();
 await p.clock.setFixedTime(new Date('2027-03-16T08:00:00-10:00'));
 await p.addInitScript(l=>{localStorage.setItem('hvc-look',l);localStorage.setItem('hvc-view','list')},look);
 await p.goto('http://localhost:8765/');await p.waitForSelector('#days .day');await p.waitForTimeout(600);
 await p.screenshot({path:`${out}/${look}-home.png`,fullPage:true,clip:{x:0,y:0,width:390,height:2600}});
 await p.evaluate(()=>{location.hash='day-2027-03-21'});await p.waitForTimeout(500);await p.screenshot({path:`${out}/${look}-sheet.png`});
 await p.evaluate(()=>history.back());await p.waitForTimeout(300);
 await p.goto('http://localhost:8765/#songs');await p.waitForTimeout(800);await p.screenshot({path:`${out}/${look}-songs.png`,fullPage:true,clip:{x:0,y:0,width:390,height:1800}});
 await p.goto('http://localhost:8765/#song-73');await p.waitForTimeout(800);await p.screenshot({path:`${out}/${look}-song.png`,fullPage:true,clip:{x:0,y:0,width:390,height:1500}});
 await c.close();
}
await b.close();
