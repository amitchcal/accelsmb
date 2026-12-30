import type { NodeOutlet } from "../lib/types.ts";

/**
 * Google Places API cost guard: always request minimal Field Masks
 * to stay inside the 70,000 free calls/mo India quota.
 */
export const PLACES_MINIMAL_FIELD_MASK = "places.id,places.displayName,places.formattedAddress,places.location";

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function isPointInPolygon(
  lat: number,
  lng: number,
  ring: number[][]
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export interface GeofenceResolution {
  serviceable: boolean;
  node?: NodeOutlet;
  distanceKm?: number;
  deliveryFeeInr: number;
  reason?: string;
}

/**
 * Resolves nearest active outlet/node and computes delivery fee server-side.
 * Never trust client-submitted delivery fees.
 */
export function resolveNearestServiceableNode(
  nodes: NodeOutlet[],
  lat: number,
  lng: number
): GeofenceResolution {
  const active = nodes.filter((n) => n.status === "active");
  if (active.length === 0) {
    return {
      serviceable: false,
      deliveryFeeInr: 0,
      reason: "No active outlets are currently accepting orders.",
    };
  }

  let best: { node: NodeOutlet; distanceKm: number; inZone: boolean } | null = null;

  for (const node of active) {
    const distanceKm = haversineDistanceKm(node.lat, node.lng, lat, lng);
    const inPolygon =
      node.geofenceGeoJson?.coordinates?.[0]
        ? isPointInPolygon(lat, lng, node.geofenceGeoJson.coordinates[0])
        : false;
    const inZone = inPolygon || distanceKm <= node.deliveryRadiusKm;

    if (!best || distanceKm < best.distanceKm) {
      best = { node, distanceKm, inZone };
    }
  }

  if (!best || !best.inZone) {
    return {
      serviceable: false,
      node: best?.node,
      distanceKm: best?.distanceKm,
      deliveryFeeInr: 0,
      reason: best
        ? `Location is ${best.distanceKm} km from nearest outlet (${best.node.name}, max ${best.node.deliveryRadiusKm} km).`
        : "Outside delivery zone.",
    };
  }

  const extraKm = Math.max(0, Math.ceil(best.distanceKm - 2));
  const deliveryFeeInr = Math.round(
    best.node.baseDeliveryFeeInr + extraKm * best.node.perKmFeeInr
  );

  return {
    serviceable: true,
    node: best.node,
    distanceKm: best.distanceKm,
    deliveryFeeInr,
  };
}
