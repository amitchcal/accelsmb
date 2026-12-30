import {chromium,signIn,SITE,S,ROOT,PEOPLE,code} from "./lib.mjs"; import {writeFileSync,mkdirSync,rmSync,existsSync,readFileSync} from "node:fs"; import {execFileSync} from "node:child_process";
export const FAST=!!process.env.FAST, OUT=S+(FAST?"dry/":"take/"); rmSync(OUT,{recursive:true,force:true}); mkdirSync(OUT+"f",{recursive:true});
const D=existsSync(S+"dur.json")?JSON.parse(readFileSync(S+"dur.json","utf8")):{};
export const est=(t)=>D[t]?D[t]+0.55:[...t].length/14.5+0.7;
const b=await chromium.launch({executablePath:"/usr/bin/google-chrome",args:["--force-device-scale-factor=1.5","--lang=en-IN"],env:{...process.env,LANGUAGE:"en_IN",LANG:"en_IN.UTF-8"}});
const overlay=()=>{const add=()=>{if(document.getElementById("__c")||!document.documentElement)return;const c=document.createElement("div");c.id="__c";c.setAttribute("aria-hidden","true");
 Object.assign(c.style,{position:"fixed",left:"0",top:"0",width:"26px",height:"26px",zIndex:"2147483647",pointerEvents:"none",transform:`translate(${sessionStorage.__x??640}px,${sessionStorage.__y??300}px)`});
 c.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.6 1L9 21z" fill="#111" stroke="#fff" stroke-width="1.6"/></svg>';document.documentElement.append(c);};
 const go=()=>{add();new MutationObserver(add).observe(document.documentElement,{childList:true})};document.readyState==="loading"?document.addEventListener("DOMContentLoaded",()=>setTimeout(go,0)):go();
 addEventListener("mousemove",e=>{const c=document.getElementById("__c");sessionStorage.__x=e.clientX;sessionStorage.__y=e.clientY;if(c)c.style.transform=`translate(${e.clientX-4}px,${e.clientY-2}px)`},true);
 window.__ring=(x,y)=>{const r=document.createElement("div");Object.assign(r.style,{position:"fixed",left:x-22+"px",top:y-22+"px",width:"44px",height:"44px",borderRadius:"50%",border:"4px solid #f5a300",background:"rgba(245,163,0,.3)",zIndex:"2147483646",pointerEvents:"none"});document.documentElement.append(r);r.animate([{transform:"scale(.3)",opacity:1},{transform:"scale(1.35)",opacity:0}],{duration:650}).onfinish=()=>r.remove()};
 addEventListener("mousedown",e=>window.__ring(e.clientX,e.clientY),true)};
const pages={}, pos=new Map(); let live=null, n=0; const frames=[];
export const sleep=(ms)=>new Promise(r=>setTimeout(r,FAST?Math.min(ms,120):ms));
export async function open(key,{who,geo}={}){ if(pages[key])return pages[key]; const c=await b.newContext({viewport:{width:1280,height:620},locale:"en-IN",timezoneId:"Asia/Kolkata",...(geo?{geolocation:geo,permissions:["geolocation"]}:{})}); await c.addInitScript(overlay); const p=await c.newPage(); p.on("dialog",d=>d.accept()); if(who)await signIn(p,who); pages[key]=p; p.__cdp=await c.newCDPSession(p);
 p.__cdp.on("Page.screencastFrame",e=>{p.__cdp.send("Page.screencastFrameAck",{sessionId:e.sessionId}).catch(()=>{}); if(live!==p)return; const f=`f/${String(++n).padStart(6,"0")}.jpg`; writeFileSync(OUT+f,Buffer.from(e.data,"base64")); frames.push([f,e.metadata.timestamp]);}); return p;}
export async function show(p){ if(live===p)return; const old=live; live=p; if(FAST)return; if(old)await old.__cdp.send("Page.stopScreencast").catch(()=>{}); await p.bringToFront(); await p.__cdp.send("Page.startScreencast",{format:"jpeg",quality:92,maxWidth:1920,maxHeight:1080}); await sleep(120);}
export async function moveTo(p,x,y){ const [a,c]=pos.get(p)??[640,300], k=FAST?1:Math.max(10,Math.min(26,Math.hypot(x-a,y-c)/24|0)); for(let i=1;i<=k;i++){const t=i/k,e=t<.5?2*t*t:1-(-2*t+2)**2/2; await p.mouse.move(a+(x-a)*e,c+(y-c)*e); if(!FAST)await p.waitForTimeout(16);} pos.set(p,[x,y]);}
export async function look(p,l,block="center"){ l=l.first(); await l.waitFor({timeout:8000}); const box=await l.boundingBox(); if(box&&(box.y<70||box.y+Math.min(box.height,300)>600)){ await l.evaluate((el,block)=>el.scrollIntoView({block,behavior:"smooth"}),block); await p.waitForTimeout(FAST?350:750);} }
export async function point(p,l,block){ await look(p,l,block); const r=await l.first().boundingBox(); await moveTo(p,r.x+Math.min(r.width/2,220),r.y+Math.min(r.height/2,150)); }
export async function click(p,l){ l=l.first(); await l.waitFor({timeout:8000}); await l.evaluate(()=>{}); await point(p,l); await sleep(180); const r=await l.boundingBox(); await moveTo(p,r.x+Math.min(r.width/2,220),r.y+r.height/2); await p.mouse.down(); await sleep(60); await p.mouse.up(); await p.waitForTimeout(FAST?250:450);}
export async function type(p,l,text){ await click(p,l); await l.first().fill(""); if(FAST)await l.first().fill(text); else await l.first().pressSequentially(text,{delay:38}); await sleep(150);}
export async function pick(p,l,opt){ await point(p,l); const [x,y]=pos.get(p); await p.evaluate(([x,y])=>window.__ring?.(x,y),[x,y]); await l.first().selectOption(opt); await sleep(500);}
export async function set(p,l,v){ await point(p,l); const [x,y]=pos.get(p); await p.evaluate(([x,y])=>window.__ring?.(x,y),[x,y]); await l.first().fill(v); await sleep(400);}
export async function scroll(p,dy,ms=1400){ if(FAST){await p.mouse.wheel(0,dy);await p.waitForTimeout(150);return;} const k=ms/30|0; for(let i=0;i<k;i++){await p.mouse.wheel(0,dy/k);await p.waitForTimeout(30);} }
export const event=(...a)=>execFileSync("node",[ROOT+"scripts/event.mjs",...a],{encoding:"utf8"}).trim();
const marks=[]; let bad=0;
/** One beat: what is said, and what is done while it is said. */
export async function beat(id,mod,p,text,fn){ await show(p); const t0=Date.now()/1000; try{await fn?.()}catch(e){bad++;console.log("!!",id,e.message.split("\n").slice(0,4).join(" | "));await p.screenshot({path:OUT+`ERR-${id}.png`}).catch(()=>{});}
 const spent=Date.now()/1000-t0, need=est(text); if(!FAST&&need>spent)await sleep((need-spent)*1000); marks.push({id,mod,text,from:t0,to:Date.now()/1000,acted:spent}); if(FAST)await p.screenshot({path:OUT+id+".png"}); console.log(id,spent.toFixed(1),need.toFixed(1)); }
export async function finish(){ writeFileSync(OUT+"marks.json",JSON.stringify({marks,frames})); await b.close(); console.log("beats",marks.length,"errors",bad,"minutes",((marks.at(-1).to-marks[0].from)/60).toFixed(1),"est",(marks.reduce((a,m)=>a+Math.max(m.acted,est(m.text)),0)/60).toFixed(1)); }
export {PEOPLE,code,SITE};
