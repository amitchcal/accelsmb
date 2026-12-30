import { describe, expect, it } from "vitest";
import { applicationSchema, asksForAdvice, asksForHuman, effective, figuresShown, holdingSchema, nextDue, usualSwitches } from "../src/index.ts";

describe("financial services (FIN-01 to FIN-05)", () => {
  it("sends every question about what to buy or earn to a person", () => {
    for (const q of ["Which fund should I buy?", "which mutual fund is best", "Is this policy good for me?", "Should I take a personal loan?", "How much return will I get from SIP?", "Can you suggest a health insurance plan", "Kaun sa fund lena chahiye?", "sabse accha policy kaunsa hai", "मुझे कौन सा फंड लेना चाहिए?", "सबसे अच्छा बीमा बताइए", "কোন ফান্ড ভালো?", "সেরা বিমা কোনটা?", "Is the profit guaranteed in this scheme?", "FD or mutual fund, which one?"]) expect(asksForAdvice(q), q).toBe(true);
  });
  it("lets plain questions through to the assistant", () => {
    for (const q of ["Which documents do I need for a home loan?", "Do you help with health insurance?", "When are you open?", "What papers are needed for KYC?", "Which insurance companies do you work with?", "Can someone visit me at home?", "होम लोन के लिए कौन से दस्तावेज चाहिए?", "Which loans do you offer?", "How do I renew my policy?"]) expect(asksForAdvice(q), q).toBe(false);
  });
  it("understands a wish to talk to somebody", () => { for (const q of ["I want to talk to a person", "can I speak with someone", "Kisi se baat karni hai"]) expect(asksForHuman(q), q).toBe(true); expect(asksForHuman("What is the price?")).toBe(false); });
  it("keeps a date on the 31st through short months", () => { expect(nextDue("2026-01-31", 1, "2026-01-31")).toBe("2026-02-28"); expect(nextDue("2026-01-31", 1, "2026-02-28")).toBe("2026-03-31"); expect(nextDue("2026-05-10", 12, "2028-01-01")).toBe("2028-05-10"); });
  it("takes no full policy number and no half-filled date", () => {
    const v = { leadId: "7d1f7f0a-8a34-4a0b-9e2e-1a2b3c4d5e6f", category: "insurance", product: "Health insurance" };
    expect(holdingSchema.safeParse(v).success).toBe(true); expect(holdingSchema.safeParse({ ...v, ending: "12345" }).success).toBe(false);
    expect(holdingSchema.safeParse({ ...v, dueKind: "renewal" }).success).toBe(false); expect(holdingSchema.safeParse({ ...v, dueOn: "2027-01-01" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...v, category: "crypto" }).success).toBe(false);
  });
  it("comes with the five tools, without rebates, and each can be switched off", () => {
    const usual = usualSwitches("financial"); for (const k of ["products", "holdings", "dues", "applications", "careful_chat", "bookings"] as const) expect(usual.has(k), k).toBe(true); expect(usual.has("coupons")).toBe(false); expect(usual.has("club")).toBe(false);
    const m = { website: true, chatbot: true, crm: true };
    expect(effective("financial", m, { holdings: false }).features).not.toContain("dues"); expect(effective("financial", { ...m, chatbot: false }, {}).features).not.toContain("careful_chat");
    expect(effective("salon", m, { applications: true }).features).toContain("applications"); expect(figuresShown(m)).toEqual(["enquiries", "missedCalls", "ratings"]);
  });
});
