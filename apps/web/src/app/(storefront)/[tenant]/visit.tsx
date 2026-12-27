"use client";
import { useEffect } from "react";
import { api } from "./kit";
/** Tells the shop once per visit which kind of place the visitor came from. Nothing about the person is sent. */
export function Visit({ siteId }: { siteId: string }) {
  useEffect(() => {
    try { if (sessionStorage.getItem("seen")) return; sessionStorage.setItem("seen", "1"); } catch { return; }
    const q = new URLSearchParams(location.search);
    let ref = ""; try { const u = new URL(document.referrer); ref = u.origin + (/(^|\.)google\./.test(u.hostname) && u.pathname.startsWith("/maps") ? "/maps" : ""); } catch { /* opened directly */ }
    api.visit(siteId, { ref, source: (q.get("utm_source") ?? "").slice(0, 100), medium: (q.get("utm_medium") ?? (q.has("gclid") || q.has("fbclid") && q.get("utm_medium") === "paid" ? "paid" : "")).slice(0, 100) }).catch(() => {});
  }, [siteId]);
  return null;
}
