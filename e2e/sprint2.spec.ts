import { expect, test, type Page } from "@playwright/test";
import { ADMIN, OWNER, noSidewaysScroll, signIn } from "./helpers";

const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `e2e-shots/${test.info().project.name}-${name}.png`, fullPage });
const phoneNo = () => ({ desktop: "9830000071", android: "9830000072", iphone: "9830000073" })[test.info().project.name]!;

test("a client's website shows prices, hours and contact, and is readable by search engines", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message)); page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
  await page.goto("/demo-biryani");
  await expect(page.getByRole("heading", { level: 1, name: "Demo Biryani House" })).toBeVisible();
  await expect(page.getByText("₹380")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Do you deliver?" })).toBeVisible();
  await noSidewaysScroll(page); await shot(page, "site");
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!) as { "@graph": { "@type": string }[] };
  expect(ld["@graph"].map((x) => x["@type"])).toEqual(["Restaurant", "FAQPage"]);
  for (const [file, text] of [["sitemap.xml", "<loc>http"], ["llms.txt", "Mutton Biryani"]] as const) { const r = await page.request.get(`/demo-biryani/${file}`); expect(r.status()).toBe(200); expect(await r.text()).toContain(text); }
  for (const p of ["privacy", "terms"]) { await page.goto(`/demo-biryani/${p}`); await expect(page.getByRole("heading", { level: 1 })).toBeVisible(); await noSidewaysScroll(page); }
  expect(problems).toEqual([]);
  expect((await page.goto("/no-such-shop"))!.status()).toBe(404); await expect(page.getByText("This page does not exist.")).toBeVisible();
});

test("a visitor chats, the owner takes over, and the visitor reads the reply", async ({ page, browser }) => {
  await page.goto("/demo-biryani");
  await page.getByRole("button", { name: "Chat with us" }).click();
  const box = page.getByRole("dialog");
  await box.getByLabel("Type your message").fill("What is the price of Mutton Biryani?");
  await box.getByRole("button", { name: "Send" }).last().click();
  await expect(box.getByText("₹380")).toBeVisible();
  await box.getByLabel("Your name").fill(`Visitor ${phoneNo()}`); await box.getByLabel("Mobile number").fill(phoneNo());
  await box.getByRole("button", { name: "Send" }).first().click();
  await expect(box.getByText("Thank you. We have your number.")).toBeVisible();
  await shot(page, "chat", false);
  await box.getByLabel("Type your message").fill("I want to talk to the manager"); await box.getByRole("button", { name: "Send" }).click();
  await expect(box.getByText("I have asked our team to reply")).toBeVisible();

  const context = await browser.newContext({ ...test.info().project.use, baseURL: test.info().project.use.baseURL }), owner = await context.newPage();
  await signIn(owner, OWNER);
  await expect(owner.getByText("Chats waiting for you")).toBeVisible(); await shot(owner, "home-waiting");
  await owner.getByRole("link", { name: "Inbox", exact: true }).click();
  await owner.getByRole("link", { name: new RegExp(`Visitor ${phoneNo()}`) }).click();
  await owner.getByRole("button", { name: "Take over chat" }).click();
  await expect(owner.getByText("Your team is replying")).toBeVisible();
  await owner.getByLabel("Write a reply").fill("This is the manager. How can I help?"); await owner.getByRole("button", { name: "Send" }).click();
  await expect(owner.locator("li", { hasText: "This is the manager" })).toBeVisible();
  await noSidewaysScroll(owner); await shot(owner, "inbox-chat");
  await expect(box.getByText("This is the manager. How can I help?")).toBeVisible({ timeout: 15_000 });

  await owner.getByRole("link", { name: `Visitor ${phoneNo()}` }).click();
  await owner.getByLabel("Stage").selectOption("won"); await owner.getByRole("button", { name: "Save" }).first().click();
  await owner.getByRole("button", { name: "Ask for a review" }).click();
  await expect(owner.getByText("This customer has not agreed to WhatsApp messages")).toBeVisible(); // the box was not ticked
  await noSidewaysScroll(owner); await shot(owner, "customer");
  await context.close();
});

test("a missed call appears with the customer, and gets a WhatsApp message prepared", async ({ page }) => {
  const from = `+91${phoneNo().replace("98300000", "98311111")}`;
  await signIn(page, ADMIN);
  const id = await page.getByLabel("Go to client").locator("option", { hasText: "Demo Biryani House" }).getAttribute("value");
  await page.goto(`/admin/tenants/${id}`);
  await page.getByLabel("Number customers call").fill("+918000000001"); await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const r = await page.request.post("/api/v1/webhooks/voice/missed", { headers: { "x-accelsmb-secret": "e2e-only" }, data: { callId: from, from, to: "+918000000001" } });
  expect(r.status()).toBe(200);
  await page.context().clearCookies(); await signIn(page, OWNER); await page.goto("/app/customers");
  await page.getByRole("link", { name: new RegExp(from.replace("+", "\\+")) }).click();
  await expect(page.getByText("Missed call")).toBeVisible(); await expect(page.getByText("WhatsApp message prepared")).toBeVisible();
});

test("agency changes the look, adds a photo and a question, and runs the audit", async ({ page }) => {
  await signIn(page, ADMIN);
  const id = await page.getByLabel("Go to client").locator("option", { hasText: "Demo Glow Salon" }).getAttribute("value");
  await page.goto(`/admin/tenants/${id}`);
  const question = `Do you take cards? ${test.info().project.name}`;
  await page.getByRole("button", { name: "Add a question" }).click();
  await page.getByLabel(/^Question \d+$/).last().fill(question); await page.locator("#questions").getByLabel("Answer").last().fill("Yes, cards and UPI.");
  await page.getByRole("button", { name: "Save questions" }).click();
  await expect(page.locator("#questions").getByText("Saved")).toBeVisible();
  await page.getByLabel("Add a photo").setInputFiles("apps/web/public/icon-512.png"); await page.getByLabel("What it shows").fill("The shop sign"); await page.getByLabel("Where").selectOption("hero");
  await page.getByRole("button", { name: "Add photo" }).click(); await expect(page.getByText("Photo added")).toBeVisible();
  await page.getByRole("button", { name: /Check (now|again)/ }).click();
  await expect(page.getByText("Audit finished")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Search engines (SEO)")).toBeVisible();
  await noSidewaysScroll(page); await page.locator("#audit").screenshot({ path: `e2e-shots/${test.info().project.name}-audit.png` });
  await page.goto("/demo-salon");
  await expect(page.getByRole("heading", { name: question })).toBeVisible(); await expect(page.getByRole("img", { name: "The shop sign" })).toBeVisible();
  await noSidewaysScroll(page); await shot(page, "site-photo");
});
