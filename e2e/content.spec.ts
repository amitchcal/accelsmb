import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ADMIN, OWNER, noSidewaysScroll, signIn } from "./helpers";
// A post from plan to posted: the agency prepares it, the owner opens and approves it, the agency posts it by hand (ORG-03 to ORG-06).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==", "base64");
const shot = async (page: import("@playwright/test").Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true }); };

test("a post goes from plan to posted", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const title = `Test post ${String(Date.now()).slice(-6)}`, site = test.info().project.use.baseURL!;
  await signIn(page, ADMIN); await page.getByRole("link", { name: /Demo Biryani House/ }).first().click(); await page.waitForURL(/tenants\/[0-9a-f-]{36}/);
  await page.goto(`${page.url().split("#")[0]}/content`); await expect(page.getByRole("heading", { name: "Content calendar" })).toBeVisible();
  await page.getByRole("button", { name: "Plan a post" }).click(); await page.getByLabel("What it is about").fill(title); await page.getByLabel("Where it goes").selectOption("instagram"); await page.getByRole("button", { name: "Save", exact: true }).click();
  const card = page.getByTestId("content-piece").filter({ hasText: title }); await expect(card.getByText("Idea", { exact: true })).toBeVisible();

  await card.getByRole("button", { name: "Edit" }).click(); await expect(card.getByText("AI writing is not set up. Write the words yourself.")).toBeVisible();
  // Once the title is in a box, the card is found by that box.
  const editing = page.getByTestId("content-piece").filter({ has: page.getByLabel("Words of the post") });
  await editing.getByLabel("Words of the post").fill("Chicken Biryani, ₹199 today."); await editing.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card.getByText("This price is not a saved price")).toBeVisible(); await expect(card.getByRole("button", { name: "Send to the owner for approval" })).toHaveCount(0); await shot(page, "blocked");
  await card.getByRole("button", { name: "Edit" }).click(); await editing.getByLabel("Photo", { exact: true }).setInputFiles({ name: "pot.png", mimeType: "image/png", buffer: PNG }); await editing.getByLabel("What the photo shows").fill("A pot of biryani"); await editing.getByRole("button", { name: "Add this photo" }).click(); await expect(editing.getByAltText("A pot of biryani")).toBeVisible();
  await editing.getByLabel("Words of the post").fill("Chicken Biryani, ₹280 today."); await editing.getByRole("button", { name: "Save", exact: true }).click(); await expect(card.getByText("This price is not a saved price")).toHaveCount(0);
  await card.getByRole("button", { name: "Edit" }).click(); await expect(editing.getByText("Chicken Biryani: ₹280").first()).toBeVisible(); await noSidewaysScroll(page); await shot(page, "editor"); await editing.getByRole("button", { name: "Cancel", exact: true }).click();
  await card.getByRole("button", { name: "Send to the owner for approval" }).click(); await expect(card.getByText("Waiting for approval")).toBeVisible(); await expect(card.getByRole("button", { name: "Approve" })).toHaveCount(0);

  const c = await browser.newContext({ ...test.info().project.use, baseURL: site }), owner = await c.newPage();
  await signIn(owner, OWNER); await owner.goto("/app/content");
  const theirs = owner.getByTestId("content-piece").filter({ hasText: title }); await expect(theirs.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await theirs.getByRole("button", { name: "Open and read" }).click(); await expect(theirs.getByText("Chicken Biryani, ₹280 today.")).toBeVisible(); await expect(theirs.getByAltText("A pot of biryani")).toBeVisible(); await expect(theirs.getByRole("button", { name: "Approve" })).toBeEnabled();
  await noSidewaysScroll(owner); await shot(owner, "owner"); await theirs.getByRole("button", { name: "Approve" }).click(); await expect(theirs.getByText("Approved, ready to post")).toBeVisible();

  await page.goto("/admin/content"); await page.getByRole("button", { name: /^Ready to post/ }).click(); await expect(page.getByRole("link", { name: title })).toBeVisible(); await noSidewaysScroll(page); await shot(page, "all-clients");
  await page.getByRole("link", { name: title }).click(); await card.getByRole("button", { name: "Open and read" }).click(); await expect(card.getByText(/^Approved by/)).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), card.getByRole("link", { name: "Download the photo" }).click()]); expect(file.suggestedFilename()).toMatch(/^test-post-\d+\.jpg$/); expect(readFileSync(await file.path()).subarray(0, 2).toString("hex")).toBe("ffd8");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]); await card.getByRole("button", { name: "Copy the words" }).click(); await expect(card.getByRole("button", { name: "Copied" })).toBeVisible(); expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Chicken Biryani, ₹280 today.");
  await noSidewaysScroll(page); await shot(page, "pack"); await card.getByLabel(/^Link to the post/).fill("https://www.instagram.com/p/sample"); await card.getByRole("button", { name: "I have posted it" }).click();
  await page.getByText(/^Earlier/).click(); await expect(card.getByText("Posted", { exact: true })).toBeVisible(); await c.close();
});

test("an article goes on the client's website and comes off again", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const title = `Party guide ${String(Date.now()).slice(-6)}`, slug = title.toLowerCase().replace(/ /g, "-"), site = test.info().project.use.baseURL!;
  await signIn(page, ADMIN); await page.getByRole("link", { name: /Demo Biryani House/ }).first().click(); await page.waitForURL(/tenants\/[0-9a-f-]{36}/);
  await page.goto(`${page.url().split("#")[0]}/content`); await page.getByRole("button", { name: "Plan a post" }).click(); await page.getByLabel("What it is about").fill(title); await page.getByLabel("Where it goes").selectOption("website"); await page.getByLabel("Type", { exact: true }).selectOption("article"); await page.getByRole("button", { name: "Save", exact: true }).click();
  const card = page.getByTestId("content-piece").filter({ hasText: title }), editing = page.getByTestId("content-piece").filter({ has: page.getByLabel("Words of the post") });
  await card.getByRole("button", { name: "Edit" }).click(); await editing.getByLabel("Photo", { exact: true }).setInputFiles({ name: "pot.png", mimeType: "image/png", buffer: PNG }); await editing.getByLabel("What the photo shows").fill("A pot of biryani"); await editing.getByRole("button", { name: "Add this photo" }).click(); await expect(editing.getByAltText("A pot of biryani")).toBeVisible();
  await editing.getByLabel("Short description for Google").fill("How to order biryani for your guests."); await editing.getByLabel("Words of the post").fill("Count the guests first.\n\n## What it costs\n\nChicken Biryani is ₹280.\n\n- Raita\n- Salad"); await noSidewaysScroll(page); await shot(page, "article-editor"); await editing.getByRole("button", { name: "Save", exact: true }).click();
  await card.getByRole("button", { name: "Send to the owner for approval" }).click(); await expect(card.getByText("Waiting for approval")).toBeVisible();

  const c = await browser.newContext({ ...test.info().project.use, baseURL: site }), owner = await c.newPage(); await signIn(owner, OWNER); await owner.goto("/app/content");
  const theirs = owner.getByTestId("content-piece").filter({ hasText: title }); await theirs.getByRole("button", { name: "Open and read" }).click(); await expect(theirs.getByRole("heading", { name: "What it costs" })).toBeVisible(); await expect(theirs.getByText("Chicken Biryani is ₹280.")).toBeVisible(); await noSidewaysScroll(owner); await shot(owner, "article-owner"); await theirs.getByRole("button", { name: "Approve" }).click(); await expect(theirs.getByText("Approved, ready to post")).toBeVisible();

  expect((await page.request.get(`/demo-biryani/articles/${slug}`)).status()).toBe(404); await page.reload(); await card.getByRole("button", { name: "Publish on the website" }).click(); await expect(card.getByRole("button", { name: "Take it off the website" })).toBeVisible(); await shot(page, "article-live");
  const v = await browser.newContext({ ...test.info().project.use, baseURL: site }), visitor = await v.newPage(); await visitor.goto("/demo-biryani"); await visitor.getByRole("link", { name: title }).click(); await expect(visitor.getByRole("heading", { level: 1, name: title })).toBeVisible(); await expect(visitor.getByText("Chicken Biryani is ₹280.")).toBeVisible(); await expect(visitor.getByText("By Demo Biryani House")).toBeVisible();
  const photo = visitor.getByAltText("A pot of biryani"); expect(await photo.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true); expect(await visitor.locator('script[type="application/ld+json"]').first().textContent()).toContain(title); await expect(visitor.locator('meta[name="description"]')).toHaveAttribute("content", "How to order biryani for your guests.");
  await noSidewaysScroll(visitor); await shot(visitor, "article-public"); expect(await (await visitor.request.get("/demo-biryani/sitemap.xml")).text()).toContain(`/articles/${slug}`);
  await visitor.goto("/demo-biryani/areas"); await visitor.getByRole("link", { name: "Sample Lake" }).click(); await expect(visitor.getByText(/We deliver here from/)).toBeVisible(); await expect(visitor.getByRole("link", { name: /Order online/ }).first()).toBeVisible(); await noSidewaysScroll(visitor); await shot(visitor, "area-public"); await v.close();

  await card.getByRole("button", { name: "Take it off the website" }).click(); await expect(card.getByRole("button", { name: "Publish on the website" })).toBeVisible(); expect((await page.request.get(`/demo-biryani/articles/${slug}`)).status()).toBe(404); await c.close();
});

test("the owner sends a photo with permission, and the agency can use it", async ({ page, browser }) => {
  const words = `Fresh plate ${String(Date.now()).slice(-6)}`, site = test.info().project.use.baseURL!; await signIn(page, OWNER); await page.goto("/app/content"); await page.getByRole("button", { name: "Send a photo" }).click();
  await page.getByLabel("Which one").selectOption("Chicken Biryani"); await page.getByLabel("Choose the photo").setInputFiles({ name: "plate.png", mimeType: "image/png", buffer: PNG }); await page.getByLabel("What the photo shows").fill(words);
  await page.getByLabel("There are people in this photo").check(); await expect(page.getByLabel(/^Everyone who can be recognised/)).toBeVisible(); await noSidewaysScroll(page); await shot(page, "photo-form"); await page.getByLabel("There are people in this photo").uncheck(); await page.getByLabel(/^This photo is ours/).check(); await page.getByRole("button", { name: "Send a photo" }).click(); await expect(page.getByAltText(words)).toBeVisible();
  const c = await browser.newContext({ ...test.info().project.use, baseURL: site }), admin = await c.newPage(); await signIn(admin, ADMIN); await admin.getByRole("link", { name: /Demo Biryani House/ }).first().click(); await admin.waitForURL(/tenants\/[0-9a-f-]{36}/); await admin.goto(`${admin.url().split("#")[0]}/content`); await expect(admin.getByAltText(words)).toBeVisible(); await expect(admin.getByRole("button", { name: "Send a photo" })).toHaveCount(0); await c.close();
  await page.getByTestId("shared-photo").filter({ has: page.getByAltText(words) }).getByRole("button", { name: "Remove" }).click(); await expect(page.getByAltText(words)).toHaveCount(0);
});

test("an area page is checked against where the business really delivers", async ({ page }) => {
  await signIn(page, ADMIN); await page.getByRole("link", { name: /Demo Biryani House/ }).first().click(); await page.waitForURL(/tenants\/[0-9a-f-]{36}/); await page.goto(`${page.url().split("#")[0]}/content`);
  const title = `Hill area ${String(Date.now()).slice(-6)}`; await page.getByRole("button", { name: "Plan a post" }).click(); await page.getByLabel("What it is about").fill(title); await page.getByLabel("Where it goes").selectOption("website"); await page.getByLabel("Type", { exact: true }).selectOption("area"); await page.getByRole("button", { name: "Save", exact: true }).click();
  const card = page.getByTestId("content-piece").filter({ hasText: title }), editing = page.getByTestId("content-piece").filter({ has: page.getByLabel("Words of the post") }); await card.getByRole("button", { name: "Edit" }).click();
  await editing.getByLabel("Name of the area").fill("Hill Top"); await expect(editing.getByRole("application")).toBeVisible(); await editing.getByLabel("True only for this area, one on each line").fill("Look for the red water tank\nTwo wheelers only after dark"); await editing.getByLabel("Short description for Google").fill("Biryani for Hill Top."); await editing.getByLabel("Words of the post").fill("Up here we come before the evening rush."); await editing.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card.getByText(/^Add at least three facts/)).toBeVisible(); await card.getByRole("button", { name: "Edit" }).click(); await expect(editing.getByText(/^Hill Top\. Delivers here from Main outlet/)).toBeVisible(); await noSidewaysScroll(page); await shot(page, "area-editor");
  await editing.getByLabel("True only for this area, one on each line").fill("Look for the red water tank\nTwo wheelers only after dark\nThe hill gate shuts at ten"); await editing.getByRole("button", { name: "Save", exact: true }).click(); await expect(card.getByRole("button", { name: "Send to the owner for approval" })).toBeVisible();
  // The next run writes the same words, which would rightly be stopped as a copy.
  await card.getByRole("button", { name: "Cancel this post" }).click(); await expect(card.getByText("Cancelled")).toHaveCount(1);
});

test("one idea goes to another language, is read, approved and tried", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const mark = String(Date.now()).slice(-6), title = `Evening pot ${mark}`, site = test.info().project.use.baseURL!, phone = test.info().project.name;
  await signIn(page, ADMIN); await page.getByRole("link", { name: /Demo Biryani House/ }).first().click(); await page.waitForURL(/tenants\/[0-9a-f-]{36}/); const tenant = /tenants\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  // Three different visitors ask the same thing.
  for (const [i, q] of ["Do you deliver to Salt Lake?", "Can you deliver to Salt Lake on Sunday?", "Kya Salt Lake mein delivery hoti hai?"].entries()) expect((await page.request.post(`/api/v1/site/${tenant}/chat`, { headers: { origin: site }, data: { visitor: `${phone.replace(/[^a-z]/gi, "").padEnd(16, "x").slice(0, 16)}${mark}v${i}`.padEnd(32, "0").slice(0, 32), text: q } })).ok()).toBe(true);
  await page.goto(`/admin/tenants/${tenant}/content`); await page.getByText("Content settings", { exact: true }).click(); await expect(page.getByRole("checkbox", { name: /English/ })).toBeDisabled(); await expect(page.getByRole("checkbox", { name: "বাংলা" })).toBeChecked(); await noSidewaysScroll(page); await shot(page, "settings");
  await page.getByText("What customers ask about", { exact: true }).click(); const topic = page.getByTestId("topic").filter({ hasText: "Delivery" }).first(); await expect(topic).toContainText(/\d+ people/); await expect(topic).toContainText("salt"); await topic.getByRole("button", { name: /Plan this/ }).click();
  await topic.getByLabel("What it is about").fill(title); await topic.getByLabel("Where it goes").selectOption("facebook"); await noSidewaysScroll(page); await shot(page, "topics"); await topic.getByRole("button", { name: "Save", exact: true }).click();
  const card = page.getByTestId("content-piece").filter({ hasText: title }), english = page.locator('[data-testid="content-piece"][data-locale="en"]').filter({ hasText: title }), bengali = page.locator('[data-testid="content-piece"][data-locale="bn"]').filter({ hasText: title }), editing = page.getByTestId("content-piece").filter({ has: page.getByLabel("Words of the post") });
  await english.getByRole("button", { name: "Edit" }).click(); await editing.getByLabel("Words of the post").fill("Chicken Biryani, ₹280 this evening."); await editing.getByRole("button", { name: "Save", exact: true }).click();
  await english.getByRole("button", { name: "Open and read" }).click(); await english.getByLabel("Where it goes").selectOption("facebook"); await english.getByLabel("Language").selectOption("bn"); await english.getByRole("button", { name: "Plan it for another place or language" }).click(); await expect(card).toHaveCount(2); await shot(page, "family");

  await expect(bengali.getByText("These words are not in the language of this piece yet.")).toBeVisible(); await bengali.getByRole("button", { name: "Edit" }).click(); await editing.getByLabel("Words of the post").fill("আজ সন্ধ্যায় চিকেন বিরিয়ানি, ₹280।"); await editing.getByRole("button", { name: "Save", exact: true }).click();
  await expect(bengali.getByRole("button", { name: "Send to the owner for approval" })).toHaveCount(0); await bengali.getByRole("button", { name: "Open and read" }).click();
  await bengali.getByLabel("Name of the person who reads this language").fill("Sample Reader"); await noSidewaysScroll(page); await shot(page, "reader"); await bengali.getByRole("button", { name: "This person has read it" }).click(); await expect(bengali.getByText("Language checked by: Sample Reader")).toBeVisible(); await bengali.getByRole("button", { name: "Send to the owner for approval" }).click(); await expect(bengali.getByText("Waiting for approval", { exact: true })).toBeVisible();

  const c = await browser.newContext({ ...test.info().project.use, baseURL: site }), owner = await c.newPage(); await signIn(owner, OWNER); await owner.goto("/app/content");
  const theirs = owner.getByTestId("content-piece").filter({ hasText: title }).filter({ hasText: "Waiting for approval" }); await theirs.getByRole("button", { name: "Open and read" }).click(); await expect(theirs.getByText("আজ সন্ধ্যায় চিকেন বিরিয়ানি, ₹280।")).toBeVisible(); await theirs.getByRole("button", { name: "Approve" }).click(); await expect(owner.getByTestId("content-piece").filter({ hasText: title }).filter({ hasText: "Approved, ready to post" })).toBeVisible();
  await expect(owner.getByRole("heading", { name: "Google Search results" })).toBeVisible(); await expect(owner.getByText("What customers ask about")).toHaveCount(0); await noSidewaysScroll(owner); await c.close();

  await page.reload(); await bengali.getByRole("button", { name: "Open and read" }).click(); await bengali.getByRole("button", { name: "Try posting it (nothing goes out)" }).click(); await expect(bengali.getByText("Practice only: it was tried, and nothing was posted.")).toBeVisible(); await expect(bengali.getByText("Approved, ready to post")).toBeVisible(); await noSidewaysScroll(page); await shot(page, "tried");
  while (await card.getByRole("button", { name: "Cancel this post" }).count()) { const n = await card.getByRole("button", { name: "Cancel this post" }).count(); await card.getByRole("button", { name: "Cancel this post" }).first().click(); await expect(card.getByRole("button", { name: "Cancel this post" })).toHaveCount(n - 1); }

  // The page and its Bengali version lead to each other.
  await page.goto("/demo-biryani/areas/sample-lake"); await expect(page.locator('link[hreflang="bn"]')).toHaveAttribute("href", /sample-lake-bn$/); await page.getByRole("link", { name: "বাংলা" }).click(); await expect(page.getByRole("heading", { level: 1, name: "নমুনা লেকের কাছে বিরিয়ানি" })).toBeVisible(); await expect(page.getByRole("link", { name: "English" })).toBeVisible(); await expect(page.locator("main")).toHaveAttribute("lang", "bn"); await noSidewaysScroll(page); await shot(page, "bengali-page");
});
