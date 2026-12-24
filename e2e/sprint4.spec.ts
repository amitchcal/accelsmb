import sharp from "sharp";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { ADMIN, OWNER, noSidewaysScroll, signIn } from "./helpers";
// Whole jobs, from the customer's page to the owner's screen and back (ACQ, BOT-04, PAY-01, CRM-04, DFY, FC-08 to FC-11).
const SALON = "+916000000021", GROCER = "+916000000051", PHARMACY = "+916000000061", CLINIC = "+916000000071", GYM = "+916000000081", COACHING = "+916000000091", LAB = "+916000000101";
const n = () => `9${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;
const later = (d: number) => new Date(Date.now() + 5.5 * 3.6e6 + d * 8.64e7).toISOString().slice(0, 10);
const site = `http://localhost:${3100 + Number(process.env.E2E_SLOT || 0)}`;
async function staff(browser: Browser, phone: string, path: string): Promise<Page> { const p = await (await browser.newContext({ baseURL: site, viewport: test.info().project.use.viewport })).newPage(); await signIn(p, phone); await p.goto(path); return p; }
const person = async (page: Page, name: string, phone: string) => { await page.getByLabel("Your name").fill(name); await page.getByLabel("Mobile number").fill(phone); };
const picture = () => sharp({ create: { width: 900, height: 600, channels: 3, background: "#eee" } }).jpeg().toBuffer();
test.describe.configure({ timeout: 90_000 });
/** A day in the next week when the salon is open (it shuts on Mondays). */
const openDay = () => [1, 2].map(later).find((d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 1)!;

test("a booking with an advance is paid and handled by the salon", async ({ page, browser }) => {
  const name = `Sample Bride ${n().slice(-4)}`, day = openDay();
  await page.goto("/demo-salon/book"); await page.getByText("Bridal trial").click(); await page.getByLabel("Day", { exact: true }).fill(day);
  await page.getByRole("group", { name: "Free times" }).locator("label").last().click();
  await person(page, name, n()); await page.getByRole("button", { name: /^Book/ }).click();
  await expect(page.getByRole("heading", { name: "Pay the advance to keep your booking" })).toBeVisible();
  await page.getByRole("link", { name: "Pay now" }).click(); await page.getByRole("button", { name: /Pay now/ }).click(); await page.getByRole("button", { name: /Pay now/ }).last().click();
  await expect(page.getByRole("status")).toHaveText("Paid. Thank you.");
  const o = await staff(browser, SALON, "/app/bookings"); await o.getByLabel("Day", { exact: true }).fill(day);
  const row = o.getByRole("listitem").filter({ hasText: name }); await expect(row.getByText("Booked", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Mark as arrived" }).click(); await row.getByRole("button", { name: "Call in" }).click(); await row.getByRole("button", { name: "Finish" }).click();
  await expect(row.getByText("Finished")).toBeVisible();
});
test("a clinic queue gives a number and shows who is being seen", async ({ page, browser }) => {
  const name = `Sample Patient ${n().slice(-4)}`;
  await page.goto("/demo-clinic/book"); await page.getByText("Dr Sample Sen").click();
  await person(page, name, n()); await page.getByRole("button", { name: /^Book/ }).click();
  await expect(page.getByText("Your number")).toBeVisible();
  const o = await staff(browser, CLINIC, "/app/bookings"), row = o.getByRole("listitem").filter({ hasText: name });
  await row.getByRole("button", { name: "Mark as arrived" }).click(); await row.getByRole("button", { name: "Call in" }).click(); await expect(row.getByText("Being served")).toBeVisible();
  await page.reload(); await expect(page.getByRole("heading", { name: "It is your turn" })).toBeVisible();
});
test("an estimate is accepted, turned into an invoice and paid", async ({ page, browser }) => {
  const name = `Sample Host ${n().slice(-4)}`;
  await page.goto("/demo-biryani/estimate"); await page.getByLabel("How many people?").fill("40"); await page.getByLabel(/Firni/).check(); await page.getByLabel("Day of the event").fill(later(9)); await person(page, name, n());
  await page.getByRole("button", { name: "Ask for an estimate" }).click(); await expect(page.getByText("₹3,600").first()).toBeVisible();
  await page.getByRole("button", { name: "Accept this estimate" }).click(); await page.getByRole("link", { name: "Open the invoice" }).click();
  await expect(page.getByRole("heading", { name: /^Invoice/ })).toBeVisible();
  const o = await staff(browser, OWNER, "/app/bills"), bill = o.getByRole("listitem").filter({ hasText: name }).filter({ hasText: "Invoice" });
  await bill.getByRole("button", { name: "Money received by" }).click(); await bill.getByRole("button", { name: "UPI" }).click(); await expect(bill.getByText("Paid", { exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByRole("status")).toHaveText("Paid. Thank you.");
});
test("an owner makes an estimate for a known customer", async ({ page }) => {
  await signIn(page, SALON); await page.goto("/app/bills"); await page.getByRole("button", { name: "New estimate or invoice" }).click();
  await page.getByLabel("Customer", { exact: true }).selectOption({ label: "Sample Asha, +917000000001" }); const title = `Party make-up ${n()}`;
  await page.getByLabel("What is it for?").fill(title); await page.getByLabel("Item or service").fill("Make-up"); await page.getByLabel("Price (₹)", { exact: true }).fill("1500"); await page.getByRole("button", { name: "Create and send" }).click();
  const row = page.getByRole("listitem").filter({ hasText: title }); await expect(row.getByText("Waiting for the customer")).toBeVisible(); await row.getByRole("button", { name: "Cancel this bill" }).click(); await expect(row.getByText("Cancelled")).toBeVisible();
});
test("sizes, an offer code and a later time on one order", async ({ page, browser }) => {
  const a = await staff(browser, ADMIN, "/admin"); await a.getByRole("link", { name: /Sweets|Mishti/ }).first().click();
  await a.waitForURL(/tenants\/[0-9a-f-]{36}/);
  const id = /tenants\/([0-9a-f-]{36})/.exec(a.url())![1]!, item = `Sample Box ${n()}`;
  const r = await a.request.post(`/api/v1/tenants/${id}/catalog`, { headers: { origin: site }, data: { name: item, category: "Boxes", pricePaise: 20000, attributes: { options: [{ label: "250 g", pricePaise: 20000 }, { label: "500 g", pricePaise: 38000 }] } } });
  expect(r.status(), await r.text()).toBeLessThan(300);
  await page.goto("/demo-sweets/order"); await page.getByRole("button", { name: `Add: ${item}, 500 g` }).click(); await page.getByRole("button", { name: /Continue|Check|checkout/i }).last().click();
  await page.getByText(/Pick ?up|Collect/i).first().click(); await page.getByText("On another day or time").click(); await page.getByLabel("Wanted for").fill(`${later(2)}T12:00`);
  await page.getByLabel(/Offer code/).fill("WRONG99"); await page.getByRole("button", { name: "Use code" }).click(); await expect(page.getByText("This code does not work for this order.")).toBeVisible();
  await page.getByLabel(/Offer code/).fill("SAMPLE10"); await page.getByRole("button", { name: "Use code" }).click(); await expect(page.getByText("₹342").first()).toBeVisible();
  await person(page, "Sample Sweet Buyer", n()); await page.getByText("UPI or card, now").click(); await page.getByRole("button", { name: /Place order/ }).click();
  await page.waitForURL(/order\/[\w-]{24}/); await expect(page.getByText("Discount")).toBeVisible(); await expect(page.getByText("Wanted for")).toBeVisible();
});
test("a prescription is checked before the chemist packs", async ({ page, browser }) => {
  const a = await staff(browser, ADMIN, "/admin"); await a.getByRole("link", { name: /Chemist/ }).first().click(); await a.waitForURL(/tenants\/[0-9a-f-]{36}/);
  const id = /tenants\/([0-9a-f-]{36})/.exec(a.url())![1]!, t = (await (await a.request.get(`/api/v1/tenants/${id}`)).json()) as { profile: object }, d = { open: "00:00", close: "00:00" };
  await a.request.put(`/api/v1/tenants/${id}/profile`, { headers: { origin: site }, data: { ...t.profile, hours: { mon: d, tue: d, wed: d, thu: d, fri: d, sat: d, sun: d } } });
  const name = `Sample Rx ${n().slice(-4)}`;
  await page.goto("/demo-pharmacy/order"); await page.getByRole("button", { name: /Add: Sample BP Tablet/ }).click(); await page.getByRole("button", { name: /Continue|Check|checkout/i }).last().click(); await page.getByText(/Pick ?up|Collect/i).first().click();
  await page.getByLabel(/doctor's prescription/).setInputFiles({ name: "rx.jpg", mimeType: "image/jpeg", buffer: await picture() }); await person(page, name, n());
  await page.getByText("UPI or card, now").click(); await page.getByRole("button", { name: /Place order/ }).click(); await page.waitForURL(/order\/[\w-]{24}/); await page.getByRole("button", { name: /Pay now/ }).last().click();
  await expect(page.getByRole("button", { name: /Pay now/ })).toHaveCount(0);
  const o = await staff(browser, PHARMACY, "/app/files"), card = o.getByTestId("file-prescription").filter({ hasText: name });
  await card.getByLabel("What the picture says").fill("BP tablet, one a day"); await card.getByRole("button", { name: "Approve" }).click(); await expect(card.getByText("Approved")).toBeVisible();
});
test("a shopping list photo reaches the grocer", async ({ page, browser }) => {
  const name = `Sample List ${n().slice(-4)}`;
  await page.goto("/demo-grocer/send"); await page.getByLabel("Take or choose a picture").setInputFiles({ name: "list.jpg", mimeType: "image/jpeg", buffer: await picture() }); await person(page, name, n()); await page.getByLabel(/You may keep this picture/).check(); await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/Our team will look at your picture/)).toBeVisible();
  const o = await staff(browser, GROCER, "/app/files"); await expect(o.getByTestId("file-list").filter({ hasText: name })).toBeVisible();
  await o.goto("/app/batches"); await o.getByRole("button", { name: "Add stock" }).click(); const batch = `T${n()}`; await o.getByLabel("Quantity").fill("25"); await o.getByLabel(/Batch number/).fill(batch); await o.getByRole("button", { name: "Add stock" }).last().click();
  const row = o.getByRole("listitem").filter({ hasText: batch }); await expect(row.getByText("25", { exact: true })).toBeVisible(); await row.getByRole("button", { name: /Correct the count/ }).click(); await row.getByLabel("Quantity").fill("24"); await row.getByRole("button", { name: "Save" }).click(); await expect(row.getByText("24", { exact: true })).toBeVisible();
});
test("a lab report opens only with the last four digits", async ({ page, browser }) => {
  const o = await staff(browser, LAB, "/app/customers"); await o.getByRole("link", { name: /Sample Asha/ }).first().click(); await o.waitForURL(/customers\/.+/); await expect(o.getByLabel("Send a report as PDF")).toBeVisible(); await noSidewaysScroll(o);
  await o.getByLabel("Send a report as PDF").setInputFiles({ name: "r.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") }); await o.getByRole("button", { name: "Send", exact: true }).last().click(); await expect(o.getByText("The report is on its way.")).toBeVisible();
  await o.goto("/app/inbox"); await o.getByRole("link", { name: /Sample Asha/ }).first().click(); await o.waitForURL(/inbox\/.+/); const sent = o.locator("main").getByText(/report\/[\w-]{24}/).last(); await expect(sent).toBeVisible();
  const token = [...(await sent.innerText()).matchAll(/report\/([\w-]{24})/g)].at(-1)![1]!;
  await page.goto(`/demo-lab/report/${token}`); await page.getByLabel("Last four digits").fill("9999"); await page.getByRole("button", { name: "Open my report" }).click(); await expect(page.getByText(/Those digits do not match/)).toBeVisible();
  await page.getByLabel("Last four digits").fill("0001"); await page.getByRole("button", { name: "Open my report" }).click(); await expect(page.getByRole("link", { name: "Open my report" })).toBeVisible();
});
test("the agency prepares an offer and only the owner can send it", async ({ page, browser }) => {
  await signIn(page, ADMIN); await page.goto("/admin"); await page.getByRole("link", { name: /Demo Biryani House/ }).first().click(); await page.getByRole("link", { name: "Offers", exact: true }).click();
  const name = `Winter offer ${n()}`; await page.getByRole("button", { name: "New campaign" }).click(); await page.getByLabel("Name, for you only").fill(name); await page.getByLabel("Message", { exact: true }).fill("10% off this week"); await page.getByLabel(/^Code/).selectOption({ index: 1 }); await page.getByLabel("Last day").fill(later(5)); await page.getByRole("button", { name: "Save for approval" }).click();
  const mine = page.getByRole("listitem").filter({ hasText: name }); await expect(mine.getByText("Waiting for approval")).toBeVisible(); await expect(mine.getByRole("button", { name: "Approve" })).toHaveCount(0);
  const o = await staff(browser, OWNER, "/app/campaigns"), theirs = o.getByRole("listitem").filter({ hasText: name }); await theirs.getByRole("button", { name: "Approve" }).click(); await expect(theirs.getByText(/Approved, will be sent|Sending|Sent/).first()).toBeVisible();
});
test("a client asks for a change and the agency answers", async ({ page, browser }) => {
  const body = `Please change the price ${n()}`; await signIn(page, OWNER); await page.goto("/app/support"); await page.getByLabel("Message").fill(body); await page.getByRole("button", { name: "Send to our team" }).click(); await expect(page.getByRole("listitem").filter({ hasText: body }).getByText("Received")).toBeVisible();
  const a = await staff(browser, ADMIN, "/admin/requests"), row = a.getByRole("listitem").filter({ hasText: body }); await row.getByLabel("Your answer").fill("Done, please check"); await row.getByRole("button", { name: "Finish" }).click(); await expect(row).toHaveCount(0);
  await page.reload(); await expect(page.getByRole("listitem").filter({ hasText: body }).getByText("Done, please check")).toBeVisible();
});
test("a printed code is counted and remembered", async ({ page, browser }) => {
  const name = `Sample Scan ${n().slice(-4)}`; await page.goto("/demo-salon/go/counterqr"); await expect(page).toHaveURL(/demo-salon/);
  await page.goto("/demo-salon#message"); await person(page, name, n()); await page.getByLabel("What do you need?").fill("Hair colour price"); await page.getByRole("button", { name: "Send", exact: true }).click(); await expect(page.getByText("Our team will contact you soon.")).toBeVisible();
  const o = await staff(browser, SALON, "/app/customers"); await o.getByRole("link", { name: new RegExp(name) }).first().click(); await expect(o.getByText(/Printed QR code/)).toBeVisible();
});
test("joining the club", async ({ page }) => { await page.goto("/demo-biryani/club"); await person(page, "Sample Club", n()); await page.getByRole("button", { name: "Join", exact: true }).click(); await expect(page.getByText("We have sent you a message")).toHaveCount(0); await page.getByLabel(/Send me offers/).check(); await page.getByRole("button", { name: "Join", exact: true }).click(); await expect(page.getByText(/Welcome! We have sent/)).toBeVisible(); });
test("gym attendance, coaching marks, shifts and cash", async ({ browser }) => {
  const g = await staff(browser, GYM, "/app/members"), m = g.getByRole("listitem").filter({ hasText: "Sample Asha" }); await m.waitFor(); if (await m.getByRole("button", { name: "Mark present" }).isVisible()) await m.getByRole("button", { name: "Mark present" }).click(); await expect(m.getByText("Here today")).toBeVisible();
  const c = await staff(browser, COACHING, "/app/customers"); await c.getByRole("link", { name: /Sample Asha/ }).first().click(); const test1 = `Algebra ${n()}`; await c.getByLabel("Test or topic").fill(test1); await c.getByLabel("Marks").fill("42"); await c.getByLabel("Out of").fill("50"); await c.getByRole("button", { name: "Add a result" }).click(); await expect(c.getByText(test1)).toBeVisible(); await expect(c.getByText("42 / 50").first()).toBeVisible();
  const d = await staff(browser, GROCER, "/app/day"); await d.getByRole("button", { name: /Start my shift|End my shift/ }).waitFor(); if (await d.getByRole("button", { name: "Start my shift" }).isVisible()) await d.getByRole("button", { name: "Start my shift" }).click(); await expect(d.getByText("On duty").first()).toBeVisible();
  if (await d.getByLabel("Cash you counted (₹)").isVisible()) { await d.getByLabel("Cash you counted (₹)").fill("100"); await d.getByRole("button", { name: "Close the day" }).click(); } await expect(d.getByText("Days already closed")).toBeVisible();
});
test("Google answers are honest about being tests", async ({ page }) => { await signIn(page, OWNER); await page.goto("/app/google"); const r = page.getByRole("listitem").filter({ hasText: "Sample Visitor Two" }); await r.getByLabel("Your answer").fill("We are sorry for the wait."); await r.getByRole("button", { name: "Post this answer" }).click(); await expect(r.getByText("Test only, not on Google")).toBeVisible(); });
test("agency prospects, rewards and name", async ({ page }) => {
  await signIn(page, ADMIN); await page.goto("/admin/prospects"); const name = `Sample Prospect ${n()}`; await page.getByRole("button", { name: "Add one" }).click(); await page.getByLabel("Business name").fill(name); await page.getByRole("button", { name: "Add prospect" }).click();
  const row = page.getByRole("listitem").filter({ hasText: name }); await row.getByLabel("Stage").selectOption("interested"); await expect(row.getByLabel("Stage")).toHaveValue("interested");
  await page.getByRole("button", { name: "Bring in a spreadsheet" }).click(); await page.getByLabel("CSV file").setInputFiles({ name: "p.csv", mimeType: "text/csv", buffer: Buffer.from(`name,phone,email,city,category\nSample CSV ${n()},,,Kolkata,Cafe\n,,,,\n`) }); await page.getByRole("button", { name: "Bring in", exact: true }).click(); await expect(page.getByText(/1 added/)).toBeVisible();
  await page.goto("/admin/agency"); await page.getByLabel("Agency name").fill("Sample Agency"); await page.getByRole("button", { name: "Save agency" }).click(); await expect(page.getByRole("link", { name: "Sample Agency" })).toBeVisible(); await page.goto("/demo-salon"); await expect(page.getByText("Website by Sample Agency")).toBeVisible();
  await page.goto("/admin/agency"); await page.getByLabel("Agency name").fill("AccelSMB"); await page.getByRole("button", { name: "Save agency" }).click(); await expect(page.getByRole("link", { name: "AccelSMB" })).toBeVisible();
});
