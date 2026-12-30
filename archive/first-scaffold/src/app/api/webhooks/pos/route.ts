import { NextRequest, NextResponse } from "next/server";
import { normalizePosBill, type PosBillPayload } from "@/adapters/pos/webhook";
import { generateId, getStore } from "@/lib/db/store";

export async function POST(req: NextRequest) {
  const secret = process.env.POS_WEBHOOK_SECRET;
  if (secret && req.headers.get("x-pos-secret") !== secret) {
    return NextResponse.json({ error: "Unauthorized POS webhook" }, { status: 401 });
  }
  const payload = (await req.json()) as PosBillPayload;
  const normalized = normalizePosBill(payload);

  const store = getStore();
  store.leads.unshift({
    id: generateId("lead"),
    tenantId: normalized.tenantId,
    name: normalized.customerName,
    phone: normalized.customerPhone,
    source: "pos",
    sourceTag: normalized.externalRef,
    stage: "won",
    aiSummary: `POS bill synced (${normalized.externalRef}) — ₹${normalized.totalInr}`,
    handoffMode: "ai",
    tags: ["pos_customer"],
    estimatedValueInr: normalized.totalInr,
    dripTouchCount: 0,
    dripPaused: false,
    optedOut: false,
    lastInteractionAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, normalized });
}
