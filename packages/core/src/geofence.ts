export interface Point { lat: number; lng: number }
/** A closed ring of [longitude, latitude] pairs, the order GeoJSON uses. */
export interface Zone { type: "Polygon"; coordinates: [number, number][][] }
export interface OutletArea { id: string; lat: number | null; lng: number | null; radiusKm: number | null; zone: Zone | null; baseFeePaise: number; perKmFeePaise: number }

const rad = (d: number) => (d * Math.PI) / 180;
/** Straight-line distance. Roads are longer, so set the radius and fee with that in mind. */
export function distanceKm(a: Point, b: Point): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const inRing = (p: Point, ring: [number, number][]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    if (yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
/** Inside the outer ring and in none of the holes. */
export const inZone = (p: Point, z: Zone) => !!z.coordinates[0] && inRing(p, z.coordinates[0]) && !z.coordinates.slice(1).some((hole) => inRing(p, hole));

/** The nearest outlet that delivers to this place, with the fee rounded to a whole rupee. A drawn area wins over a radius. */
export function resolveOutlet<T extends OutletArea>(outlets: T[], to: Point): { outlet: T; km: number; feePaise: number } | null {
  return outlets.flatMap((outlet) => {
    if (outlet.lat === null || outlet.lng === null) return [];
    const km = distanceKm({ lat: outlet.lat, lng: outlet.lng }, to);
    if (!(outlet.zone ? inZone(to, outlet.zone) : outlet.radiusKm !== null && km <= outlet.radiusKm)) return [];
    return [{ outlet, km, feePaise: Math.round((outlet.baseFeePaise + outlet.perKmFeePaise * km) / 100) * 100 }];
  }).sort((a, b) => a.km - b.km || a.outlet.id.localeCompare(b.outlet.id))[0] ?? null;
}
