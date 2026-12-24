import { describe, expect, it } from "vitest";
import { ORDER_STATUSES, canMove, distanceKm, inZone, isFinished, nextStatuses, resolveOutlet, type OutletArea, type Zone } from "../src/index.ts";

describe("order path (FC-06)", () => {
  it("rings the outlet only through payment, or a confirmation", () => {
    expect(canMove("PLACED", "ACKNOWLEDGED", "system")).toBe(true);
    for (const who of ["customer", "staff", "rider"] as const) expect(canMove("PLACED", "ACKNOWLEDGED", who), who).toBe(false);
    expect(canMove("COD_CONFIRM", "ACKNOWLEDGED", "customer")).toBe(true);
    expect(canMove("PLACED", "ACCEPTED", "staff")).toBe(false);
  });
  it("lets the customer cancel only until the outlet accepts", () => {
    expect(ORDER_STATUSES.filter((s) => canMove(s, "CANCELLED", "customer"))).toEqual(["PLACED", "RX_VERIFICATION", "COD_CONFIRM", "ACKNOWLEDGED"]);
  });
  it("sends deliveries through a rider and hands pickups over at the counter", () => {
    expect(nextStatuses("READY_FOR_DISPATCH", "staff", "delivery")).toEqual(["DISPATCHED", "CANCELLED"]);
    expect(nextStatuses("READY_FOR_DISPATCH", "staff", "pickup")).toEqual(["DELIVERED", "CANCELLED"]);
  });
  it("never leaves a finished state", () => { for (const s of ORDER_STATUSES.filter(isFinished)) for (const to of ORDER_STATUSES) for (const who of ["system", "staff", "customer", "rider"] as const) expect(canMove(s, to, who)).toBe(false); });
  it("can always reach an end", () => {
    const seen = new Set(["PLACED"]); for (let i = 0; i < 12; i++) for (const s of ORDER_STATUSES) if (seen.has(s)) for (const to of ORDER_STATUSES) if ((["system", "staff", "customer", "rider"] as const).some((w) => canMove(s, to, w))) seen.add(to);
    expect([...seen].sort()).toEqual([...ORDER_STATUSES].sort());
  });
});

describe("which outlet delivers (FC-03)", () => {
  const park = { lat: 22.5535, lng: 88.3525 }, saltLake = { lat: 22.5867, lng: 88.4171 };
  const outlet = (id: string, at: { lat: number; lng: number } | null, more: Partial<OutletArea> = {}): OutletArea => ({ id, lat: at?.lat ?? null, lng: at?.lng ?? null, radiusKm: 5, zone: null, baseFeePaise: 2000, perKmFeePaise: 500, ...more });
  it("measures distance", () => { expect(distanceKm(park, saltLake)).toBeCloseTo(7.6, 0); expect(distanceKm(park, park)).toBe(0); });
  it("picks the nearest outlet and charges by distance, in whole rupees", () => {
    const r = resolveOutlet([outlet("far", saltLake, { radiusKm: 20 }), outlet("near", park)], { lat: 22.56, lng: 88.36 })!;
    expect(r.outlet.id).toBe("near"); expect(r.feePaise).toBe(Math.round((2000 + 500 * r.km) / 100) * 100); expect(r.feePaise % 100).toBe(0);
  });
  it("refuses a place nobody reaches, and an outlet with no location", () => {
    expect(resolveOutlet([outlet("a", park)], { lat: 22.8, lng: 88.35 })).toBeNull(); expect(resolveOutlet([outlet("a", null)], park)).toBeNull();
  });
  it("follows a drawn area, with holes, instead of the radius", () => {
    const zone: Zone = { type: "Polygon", coordinates: [[[88.35, 22.55], [88.45, 22.55], [88.45, 22.65], [88.35, 22.65], [88.35, 22.55]], [[88.39, 22.59], [88.41, 22.59], [88.41, 22.61], [88.39, 22.61], [88.39, 22.59]]] };
    expect(inZone({ lat: 22.57, lng: 88.37 }, zone)).toBe(true); expect(inZone({ lat: 22.6, lng: 88.4 }, zone)).toBe(false); expect(inZone({ lat: 22.5, lng: 88.37 }, zone)).toBe(false);
    expect(resolveOutlet([outlet("z", park, { zone, radiusKm: 1 })], { lat: 22.64, lng: 88.44 })?.outlet.id).toBe("z");
  });
});
