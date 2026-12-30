"use client";
import { useState } from "react";
import { customerText } from "@accelsmb/core";
import { api } from "@/components/client";
/** A button, not an automatic action, because mail scanners open every link they see. */
export function StopEmails({ token, business, stopped }: { token: string; business: string; stopped: boolean }) {
  const [state, setState] = useState<"ask" | "busy" | "done" | "failed">(stopped ? "done" : "ask");
  if (state === "done") return <p role="status" className="text-lg">{customerText("en", "unsubscribed")} {business}.</p>;
  return <div className="grid gap-3"><button type="button" className="btn-main justify-self-start" disabled={state === "busy"} onClick={async () => { setState("busy"); try { await api.unsubscribe(token); setState("done"); } catch { setState("failed"); } }}>{customerText("en", "unsubscribe")}</button>{state === "failed" && <p role="alert" className="font-semibold text-bad">{customerText("en", "failed")}</p>}</div>;
}
