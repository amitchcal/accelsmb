import { describe, expect, it } from "vitest";
import { healthClaims, rightScript, topicsFrom } from "../src/index.ts";

const said = (...list: [string, string][]) => list.map(([person, text]) => ({ person, text }));
describe("subjects from questions (ORG-16)", () => {
  it("joins languages, counts people and not messages, and leaves statements out", () => {
    const t = topicsFrom(said(["a", "Do you deliver?"], ["a", "Do you deliver today?"], ["b", "क्या आप डिलीवरी करते हैं?"], ["c", "আপনারা কি ডেলিভারি দেন?"], ["d", "Delivery was late yesterday."]), [], []);
    expect(t).toEqual([expect.objectContaining({ key: "delivery", people: 3, questions: 4 })]);
  });
  it("names an item, and a word nobody listed, once three people use it", () => {
    const t = topicsFrom(said(["a", "Is Firni sweet?"], ["b", "Can I get firni today?"], ["c", "firni hai kya"], ["a", "Do you have a jukebox?"], ["b", "Is the jukebox working?"], ["c", "jukebox kab milega"]), ["Firni"], []);
    expect(t.map((x) => `${x.kind}:${x.key}:${x.people}`)).toEqual(["item:Firni:3", "word:jukebox:3"]);
  });
  it("drops names, numbers, addresses and links even when many people wrote them", () => {
    const t = topicsFrom(said(["a", "Can Rahul call 9830012345? see http://x.test/a"], ["b", "Is Rahul there? 9830012345 mail r@x.test"], ["c", "Where is rahul 9830012345 http://x.test/a"]), [], ["Rahul Sample"]);
    expect(JSON.stringify(t)).not.toMatch(/rahul|98300|x\.test|http/i);
  });
});
describe("languages (ORG-14)", () => {
  it.each([["bn", "চিকেন বিরিয়ানি আজ", true], ["bn", "Chicken biryani today", false], ["hi", "बिरयानी Demo Biryani House पर आज शाम मिलेगी, ज़रूर आइए", true], ["hi", "বিরিয়ানি", false], ["en", "Anything", true], ["hinglish", "Aaj biryani", true], ["bn", "[price: Chicken Biryani] দাম", true]] as const)("%s: %s", (l, words, fine) => { expect(rightScript(l, words)).toBe(fine); });
});
describe("claims in health content (ORG-15)", () => {
  it.each(["This cures cancer", "Guaranteed results in two weeks", "100% effective", "No side effects", "See the before and after pictures", "Permanent solution for pain", "डायबिटीज़ का पक्का इलाज", "गारंटी के साथ", "রোগের স্থায়ী নিরাময়", "আগে ও পরে দেখুন", "Jad se khatam karein", "We stock Azithromycin"])("stops: %s", (s) => { expect(healthClaims(s)).not.toEqual([]); });
  it.each(["Dr Sample sees patients from 10 am to 1 pm", "Book a blood test at home", "Wear a mask before entering and wash your hands after", "रक्त जाँच घर पर", "রক্ত পরীক্ষা বাড়িতে"])("allows: %s", (s) => { expect(healthClaims(s)).toEqual([]); });
  it("knows the client's own prescription items", () => { expect(healthClaims("Ask for Samplecillin 500 today", ["Samplecillin 500"])).toEqual(["Samplecillin 500"]); });
});
