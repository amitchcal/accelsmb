import { describe, expect, it } from "vitest";
import { CHANNEL_RULES, VERTICAL_PRESETS, checkContent, contentAllowed, contentOn, factLines, isLate, notReady, type ContentFacts, type Vertical } from "../src/index.ts";

const day = { open: "11:00", close: "22:30" };
const facts: ContentFacts = {
  about: "Slow-cooked biryani", address: "1 Sample Street", city: "Kolkata", phone: "+916000000011", hours: { mon: null, tue: day, wed: day, thu: day, fri: day, sat: day, sun: { open: "12:00", close: "23:00" } },
  items: [{ name: "Chicken Biryani", description: "", prices: [{ label: "", paise: 28000 }] }, { name: "Chicken Biryani Family Pack", description: "", prices: [{ label: "", paise: 120000 }] }, { name: "Firni", description: "", prices: [{ label: "Small", paise: 9000 }, { label: "Large", paise: 16050 }] }],
  offers: [{ code: "PUJO10", label: "Puja offer", kind: "percent", value: 10, minOrderPaise: 50000, maxDiscountPaise: 10000, lastDay: "2027-01-10" }, { code: "FLAT75", label: "Free delivery week", kind: "flat", value: 7500, minOrderPaise: 0, maxDiscountPaise: null, lastDay: null }],
  faqs: [{ question: "Do you deliver?", answer: "Yes, within 5 km." }],
};
const found = (text: string, notes = "") => checkContent(text, facts, notes).problems.map((p) => p.kind);

describe("what a draft may say (ORG-04)", () => {
  it.each([
    "Chicken Biryani at ₹280 today.", "Chicken Biryani, Rs. 280/-", "Chicken Biryani Rs 280 only!", "Chicken Biryani Family Pack for ₹1,200.", "Firni: ₹90 or ₹160.50", "চিকেন খেতে মন চায়? মাত্র ₹২৮০", "आज सिर्फ़ २८० रुपये",
    "10% off with code PUJO10 on orders from ₹500, up to ₹100 off.", "Flat ₹75 off this week.", "Free delivery all week!", "We are open from 11 am to 10:30 pm.", "Open on Sunday till 11 pm", "Raat 10.30 baje tak khula hai", "রাত ১০:৩০টা পর্যন্ত খোলা", "সকাল ১১টা থেকে খোলা", "सुबह 11 बजे से खुला",
    "100% fresh, made for 4 people, within 5 km, ready in 45 minutes.", "Call us on 60000 00011", "Slow-cooked since 1998, at 2 outlets.",
  ])("accepts: %s", (text) => expect(checkContent(text, facts).problems).toEqual([]));
  it.each([
    ["Chicken Biryani at ₹250 today.", "price"], ["Chicken Biryani, 249/-", "price"], ["Chicken Biryani Family Pack for ₹280", "price"], ["Biryani at 199 only", "price"], ["আজ মাত্র ২৫০ টাকা", "price"], ["सिर्फ़ २५० रुपये", "price"], ["Firni, 100 rupees", "price"],
    ["20% off this weekend", "offer"], ["Use code SAVE50 now", "offer"], ["Buy one get one on all biryani", "offer"], ["Half price Monday", "offer"], ["Flat ₹60 off", "offer"], ["৫০% ছাড়", "offer"],
    ["Open till 11:30 pm", "hours"], ["We open at 9 am", "hours"], ["Open 24 hours", "hours"], ["Open Tuesday till 11 pm", "hours"], ["सुबह 8 बजे खुलता है", "hours"], ["রাত ১২টা পর্যন্ত খোলা", "hours"], ["Raat 9 baje band", "hours"],
  ])("stops: %s", (text, kind) => expect(found(text)).toContain(kind));
  it("takes the price of the dish that is named, not of another one", () => {
    expect(found("Chicken Biryani, ₹90")).toEqual(["price"]);
    expect(found("Chicken Biryani ₹280. Firni ₹90.")).toEqual([]);
    expect(found("Chicken Biryani ₹90. Firni ₹280.")).toEqual(["price", "price"]);
  });
  it("lets the notes give an event's time but never an opening time or a price", () => {
    expect(found("Live music starts 7 pm")).toEqual(["hours"]); expect(found("Live music starts 7 pm", "Music on Friday, 7 pm")).toEqual([]);
    expect(found("We open at 7 am", "we open at 7 am from now")).toEqual(["hours"]); expect(found("Chicken Biryani ₹199", "sell at ₹199")).toEqual(["price"]);
  });
  it("lists the saved details a draft uses", () => {
    const used = checkContent("Chicken Biryani ₹280 in Kolkata. 10% off with code PUJO10. Open till 10:30 pm.", facts, "say it is new").used;
    expect(used.map((u) => u.kind).sort()).toEqual(["business", "hours", "item", "note", "offer"]);
    expect(used.find((u) => u.kind === "item")!.text).toContain("Chicken Biryani: ₹280");
    expect(factLines(facts, "").map((f) => f.kind)).not.toContain("note");
  });
});
describe("when content is on and ready", () => {
  const all = { content: true, content_social: true, content_google_posts: true };
  it("needs the main switch and its own, and stays off for health businesses", () => {
    expect(contentOn({ vertical: "food_chain", modules: {} })).toBe(false); expect(contentOn({ vertical: "food_chain", modules: { content: true } }, "content_social")).toBe(false);
    expect(contentOn({ vertical: "food_chain", modules: { ...all, content: false } }, "content_social")).toBe(false); expect(contentOn({ vertical: "food_chain", modules: all }, "content_social")).toBe(true);
    expect(contentOn({ vertical: "clinic", modules: all })).toBe(false);
    expect((Object.keys(VERTICAL_PRESETS) as Vertical[]).filter((v) => !contentAllowed(v)).sort()).toEqual(["clinic", "lab", "pharmacy"]);
  });
  it("says what is missing", () => {
    expect(notReady({ body: "", channel: "instagram", hasPhoto: false }, [])).toEqual(["empty", "photo"]);
    expect(notReady({ body: "x".repeat(CHANNEL_RULES.google.most + 1), channel: "google", hasPhoto: false }, [])).toEqual(["long"]);
    expect(notReady({ body: "x", channel: "facebook", hasPhoto: false }, [{ kind: "price", found: "₹1" }])).toEqual(["facts"]);
  });
  it("counts a piece as late only after its day, and only while it is still to go out", () => {
    expect(isLate({ status: "approved", day: "2027-01-01" }, "2027-01-02")).toBe(true); expect(isLate({ status: "approved", day: "2027-01-02" }, "2027-01-02")).toBe(false); expect(isLate({ status: "published", day: "2027-01-01" }, "2027-01-02")).toBe(false);
  });
});
