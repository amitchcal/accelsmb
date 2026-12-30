import {chromium,SITE,S,sharp} from "./lib.mjs"; import {readFileSync} from "node:fs";
const b=await chromium.launch({executablePath:"/usr/bin/google-chrome"}); const c=await b.newContext({viewport:{width:390,height:780},deviceScaleFactor:2,isMobile:true,hasTouch:true}); const p=await c.newPage();
const snap=async(n)=>{await p.waitForTimeout(900);await p.screenshot({path:S+`ph-${n}.png`});};
await p.goto(SITE+"/sample-glow-salon");await snap("site");
const A="http://localhost:3570"; await p.goto(A+"/");await p.getByLabel("Mobile number").fill("6000000231");await p.getByRole("button",{name:"Send code"}).click();await p.getByLabel("6-digit code").waitFor();await p.waitForTimeout(700);
await p.getByLabel("6-digit code").fill([...readFileSync(S+"practice.log","utf8").matchAll(/code for \+916000000231: (\d{6})/g)].at(-1)[1]);await p.getByRole("button",{name:"Verify and continue"}).click();await p.waitForTimeout(2500);await snap("home");
for(const [t,n] of [["bookings","bookings"],["members","members"],["bills","bills"]]){await p.goto(A+"/tool/"+t);await p.waitForTimeout(1300);await snap(n);}await b.close();