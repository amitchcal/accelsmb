import { NextRequest, NextResponse } from "next/server";
import { sendWhatsAppMessage } from "@/adapters/channels/whatsapp";
import {
  estimateBolnaCallCostInr,
  shouldTriggerMissedCallRecovery,
  verifyBolnaWebhookSecret,
  type BolnaCallWebhookPayload,
} from "@/adapters/voice/bolna";
import { createUsageEntry } from "@/core/metering";
import { t } from "@/i18n";
import { generateId, getStore } from "@/lib/db/store";

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.BOLNA_WEBHOOK_SECRET;
  if (expectedSecret) {
    const ok = verifyBolnaWebhookSecret(
      req.headers.get("x-bolna-secret"),
      expectedSecret
    );
    if (!ok) {
      return NextResponse.json({ error: "Invalid Bolna webhook secret" }, { status: 401 });
    }
  }

  const payload = (await req.json()) as BolnaCallWebhookPayload;
  const store = getStore();
  const tenant =
    store.tenants.find((tn) => tn.bolnaAgentId === payload.agent_id) ?? store.tenants[0];

  const cost = estimateBolnaCallCostInr(
    payload.duration_seconds ?? 0,
    payload.status,
    "value"
  );

  if (cost.billedMinutes > 0) {
    store.usageLedger.push(
      createUsageEntry({
        id: generateId("u"),
        tenantId: tenant.id,
        metricType: "bolna_min",
        quantity: cost.billedMinutes,
        referenceId: payload.call_id,
      })
    );
  }

  // WISMO lookup (FC-12)
  let wismoOrder = undefined;
  if (payload.extracted_data?.intent === "wismo" && payload.extracted_data.order_number) {
    wismoOrder = store.orders.find(
      (o) =>
        o.tenantId === tenant.id &&
        o.orderNumber.toLowerCase() === payload.extracted_data?.order_number?.toLowerCase()
    );
  }

  // Missed-Call-to-WhatsApp Recovery within 5s (VOC-02)
  let missedCallRecoverySent = false;
  if (shouldTriggerMissedCallRecovery(payload)) {
    await sendWhatsAppMessage({
      phoneNumberId: tenant.whatsappPhoneNumberId,
      to: payload.from_number,
      body: t(tenant.defaultLocale, "missedCallRecovery"),
      buttons: [
        { id: "intent_order", title: "Order Now" },
        { id: "intent_callback", title: "Call Me Back" },
      ],
    });
    missedCallRecoverySent = true;
  }

  store.leads.unshift({
    id: generateId("lead"),
    tenantId: tenant.id,
    name: payload.extracted_data?.customer_name || `Caller ${payload.from_number.slice(-4)}`,
    phone: payload.from_number,
    source: "voice",
    sourceTag: missedCallRecoverySent ? "missed_call" : "bolna_inbound",
    stage: "new",
    aiSummary:
      payload.summary ||
      (missedCallRecoverySent
        ? "Missed call automatically recovered via WhatsApp template."
        : `Voice call (${payload.status}, ${payload.duration_seconds ?? 0}s)`),
    handoffMode: "ai",
    tags: missedCallRecoverySent ? ["missed_call", "voice"] : ["voice"],
    estimatedValueInr: 0,
    dripTouchCount: 0,
    dripPaused: false,
    optedOut: false,
    lastInteractionAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({
    ok: true,
    tenantId: tenant.id,
    billedCost: cost,
    missedCallRecoverySent,
    wismoStatus: wismoOrder?.status,
  });
}
