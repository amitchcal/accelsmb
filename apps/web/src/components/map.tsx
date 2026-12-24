"use client";
import "leaflet/dist/leaflet.css";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { MapPin } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Point } from "@accelsmb/core";

const TILES = process.env.NEXT_PUBLIC_MAP_TILES || "https://tile.openstreetmap.org";
const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/** Leaflet needs the browser, so it is loaded only when a map is really on the page. */
async function draw(el: HTMLElement, at: Point, zoom: number) {
  const L = await import("leaflet");
  const map = L.map(el, { zoomControl: true, scrollWheelZoom: false }).setView([at.lat, at.lng], zoom);
  L.tileLayer(TILES.includes("{z}") ? TILES : `${TILES}/{z}/{x}/{y}.png`, { maxZoom: 19, attribution: CREDIT }).addTo(map);
  map.attributionControl.setPrefix(false);
  return { L, map };
}

/** The pin stays in the middle and the map moves under it, which works by thumb, mouse and arrow keys alike. */
export function PinMap({ start, focus, label, onMove }: { start: Point; /** Set to jump there, for example to the phone's own position. */ focus: Point | null; label: string; onMove: (p: Point) => void }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<LeafletMap | null>(null), tell = useRef(onMove), first = useRef(start);
  useEffect(() => { tell.current = onMove; }, [onMove]);
  useEffect(() => {
    let gone = false;
    void draw(box.current!, first.current, 14).then(({ map: m }) => {
      if (gone) return void m.remove();
      map.current = m;
      m.on("moveend", () => { const c = m.getCenter(); tell.current({ lat: Number(c.lat.toFixed(6)), lng: Number(c.lng.toFixed(6)) }); });
    });
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => { if (focus) map.current?.setView([focus.lat, focus.lng], 17); }, [focus]);
  return <div className="map h-72"><div ref={box} role="application" aria-label={label} className="size-full" /><MapPin size={40} strokeWidth={2} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-[1000] -translate-x-1/2 -translate-y-full fill-[var(--shop,var(--color-brand))] text-white drop-shadow" /></div>;
}

/** Where the outlet, the customer and the rider are. The view follows only when something new appears. */
export function PlacesMap({ rider, home, outlet, label }: { rider: Point | null; home: Point | null; outlet: Point | null; label: string }) {
  const box = useRef<HTMLDivElement>(null), parts = useRef<{ L: typeof import("leaflet"); map: LeafletMap; marks: LayerGroup } | null>(null), seen = useRef(0);
  const places = JSON.stringify([outlet, home, rider]);
  useEffect(() => {
    let gone = false;
    const show = () => {
      const p = parts.current; if (!p) return;
      const [o, h, r] = JSON.parse(places) as (Point | null)[];
      p.marks.clearLayers();
      const dot = (at: Point | null | undefined, size: number, kind = "") => { if (at) p.L.marker([at.lat, at.lng], { interactive: false, keyboard: false, icon: p.L.divIcon({ className: `map-dot ${kind}`, iconSize: [size, size] }) }).addTo(p.marks); };
      dot(o, 14); dot(h, 18); dot(r, 26, "rider");
      const all = [o, h, r].filter((x): x is Point => !!x);
      if (all.length !== seen.current) { seen.current = all.length; p.map.fitBounds(p.L.latLngBounds(all.map((x) => [x.lat, x.lng])), { padding: [36, 36], maxZoom: 16 }); }
    };
    if (parts.current) show();
    else { const at = (JSON.parse(places) as (Point | null)[]).find(Boolean); if (at) void draw(box.current!, at, 14).then(({ L, map }) => { if (gone || parts.current) return void map.remove(); parts.current = { L, map, marks: L.layerGroup().addTo(map) }; show(); }); }
    return () => { gone = true; };
  }, [places]);
  useEffect(() => () => { parts.current?.map.remove(); parts.current = null; seen.current = 0; }, []);
  return <div className="map no-print h-72"><div ref={box} role="img" aria-label={label} className="size-full" /></div>;
}
