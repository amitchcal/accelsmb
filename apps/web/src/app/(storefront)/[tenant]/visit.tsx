"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
/** Tells the server that a page was opened, once for each page in a browser tab. Most robots never run this, so they are not counted. */
export function Visit({ siteId }: { siteId: string }) {
  const path = usePathname();
  useEffect(() => {
    const key = `seen:${path}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* storage is off: count it anyway */ }
    void fetch(`/api/v1/site/${siteId}/visit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path, from: document.referrer.slice(0, 300) }) }).catch(() => {});
  }, [path, siteId]);
  return null;
}
