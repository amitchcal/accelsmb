import { describe, expect, it } from "vitest";
import { LOCALES, MESSAGE_KEYS, VERTICAL_PRESETS, can, canAccessTenant, createTenantSchema, formatPaise, normalisePhone, quota, rupeesToPaise, slugSchema, translate } from "../src/index.ts";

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
  it("has a preset for every vertical in the blueprint", () => expect(Object.keys(VERTICAL_PRESETS)).toHaveLength(10));
  it("rejects a client without a valid owner phone", () => expect(createTenantSchema.safeParse({ name: "Ab", slug: "ab", vertical: "gym", ownerName: "Ab", ownerPhone: "1" }).success).toBe(false));
  it("translates every message into every language (PLT-02)", () => { for (const k of MESSAGE_KEYS) for (const l of LOCALES) expect(translate(l, k).length).toBeGreaterThan(1); });
  it("uses the right script", () => { expect(translate("hi", "stock")).toMatch(/[\u0900-\u097F]/); expect(translate("bn", "stock")).toMatch(/[\u0980-\u09FF]/); });
});
