import re,sys
sys.stdout.reconfigure(encoding="utf8")
src=open("C:/Amit/Projects/AccelSMB/.data-video/source/show.mjs",encoding="utf8").read()
B={m[1]:(m[2],m[3]) for m in re.finditer(r'await beat\("(\w+)",M,(\w+),"[^"]+",(async\(\)=>\{.*\})\);\n',src)}
head=src[:src.index('await slide("01"')]; tail=src[src.index("async function findReview"):]
out=[head.replace('import {readFileSync} from "node:fs";','import {readFileSync,openSync} from "node:fs"; import {spawn,execFileSync} from "node:child_process"; import {ROOT} from "./lib.mjs";')]
def raw(s): out.append(s+"\n")
def b(id,t,use=None,p=None,act=None):
    assert '"' not in t
    if use: p2,act=B[use]; p=p or p2
    out.append(f'await beat("{id}",M,{p},"{t}",{act});\n')
def slide(id,mod,card,t): out.append(f'await slide("{id}","{mod}",C.{card},"{t}");\n')
raw(r'''
// The practice site is started from here, so that it can be restarted between two scenes.
const NAME=process.env.COPY; let site;
const up=async()=>{const f=openSync(S+"practice.log","a");site=spawn(process.execPath,[ROOT+"scripts/practice.mjs",NAME],{cwd:ROOT,stdio:["ignore",f,f]});for(let i=0;i<90;i++){try{if((await fetch(SITE+"/login")).ok)return;}catch{}await new Promise(r=>setTimeout(r,1000));}throw new Error("site did not start");};
const down=()=>execFileSync("taskkill",["/PID",String(site.pid),"/T","/F"],{stdio:"ignore"});
process.on("exit",()=>{try{down()}catch{}});
await up();
// Done before the video starts: what the agency prepares for the shop.
const a=await open("admin",{who:"admin"}); await a.goto(SITE+"/admin"); let M="",shop="";
await (async()=>{await R(a,"link","Agency",{exact:true}).click();await L(a,"Agency name").fill("AccelSMB");await R(a,"button","Save agency").click();await a.waitForTimeout(800);
 await L(a,"Go to client").selectOption({label:"Demo Biryani House"});await R(a,"heading","Demo Biryani House",{level:1}).waitFor();shop=a.url();await R(a,"link","Offers",{exact:true}).click();await R(a,"button","New campaign").click();await L(a,"Name, for you only").fill("Winter offer");await L(a,"Message",{exact:true}).fill("10% off this week");await L(a,/^Code/).selectOption({index:1});await L(a,"Last day").fill(day(5));await R(a,"button","Save for approval").click();await li(a,"Winter offer").getByText("Waiting for approval").waitFor();})();
''')
slide("01","Welcome","title","Hello, and welcome. In the next few minutes, you will see what your business gets with AccelSMB, from Vividha Enterprise. AccelSMB is only a sample brand name, and it can be changed to the name you prefer.")
slide("02","What you get","gets","This is what you get. Your own website, with online ordering. A page that Google and AI search can read. An assistant that answers customers day and night, on your website and on WhatsApp. Table bookings and party orders. Your own customer list, with offers, points and a club. Ways to bring in new customers, and to bring old ones back. Reports for every outlet. And simple screens for your staff. Our example is a food brand, Demo Biryani House, and everything in it is sample data. Most of it works the same way for other businesses too.")
raw('const v=await open("pub",{geo:{latitude:22.56,longitude:88.36}}); M="1 · Your website"; await v.goto(SITE+"/demo-biryani");')
b("10","This is your own website, with your name, your colours and your menu. The prices, the address, and whether you are open or closed are always up to date. When a price changes, the website changes too.","20")
b("11","Below the menu are answers to common questions, your address and your timings. And from the buttons at the top, a customer can order, book a table, open WhatsApp or get directions, all in one click.","21")
slide("04","2 · Google and AI search","found","How do new people find you? They search on Google, or they ask an AI assistant like ChatGPT or Gemini. So your website is built for both. Your menu and prices are on the page as clear text. Your address, timings and common questions are also marked in the form that Google reads. And it has a plain page for AI assistants.")
raw('M="2 · Google and AI search"; const w=await open("aipage"); await w.goto(SITE+"/demo-biryani/llms.txt");')
b("12","This is that page. It is only text, so an AI assistant can read your menu, prices and timings easily. It updates by itself when your menu changes.",p="w",act='async()=>{await sleep(2500);await scroll(w,400,2500);}')
raw('await a.goto(shop);await R(a,"link","Audit",{exact:true}).click();await a.waitForTimeout(700);await a.evaluate(()=>document.querySelector("#audit").scrollIntoView());')
b("13","Our team also runs a website check for you. It scores three things. Search engines, direct answers, and AI search. These scores show how well your page is built. No one can honestly promise you the first position on Google.",p="a",act='async()=>{await click(a,a.locator("#audit").getByRole("button",{name:/Check (now|again)/}));await a.getByText("Audit finished").waitFor({timeout:20000});await sleep(300);await point(a,a.getByText("Search engines (SEO)"));}')
raw('M="3 · AI assistant and WhatsApp"; const box=v.getByRole("dialog");')
b("20","A customer has a question. What is the price of Mutton Biryani? The assistant answers at once, at any hour, and the price comes from your own menu. It does not guess.","30")
b("21","The customer leaves a name and number, and asks to talk to the manager. The assistant does not argue. It calls your team.","31")
raw('event("say","biryani","9830000001","What is the price of Chicken Biryani?"); event("missed","biryani","9830000002"); event("call","biryani","9830000003","Asked for a table for four on Sunday evening");\nconst o=await open("owner",{who:"owner"}); await o.goto(SITE+"/app");')
b("22","Now your side of it. This is the owner's screen, and it works in any browser, on a computer or a phone. Home shows today's new leads, the open orders, and the chat that is waiting for you.","32")
b("23","In the Inbox, chats from your website and from WhatsApp come in one list. Rina's chat says Needs you, with a short summary of what she wants.","33")
b("24","Click Take over chat, and the assistant goes quiet while your staff reply. When you are done, give it back, and it carries on.","34")
b("25","This chat came on WhatsApp. The same assistant gave the price of Chicken Biryani. Here WhatsApp is played by our test tool. For your shop, we connect your own WhatsApp Business number.",p="o",act='async()=>{await o.evaluate(()=>scrollTo(0,0));await menu(o,"Inbox");await sleep(600);await click(o,o.locator("main a").filter({hasText:/0001/}));await o.waitForURL(/inbox\\/.+/);await sleep(500);await point(o,o.getByText(/Chicken Biryani/).last());}')
raw('M="4 · Online orders"; await v.goto(SITE+"/demo-biryani");')
b("30","Now let us follow one order, from start to finish. The customer clicks Order online, adds two Mutton Biryani and one Firni, and clicks Continue.","40")
b("31","The customer sets the place on the map. The system finds your nearest outlet that delivers there, and works out the delivery fee. Then the address, name and number.","41")
b("32","An offer code can be used here, and the total comes down at once.",p="v",act='async()=>{await type(v,L(v,"Offer code (optional)"),"SAMPLE10");await click(v,R(v,"button","Use code"));await sleep(1200);await point(v,v.getByText("Delivery fee"));}')
b("33","The customer pays by UPI or card. This one is a practice payment, so no money moves. In your shop, the money goes straight to your own Razorpay account. Cash on delivery is possible too.","42")
raw('const num=/Order (\\d+)/.exec(await v.locator("main").innerText().catch(()=>""))?.[1]??"1"; const oc=()=>li(o,`#${num} `);')
b("34","At once, your shop gets a new order alert, and a bell rings until someone accepts it. In Orders, your staff click Accept.","43")
b("35","Then, Start preparing, and Mark as ready. There is only one button at each step, so new staff learn it quickly. Next, Give to a rider.","44")
raw('let link=SITE;')
b("36","Choose your rider, and send a link on WhatsApp. The rider does not need any app or login.","45")
raw('const r=await open("rider",{geo:{latitude:22.557,longitude:88.356}}); await r.goto(link);')
b("37","This is what the rider sees. The address, the map, and a button to call the customer. The rider starts the delivery.","46")
raw('let pin="";')
b("38","And the customer can watch the rider on the map, like on the big delivery apps, but on your own website. There is also a four digit delivery code.","47")
b("39","At the door, the rider enters the customer's code, and clicks Delivered. With a wrong code, the order cannot be closed, so there are fewer disputes.","48")
raw('M="5 · Stock and outlets";')
b("40","Suppose the Firni is finished. Turn this switch off, and your website and the assistant stop offering it. You can do this for each outlet separately.","50")
b("41","See, on the order page, customers can no longer add Firni. So there are no orders that you cannot serve.","51")
raw('const br=await open("branch",{who:"branch"}); await br.goto(SITE+"/app/orders");')
b("42","If you have more than one outlet, each branch sees only its own work. This is the Salt Lake branch manager's screen, with only the Salt Lake outlet. You, as the owner, see every outlet.",p="br",act='async()=>{await point(br,br.getByText("Salt Lake outlet").first());await sleep(1500);await menu(br,"Stock");}')
raw('M="6 · Table bookings"; const bd=[1,2].map(day).find(d=>new Date(d+"T00:00:00Z").getUTCDay()!==1); await v.goto(SITE+"/demo-biryani/book");')
b("50","For dining in, customers can book a table from the website. They choose the day and the number of people, and see only the times that are really free.",p="v",act='async()=>{await set(v,L(v,"Day",{exact:true}),bd);await set(v,L(v,"How many people?"),"4");await click(v,R(v,"group","Free times").locator("label").nth(13));}')
b("51","A name, a number, and the table is booked. The same table cannot be booked twice for the same time.","71")
b("52","The booking is on your screen under Bookings. When the guests come in, your staff click Mark as arrived.",p="o",act='async()=>{await o.evaluate(()=>scrollTo(0,0));await menu(o,"Bookings");await set(o,L(o,"Day",{exact:true}),bd);const row=li(o,"Mita Sample");await point(o,row);await sleep(600);await click(o,row.getByRole("button",{name:"Mark as arrived"}));}')
raw('M="7 · Party orders"; await v.goto(SITE+"/demo-biryani/estimate");')
b("60","Party and catering orders are often your biggest ones. A customer who wants food for forty people chooses the day and the dishes, and asks for an estimate, right on your website.","80")
b("61","The estimate is ready at once. The customer accepts it, and it becomes an invoice.","81")
b("62","It is already in your Bills. When you are paid, click Money received by, and choose UPI. The bill is marked Paid. You can also make a bill yourself, for any customer.","82")
raw('M="8 · New customers"; await v.goto(SITE+"/demo-biryani/go/counterqr");')
b("90","Now, how you get new customers. Someone scans the QR code on your counter, and lands on your website. The system remembers where they came from. They send you a message, and that is a new lead.",p="v",act='async()=>{await sleep(900);const f=v.locator("form").filter({has:v.locator("textarea[name=message]")});await look(v,f);await type(v,f.locator("[name=name]"),"Neha Sample");await type(v,f.locator("[name=phone]"),"9830000089");await type(v,f.locator("[name=message]"),"Do you have a family pack?");await click(v,f.getByRole("button",{name:"Send"}));await v.getByText("Our team will contact you soon").waitFor();}')
b("91","Links and QR counts it for you. One code for the counter, another link for Instagram, and more if you want, for a flyer or a delivery bag. You can see which one really brings people.",p="o",act=B["110"][1])
b("92","And here is the new lead, Neha, in your customer list, with her question. Leads from Facebook and Instagram ads and messages can come into the same list, after your Meta account is connected.",p="o",act='async()=>{await o.evaluate(()=>scrollTo(0,0));await menu(o,"Customers");await sleep(900);await click(o,R(o,"link",/Neha Sample/));await o.waitForURL(/customers\\/.+/);await sleep(500);await point(o,o.getByText(/family pack/).first());}')
b("93","Your Google profile brings people too. Write a post from here, with a link to order online. In this demo it is only a draft. Posting needs your Google Business account, and Google's approval.",p="o",act='async()=>{await o.evaluate(()=>scrollTo(0,0));await menu(o,"Google reviews and posts");await click(o,R(o,"button","Write a post"));await type(o,L(o,"Message"),"Fresh Mutton Biryani today. Order on our website.");await click(o,R(o,"button","Save",{exact:true}));await point(o,o.getByText("Fresh Mutton Biryani today").last());}')
b("94","Your Google reviews come here as well, with low ratings first. Good replies build trust with new customers. Again, this one is saved only as a test.",p="o",act=B["111"][1])
raw('M="9 · Your customers"; event("time",`${day(0)} 23:30`);')
b("70","When you sell on your own website, the customers are yours. Everyone who chats, calls, orders or scans your QR code is saved here, once each. Search by name or number.","60")
b("71","Here is Rina. Her chats, her orders and her points are all on one page. She also has her own link for friends. When a friend joins and orders, she can earn points.","61")
b("72","This customer called, and nobody could pick up. The system saved the number, and prepared a WhatsApp message. Once your WhatsApp account is connected, it goes out right away.","62")
b("73","And this call was answered by the AI voice agent. The summary says the customer wants a table for four on Sunday evening. New enquiries can also get polite follow up messages on days one, three and seven, if they have agreed to it.","63")
raw('M="10 · Offers and club";')
b("80","To bring customers back, our team prepares WhatsApp offers for you. Nothing goes out until you click Approve. And offers go only to customers who have agreed to get them.","101")
b("81","Under Offer codes, you can see how many times each code was used.",p="o",act='async()=>{await o.evaluate(()=>scrollTo(0,0));await menu(o,"Offer codes");await point(o,o.getByText("SAMPLE10"));}')
raw('await v.goto(SITE+"/demo-biryani/club");')
b("82","You also get your own club. Customers scan the QR code on your counter, join in a few seconds, and get a welcome code. After that, they collect points on their orders.","103")
raw('M="11 · Feedback";\nconst rate=await findReview();')
b("100","After an order, the customer gets a rating link. Rina gives two stars, and tells you what went wrong. The Google review link is shown to everyone, because Google asks for that.","120")
b("101","It reaches you as a private complaint. Call the customer, put it right, and click Mark as settled. You can even send an apology code.","121")
raw('''M="12 · Reports";
if(new Date(Date.now()+5.5*3.6e6).getUTCHours()>=21){ // recorded after 9 PM: today's summary was made before today's sample orders, so it is made again
 down(); await new Promise(r=>setTimeout(r,2500)); const {openDb}=await import("file:///"+ROOT+"packages/db/src/index.ts"); const db=await openDb({dir:ROOT+".data-practice-"+NAME}); await db.system(tx=>tx.query("delete from daily_briefs where day = $1",[day(0)])); await db.close(); await up(); }
event("time",`${day(0)} 21:05`); const mon=[1,2,3,4,5,6,7].map(day).find(d=>new Date(d+"T00:00:00Z").getUTCDay()===1); event("time",`${mon} 09:30`);''')
b("110","Every night at nine, you get a summary of the day on your Home screen. New leads, orders, sales and missed calls, at a glance.","130")
b("111","Every Monday there is a weekly report, and there is a monthly one too. See where your customers come from, compare your outlets, and see your direct orders next to the delivery apps, once your billing software is linked. It also shows the commission you saved on direct orders.",p="o",act='async()=>{await o.evaluate(()=>scrollTo(0,0));await menu(o,"Reports");await sleep(500);await point(o,o.getByText("Commission saved"));await sleep(1800);await point(o,o.getByText("Where customers come from"));await sleep(1300);await point(o,o.getByText("Outlets side by side"));await scroll(o,400);}')
raw('M="13 · Staff and cash";')
b("120","For your staff, there is attendance and cash. They click Start my shift when they come in. At night, they enter the cash they counted. If it does not match, you see the difference.","140")
raw('M="14 · Help and language";')
b("130","Need a change? Write it here, or record it in your own voice, and it comes straight to our team.","150")
b("131","And your staff can use these screens in English, Hindi, Bengali or Hinglish. Each person chooses their own. There is also a phone app for Android and iPhone, with the same tools.",p="o",act='async()=>{await o.evaluate(()=>scrollTo(0,0));await menu(o,"Settings");await point(o,L(o,"Language"));}')
slide("05","15 · Other businesses","others","So far we have seen a food brand. If your business is different, you get tools made for it. Appointments for a salon, a queue for a clinic, memberships for a gym, expiry dates for a pharmacy or a grocer, home visits and reports for a lab, and trial classes for coaching. Here are four of them.")
raw('M="15 · Other businesses"; await v.goto(SITE+"/demo-salon/book");')
b("150","A salon. The customer chooses the chair, the day and a free time. It is the same system, in the salon's own colours.",p="v",act='async()=>{await click(v,v.getByText("Chair with Riya"));await set(v,L(v,"Day",{exact:true}),bd);await click(v,R(v,"group","Free times").locator("label").nth(3));}')
raw('await v.goto(SITE+"/demo-clinic/book");')
b("151","A clinic. The patient takes a queue number from home, and checks on the phone whose turn it is now.","73")
raw('const g=await open("gym",{who:"gym"}); await g.goto(SITE+"/app");')
b("152","A gym. You see when each membership ends, and mark who is present.","74")
raw('const ph=await open("pharmacy",{who:"pharmacy"}); await ph.goto(SITE+"/app");')
b("153","A pharmacy, or a grocer. You see which batch will expire soon, and what is running low.","52")
raw('M="16 · Only what you need"; await a.goto(shop);')
b("154","And you do not have to take everything. This is the screen our team uses to set up your business. Website, chatbot, AI voice, customer list, reviews, ordering, offers and payments can each be switched on or off for you. You can start small, and add more later.",p="a",act='async()=>{const m=a.getByText("Modules",{exact:true}).first();await m.evaluate(e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-120));await sleep(500);const box=await m.boundingBox();for(const n of ["Website","AI chatbot","AI voice","Reviews","Ordering","Campaigns","Payments"]){const all=await a.getByText(n,{exact:true}).all();for(const l of all){const b=await l.boundingBox();if(b&&b.y>box.y&&b.y<box.y+140){await moveTo(a,b.x+30,b.y+b.height/2);break;}}await sleep(1100);}}')
slide("160","Benefits","own","So, what does this mean for you as an owner? Direct orders on your own website, with the money in your own account. All your outlets on one screen. A summary every night. Your own customer list. And no offer goes out without your approval.")
slide("161","Benefits","staff","For your staff, there is one clear button at each step. Chats and calls are in one place. The assistant takes the common questions. And they work in the language they know.")
slide("162","Getting started","start","To get started, we need a few things from you. Your menu, prices and photos. Your outlet addresses, timings and delivery area. A WhatsApp number for the business. Your Razorpay, Google Business and Facebook accounts. And the names and numbers of your staff.")
slide("163","Thank you","end","That was a quick look at what your business gets. Everything you saw uses sample data. WhatsApp, AI calls, payments and Google start working for your shop after your own accounts are connected. Thank you for watching.")
raw("await finish(); down();\n")
out.append(tail)
s="".join(out); s=s.replace("Welcome","Welcome"); open("show.mjs","w",encoding="utf8").write(s)
c=open("cards.mjs",encoding="utf8").read(); head=c[:c.index("export const title")]
open("cards.mjs","w",encoding="utf8").write(head+r'''export const title=doc(`<h1>What your business gets</h1><p style="font-size:34px;color:#fff">AccelSMB, from <b class="g">Vividha Enterprise</b></p><p>Your own website, orders, customers and offers, in one place</p><p style="font-size:22px">AccelSMB is a sample brand name. It can be changed to the name you prefer.</p>`);
export const gets=list("What you get",[["Your own website","Built for Google and AI search"],["AI assistant","Website and WhatsApp"],["Online orders","Payment, rider, live map"],["Stock and outlets","Each branch on its own"],["Table bookings","Only the free times"],["Party orders","Estimate and invoice"],["Your customers","Chats, calls and orders together"],["Offers and club","Codes and points"],["New customers","QR codes, links, Google posts"],["Feedback and reviews","Rating link, Google replies"],["Reports","Daily, weekly, monthly"],["Staff and cash","Attendance and day closing"]].map(([a,b])=>`<b>${a}</b>${b}`),"grid");
export const found=list(`How new people <span class="g">find you</span>`,["<b>Google search (SEO):</b> your menu, prices, address and timings, clearly on the page","<b>Direct answers (AEO):</b> common questions, answered on your page","<b>AI search (GEO):</b> a plain page that ChatGPT, Gemini and others can read","<b>Your Google profile:</b> posts and review replies"]);
export const others=list("Tools for other businesses",[["Salon","Appointments, home visits"],["Clinic","Queue numbers, appointments"],["Gym","Memberships, trial classes"],["Pharmacy","Expiry dates, prescriptions"],["Grocery","Photo lists, expiry dates"],["Lab","Home visits, reports"],["Coaching","Trial classes, progress"],["Sweet shop","Advance orders, gifting"],["Restaurant","Tables, party orders"]].map(([a,b])=>`<b>${a}</b>${b}`),"grid");
export const own=list(`For <span class="g">you</span>, the owner`,["Direct orders on your own website, money in your own account","All your outlets on one screen","A summary every night, a full report every week","Your own customer list, with offers and points to bring them back","No offer goes out without your approval"]);
export const staff=list(`For <span class="g">your staff</span>`,["One clear button at each step of an order","Website chats, WhatsApp and calls in one place","The assistant takes the common questions","Screens in English, Hindi, Bengali and Hinglish"]);
export const start=list(`What <span class="g">we need</span> from you`,["Your menu, prices and photos","Outlet addresses, timings and delivery area","A WhatsApp number for the business","Your Razorpay, Google Business and Facebook accounts","Names and mobile numbers of your staff"]);
export const end=doc(`<h1>Thank you</h1><p style="font-size:34px;color:#fff">AccelSMB, by <b class="g">Vividha Enterprise</b></p><p>All shops, people and orders in this video are samples.</p>`);
''')
l=open("lib.mjs",encoding="utf8").read()
if "branch:" not in l: open("lib.mjs","w",encoding="utf8").write(l.replace('PEOPLE={','PEOPLE={branch:"6000000013",'))
