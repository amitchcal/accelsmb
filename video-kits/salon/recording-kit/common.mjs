import {open,beat,click,point,sleep,est,SITE,FAST} from "./rec.mjs";
export const day=(d)=>new Date(Date.now()+5.5*3.6e6+d*8.64e7).toISOString().slice(0,10), W=SITE+"/sample-glow-salon";
export const R=(p,role,name,o={})=>p.getByRole(role,{name,...o}), L=(p,x,o={})=>p.getByLabel(x,o), X=(p,x)=>p.getByText(x,{exact:true}), li=(p,t)=>p.getByRole("listitem").filter({hasText:t});
export const go=async(p,u)=>{await p.goto(u.startsWith("http")?u:SITE+"/app"+u);await p.waitForLoadState("networkidle").catch(()=>{});await p.waitForTimeout(250);};
export const menu=async(p,name)=>{await click(p,R(p,"navigation","Main").getByRole("link",{name,exact:true}));await R(p,"heading",name).first().waitFor({timeout:4000}).catch(()=>{});await p.waitForTimeout(400);await p.evaluate(()=>scrollTo(0,0));};
export const top=async(p,h)=>{await h.first().evaluate(e=>scrollTo({top:e.getBoundingClientRect().top+scrollY-80,behavior:"smooth"}));await p.waitForTimeout(FAST?500:900);};
const card=await open("card"), points=async(html,secs)=>{await card.setContent(html);const n=await card.locator("li").count();for(let i=0;i<n;i++){await sleep(secs/(n+.6)*1000);await card.locator("li").nth(i).evaluate(e=>e.classList.add("on"));}};
export const slide=(id,mod,html,text)=>beat(id,mod,card,text,()=>points(html,est(text)-1));
export const slots=(p)=>p.locator("label:has(input[name=time])");
