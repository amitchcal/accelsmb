import { NextRequest, NextResponse } from "next/server";
import {
  sendWhatsAppMessage,
  verifyMetaWebhookSignature,
} from "@/adapters/channels/whatsapp";
import { LLMAdapter } from "@/adapters/llm/adapter";
import { createUsageEntry } from "@/core/metering";
import { generateId, getStore } from "@/lib/db/store";

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode");
  const token = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");
  const expected = process.env.META_WA_VERIFY_TOKEN || "accelsmb-verify-demo";

  if (mode === "subscribe" && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Webhook verification failed" }, { status: 403 });
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const appSecret = process.env.META_WA_APP_SECRET;
  if (appSecret) {
    const ok = verifyMetaWebhookSignature(
      rawBody,
      req.headers.get("x-hub-signature-256"),
      appSecret
    );
    if (!ok) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  const body = JSON.parse(rawBody) as {
    entry?: Array<{
      changes?: Array<{
        value?: {
          metadata?: { phone_number_id?: string };
          messages?: Array<{
            id: string;
            from: string;
            type: string;
            text?: { body: string };
            interactive?: { button_reply?: { id: string; title: string } };
          }>;
        };
      }>;
    }>;
  };

  const store = getStore();
  const changeValue = body.entry?.[0]?.changes?.[0]?.value;
  const phoneNumberId = changeValue?.metadata?.phone_number_id;
  const inbound = changeValue?.messages?.[0];
  if (!inbound) {
    return NextResponse.json({ ok: true, skipped: "no_message" });
  }

  const tenant =
    store.tenants.find((t) => t.whatsappPhoneNumberId === phoneNumberId) ??
    store.tenants[0];

  // Handle COD Tap-to-Confirm interactive button reply (FC-05)
  const buttonId = inbound.interactive?.button_reply?.id;
  if (buttonId?.startsWith("confirm_cod:")) {
    const orderId = buttonId.replace("confirm_cod:", "");
    const order = store.orders.find((o) => o.id === orderId && o.tenantId === tenant.id);
    if (order) {
      order.codConfirmed = true;
      order.paymentStatus = "COD_CONFIRMED";
      order.updatedAt = new Date().toISOString();
      return NextResponse.json({ ok: true, action: "cod_confirmed", orderNumber: order.orderNumber });
    }
  }

  const userText = inbound.text?.body ?? inbound.interactive?.button_reply?.title ?? "";
  let lead = store.leads.find(
    (l) => l.tenantId === tenant.id && l.phone.replace(/\D/g, "") === inbound.from.replace(/\D/g, "")
  );
  if (!lead) {
    lead = {
      id: generateId("lead"),
      tenantId: tenant.id,
      name: `WA User ${inbound.from.slice(-4)}`,
      phone: inbound.from,
      source: "whatsapp",
      stage: "new",
      aiSummary: userText.slice(0, 120),
      handoffMode: "ai",
      tags: ["whatsapp"],
      estimatedValueInr: 0,
      dripTouchCount: 0,
      dripPaused: true, // Auto-pause follow-up drip on inbound reply (CRM-02)
      optedOut: false,
      lastInteractionAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    store.leads.unshift(lead);
  } else {
    lead.dripPaused = true;
    lead.lastInteractionAt = new Date().toISOString();
  }

  store.messages.push({
    id: generateId("msg"),
    tenantId: tenant.id,
    leadId: lead.id,
    channel: "whatsapp",
    direction: "inbound",
    senderType: "customer",
    body: userText,
    createdAt: new Date().toISOString(),
  });

  if (lead.handoffMode === "human") {
    return NextResponse.json({ ok: true, handoffMode: "human", aiSkipped: true });
  }

  const catalogSnippet = store.catalog
    .filter((c) => c.tenantId === tenant.id && c.isActive)
    .slice(0, 6)
    .map((c) => `${c.name}: ₹${c.priceInr}`)
    .join(", ");

  const llm = new LLMAdapter();
  const reply = await llm.generate({
    tenantId: tenant.id,
    messages: [
      { role: "system", content: `You are the AI assistant for ${tenant.name}. Hours: ${tenant.profile.hours}.` },
      { role: "user", content: userText },
    ],
    ragContext: [`Menu & Prices: ${catalogSnippet}`],
  });

  store.usageLedger.push(
    createUsageEntry({ id: generateId("u"), tenantId: tenant.id, metricType: "llm_in_tok", quantity: reply.inputTokens }),
    createUsageEntry({ id: generateId("u"), tenantId: tenant.id, metricType: "llm_out_tok", quantity: reply.outputTokens }),
    createUsageEntry({ id: generateId("u"), tenantId: tenant.id, metricType: "wa_service", quantity: 1 })
  );

  await sendWhatsAppMessage({
    phoneNumberId: tenant.whatsappPhoneNumberId,
    to: inbound.from,
    body: reply.text,
  });

  store.messages.push({
    id: generateId("msg"),
    tenantId: tenant.id,
    leadId: lead.id,
    channel: "whatsapp",
    direction: "outbound",
    senderType: "ai",
    body: reply.text,
    detectedLanguage: reply.detectedLocale,
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, reply });
}
