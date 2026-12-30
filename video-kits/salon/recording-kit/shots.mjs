import {chromium,signIn,SITE,S} from "./lib.mjs"; import {mkdirSync} from "node:fs"; mkdirSync(S+"look",{recursive:true});
const b=await chromium.launch({executablePath:"/usr/bin/google-chrome"}); const mk=async(who)=>{const c=await b.newContext({viewport:{width:1280,height:620}});const p=await c.newPage();if(who)await signIn(p,who);return p;};
const o=await mk("glow"),v=await mk(); const shot=async(p,u,n)=>{await p.goto(SITE+u);await p.waitForLoadState("networkidle").catch(()=>{});await p.waitForTimeout(400);await p.screenshot({path:S+`look/${n}.png`,fullPage:true});};
const W="/sample-glow-salon";
await Promise.all([(async()=>{for(const [u,n] of [["","home"],["/book","book"],["/estimate","estimate"],["/club","club"],["/articles","articles"],["/llms.txt","llms"]])await shot(v,W+u,"v-"+n);})(),
(async()=>{for(const t of ["","/bookings","/inbox","/customers","/members","/bills","/campaigns","/content","/sequences","/links","/google","/growth","/discovery","/corporate","/reports","/day","/feedback","/features","/team","/support","/settings"])await shot(o,"/app"+t,"o"+(t.replace("/","-")||"-home"));})()]);
const d=await mk("glowdesk");await shot(d,"/app","d-home");await shot(d,"/app/bookings","d-bookings");await b.close();
