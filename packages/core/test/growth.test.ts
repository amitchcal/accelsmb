import { describe, expect, it } from "vitest";
import { VERTICALS, VERTICAL_PRESETS, addMonths, atIst, couponDiscount, freeSlots, mayCallNow, nextAppointment, nextCallTime, parseCsv, pointsFor, readPortalEmail, toCsv, weekday } from "../src/index.ts";

describe("growth rules", () => {
  it("every business type lists what it needs", () => { for (const v of VERTICALS) expect(VERTICAL_PRESETS[v].features.length, v).toBeGreaterThan(0); });
  it("points count only full hundreds of rupees", () => { expect(pointsFor(19_999, 5)).toBe(5); expect(pointsFor(9_999, 5)).toBe(0); });
  it("a coupon never takes off more than its cap or the basket", () => {
    expect(couponDiscount({ kind: "percent", value: 20, maxDiscountPaise: 5_000 }, 50_000)).toBe(5_000);
    expect(couponDiscount({ kind: "flat", value: 10_000, maxDiscountPaise: null }, 4_000)).toBe(4_000);
    expect(couponDiscount({ kind: "percent", value: 15, maxDiscountPaise: null }, 33_333)).toBe(4_999);
  });
  it("offers only free future times inside opening hours", () => {
    const hours = { fri: { open: "10:00", close: "12:00" } }, d = "2026-12-25";
    expect(weekday(d)).toBe("fri");
    expect(freeSlots(hours, d, 30, [{ from: atIst(d, "10:30"), to: atIst(d, "11:00") }], atIst(d, "09:00"))).toEqual(["10:00", "11:00", "11:30"]);
    expect(freeSlots(hours, d, 30, [], atIst(d, "11:00"))).toEqual(["11:30"]);
    expect(freeSlots(hours, "2026-12-26", 30, [], atIst(d, "09:00"))).toEqual([]);
    expect(freeSlots({ fri: { open: "22:00", close: "01:00" } }, d, 60, [], atIst(d, "09:00"))).toEqual(["22:00", "23:00"]);
  });
  it("a month after 31 January is the end of February", () => { expect(addMonths("2027-01-31", 1)).toBe("2027-02-28"); expect(addMonths("2026-12-25", 12)).toBe("2027-12-25"); });
  it("calls are allowed from 9 am to 9 pm in India only", () => {
    expect(mayCallNow(atIst("2026-12-25", "08:59"))).toBe(false); expect(mayCallNow(atIst("2026-12-25", "09:00"))).toBe(true); expect(mayCallNow(atIst("2026-12-25", "20:59"))).toBe(true); expect(mayCallNow(atIst("2026-12-25", "21:00"))).toBe(false);
    expect(nextCallTime(atIst("2026-12-25", "21:30"))).toEqual(atIst("2026-12-26", "09:00")); expect(nextCallTime(atIst("2026-12-25", "02:00"))).toEqual(atIst("2026-12-25", "09:00"));
  });
  it("a finished or cancelled booking cannot be changed", () => { for (const s of ["done", "cancelled", "no_show"] as const) expect(nextAppointment(s)).toEqual([]); });
  it("reads a portal email and ignores other senders", () => {
    expect(readPortalEmail("leads@justdial.com", "Caller Name: Rina Sen\nCaller Phone: 98300 11223\nRequirement: Bridal makeup")).toEqual({ name: "Rina Sen", phone: "+919830011223", message: "Bridal makeup", portal: "Justdial" });
    expect(readPortalEmail("buyer@indiamart.com", "Dear seller, call +91-9830011224 for 200 sweet boxes")?.phone).toBe("+919830011224");
    expect(readPortalEmail("x@example.com", "Mobile: 9830011223")).toBeNull(); expect(readPortalEmail("leads@justdial.com", "No number here")).toBeNull();
  });
  it("spreadsheet files survive commas and quotes, and formulas are defused", () => {
    expect(parseCsv('Name,Phone\r\n"Sen, ""R"" & Co",98300\r\n')).toEqual([{ name: 'Sen, "R" & Co', phone: "98300" }]);
    expect(toCsv([["=1+1", "a,b", 5]])).toBe(`'=1+1,"a,b",5`);
  });
});
