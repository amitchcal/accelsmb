import { describe, expect, it } from "vitest";
import { CUSTOMER_KEYS, when, WA_TEMPLATES, asksForHuman, customerText, detectLocale, followupTimes, isOpen, isStop, renderTemplate, textOn, type TemplateName, LOCALES, MESSAGE_KEYS, VERTICAL_PRESETS, can, canAccessTenant, createTenantSchema, formatPaise, normalisePhone, quota, rupeesToPaise, slugSchema, translate } from "../src/index.ts";

describe("roles (DFY-02)", () => {
  const op = { role: "operator", toggles: {} } as const;
  it("keeps operators strictly operational", () => {
    expect(can(op, "stock.toggle")).toBe(true);
    for (const c of ["catalog.edit", "staff.manage", "broadcast.send", "analytics.view", "tenants.manage", "profile.edit", "health.view"] as const) expect(can(op, c)).toBe(false);
  });
  it("ignores toggles on an operator", () => expect(can({ role: "operator", toggles: { can_edit_catalog: true } }, "catalog.edit")).toBe(false));
  it("gives a manager exactly the toggles that are on", () => {
    const m = { role: "delegated_manager", toggles: { can_edit_catalog: true, can_manage_staff: false } } as const;
    expect(can(m, "catalog.edit")).toBe(true);
    expect(can(m, "staff.manage")).toBe(false);
    expect(can(m, "tenants.manage")).toBe(false);
  });
  it("limits everyone but the agency to their own business", () => {
    expect(canAccessTenant({ role: "operator", tenantId: "a" }, "b")).toBe(false);
    expect(canAccessTenant({ role: "agency_admin", tenantId: null }, "b")).toBe(true);
  });
});

describe("money, phones and quota", () => {
  it("handles rupees without rounding drift", () => { expect(rupeesToPaise(1.15)).toBe(115); expect(formatPaise(12345600)).toBe("₹1,23,456"); expect(formatPaise(1050)).toBe("₹10.50"); });
  it.each([["98300 11223", "+919830011223"], ["09830011223", "+919830011223"], ["+91 98300-11223", "+919830011223"], ["+14155552671", "+14155552671"], ["12345", null], ["+911234567890", null]])("reads phone %s", (a, b) => expect(normalisePhone(a)).toBe(b));
  it("alerts at 80% and 100% (ADM-03 thresholds)", () => {
    expect(quota(7999, 10000).level).toBe("ok"); expect(quota(8000, 10000).level).toBe("soft");
    expect(quota(9999, 10000)).toEqual({ percent: 99, level: "soft" }); expect(quota(10000, 10000).level).toBe("hard"); expect(quota(0, 0).level).toBe("ok");
  });
});

describe("configuration", () => {
  it("rejects reserved and malformed web addresses", () => { for (const s of ["admin", "api", "a", "-x-", "a b"]) expect(slugSchema.safeParse(s).success).toBe(false); });
  it("has a preset for every vertical: ten in the blueprint, and financial services", () => expect(Object.keys(VERTICAL_PRESETS)).toHaveLength(11));
  it("rejects a client without a valid owner phone", () => expect(createTenantSchema.safeParse({ name: "Ab", slug: "ab", vertical: "gym", ownerName: "Ab", ownerPhone: "1" }).success).toBe(false));
  it("translates every message into every language (PLT-02)", () => { for (const k of MESSAGE_KEYS) for (const l of LOCALES) expect(translate(l, k).length).toBeGreaterThan(1); });
  it("uses the right script", () => { expect(translate("hi", "stock")).toMatch(/[\u0900-\u097F]/); expect(translate("bn", "stock")).toMatch(/[\u0980-\u09FF]/); });
});

describe("customer messages", () => {
  it("has every customer text in every language", () => { for (const k of CUSTOMER_KEYS) for (const l of LOCALES) expect(customerText(l, k).length).toBeGreaterThan(1); });
  it.each([["What is the price?", "en"], ["बिरयानी कितने की है?", "hi"], ["বিরিয়ানির দাম কত?", "bn"], ["biryani ka price kya hai", "hinglish"], ["👍", "bn"]])("detects %s", (t, l) => expect(detectLocale(t, "bn")).toBe(l));
  it("treats only a bare STOP as opting out", () => { for (const t of ["STOP", " stop. ", "बंद करें"]) expect(isStop(t)).toBe(true); for (const t of ["please don't stop", "which bus stop?"]) expect(isStop(t)).toBe(false); });
  it("notices when a person is wanted", () => { expect(asksForHuman("I want to talk to the manager")).toBe(true); expect(asksForHuman("What are your timings?")).toBe(false); });
  it("fills each template completely", () => { for (const n of Object.keys(WA_TEMPLATES) as TemplateName[]) for (const l of ["en", "hi", "bn"] as const) expect(renderTemplate(n, l, ["AA", "BB"])).not.toMatch(/\{\{|undefined/); });
});
it("shows Indian time, with the date only for other days", () => {
  const now = new Date("2026-12-24T20:00:00Z"); // already the 25th in India
  expect(when("2026-12-24T19:00:00Z", "en", now)).toMatch(/^12:30\s*am$/i); expect(when("2026-12-24T10:00:00Z", "en", now)).toMatch(/24 Dec/);
});
describe("time and colour", () => {
  const at = (s: string) => new Date(`${s}+05:30`);
  it("knows Indian opening hours, also past midnight", () => { // 2026-12-25 is a Friday
    const h = { thu: { open: "18:00", close: "02:00" }, fri: { open: "11:00", close: "22:00" }, sat: null };
    expect(isOpen(h, at("2026-12-25T01:30:00"))).toBe(true); expect(isOpen(h, at("2026-12-25T03:00:00"))).toBe(false);
    expect(isOpen(h, at("2026-12-25T11:00:00"))).toBe(true); expect(isOpen(h, at("2026-12-25T22:00:00"))).toBe(false);
    expect(isOpen(h, at("2026-12-26T12:00:00"))).toBe(false); expect(isOpen(h, at("2026-12-28T12:00:00"))).toBe(null);
  });
  it("plans follow-ups for days 1, 3 and 7, never at night", () => {
    expect(followupTimes(at("2026-12-24T15:00:00")).map((d) => d.getTime())).toEqual(["2026-12-25T15:00:00", "2026-12-27T15:00:00", "2026-12-31T15:00:00"].map((s) => at(s).getTime()));
    expect(followupTimes(at("2026-12-24T23:30:00"))[0]).toEqual(at("2026-12-26T10:00:00")); expect(followupTimes(at("2026-12-24T02:00:00"))[0]).toEqual(at("2026-12-25T10:00:00"));
  });
  it("picks readable text for a brand colour", () => { expect(textOn("#0a5c50")).toBe("#ffffff"); expect(textOn("#ffd54a")).toBe("#10231f"); });
});
