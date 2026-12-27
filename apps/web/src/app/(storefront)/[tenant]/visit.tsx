"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { api } from "./kit";
/** Tells the shop once per visit which kind of place the visitor came from, and once for each article or area page that it was opened. Nothing about the person is sent. */
export function Visit({ siteId }: { siteId: string }) {
  const path = usePathname();
  useEffect(() => {
    let first = true;
    try {
      if (sessionStorage.getItem(`seen:${path}`)) return;
      first = !sessionStorage.getItem("seen"); sessionStorage.setItem("seen", "1"); sessionStorage.setItem(`seen:${path}`, "1");
    } catch { /* storage is off: the server's own cookie still keeps the first source */ }
    if (!first) { if (/\/(articles|areas)\/./.test(path)) api.visit(siteId, { path, again: true }).catch(() => {}); return; }
    const q = new URLSearchParams(location.search);
    let ref = ""; try { const u = new URL(document.referrer); ref = u.origin + (/(^|\.)google\./.test(u.hostname) && u.pathname.startsWith("/maps") ? "/maps" : ""); } catch { /* opened directly */ }
    api.visit(siteId, { path, ref, source: (q.get("utm_source") ?? "").slice(0, 100), medium: (q.get("utm_medium") ?? (q.has("gclid") || q.has("fbclid") && q.get("utm_medium") === "paid" ? "paid" : "")).slice(0, 100) }).catch(() => {});
  }, [path, siteId]);
  return null;
}
