import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { transitionOrder, OrderTransitionError } from "../src/core/order-machine.ts";
import { resolveNearestServiceableNode, haversineDistanceKm } from "../src/core/geofence.ts";
import { resolveLLMModel } from "../src/adapters/llm/adapter.ts";
import { sendIndiaOtp } from "../src/adapters/auth/otp.ts";
import { estimateBolnaCallCostInr, shouldTriggerMissedCallRecovery } from "../src/adapters/voice/bolna.ts";
import { classifyTemplateRisk } from "../src/adapters/channels/whatsapp.ts";
import { detectLanguage } from "../src/i18n/index.ts";
import type { NodeOutlet, Order } from "../src/lib/types.ts";

const baseOrder: Order = {
  id: "ord-t1",
  orderNumber: "SC-9001",
  tenantId: "tenant-1",
  nodeId: "node-1",
  customerName: "Test User",
  customerPhone: "+919830000001",
  channel: "pwa",
  status: "PLACED",
  paymentMode: "prepaid",
  paymentStatus: "PAID",
  codConfirmed: false,
  items: [{ catalogItemId: "item-1", name: "Biryani", qty: 1, unitPriceInr: 300, lineTotalInr: 300 }],
  subtotalInr: 300,
  deliveryFeeInr: 30,
  discountInr: 0,
  totalInr: 330,
  version: 1,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe("Order State Machine (FC-06)", () => {
  it("transitions PLACED -> ACCEPTED and emits outbox event", () => {
    const res = transitionOrder({
      order: baseOrder,
      toStatus: "ACCEPTED",
      expectedVersion: 1,
      actorId: "mgr-1",
      etaMinutes: 30,
    });
    assert.equal(res.order.status, "ACCEPTED");
    assert.equal(res.order.version, 2);
    assert.equal(res.event.eventType, "order.accepted");
    assert.equal(res.event.publishedToBus, false);
  });

  it("rejects stale version conflicts (optimistic concurrency)", () => {
    assert.throws(
      () =>
        transitionOrder({
          order: baseOrder,
          toStatus: "ACCEPTED",
          expectedVersion: 99,
          actorId: "mgr-1",
        }),
      (err: unknown) => err instanceof OrderTransitionError && err.code === "VERSION_CONFLICT"
    );
  });

  it("blocks COD order accept until WA tap-to-confirm", () => {
    const codOrder: Order = {
      ...baseOrder,
      paymentMode: "cod",
      paymentStatus: "COD_AWAITING_CONFIRM",
      codConfirmed: false,
    };
    assert.throws(
      () =>
        transitionOrder({
          order: codOrder,
          toStatus: "ACCEPTED",
          expectedVersion: 1,
          actorId: "mgr-1",
        }),
      (err: unknown) => err instanceof OrderTransitionError && err.code === "COD_NOT_CONFIRMED"
    );
  });
});

describe("Geofencing & Outlet Resolution (FC-03)", () => {
  const nodes: NodeOutlet[] = [
    {
      id: "node-park",
      tenantId: "t1",
      code: "PKST",
      name: "Park Street",
      isHq: true,
      status: "active",
      address: "Park St",
      phone: "123",
      lat: 22.5535,
      lng: 88.3522,
      deliveryRadiusKm: 5,
      baseDeliveryFeeInr: 30,
      perKmFeeInr: 10,
      hours: "11-11",
    },
  ];

  it("computes haversine distance and assigns nearest node", () => {
    const dist = haversineDistanceKm(22.5535, 88.3522, 22.5501, 88.3526);
    assert.ok(dist < 1);
    const res = resolveNearestServiceableNode(nodes, 22.5501, 88.3526);
    assert.equal(res.serviceable, true);
    assert.equal(res.node?.id, "node-park");
    assert.equal(res.deliveryFeeInr, 30);
  });

  it("blocks out-of-zone locations", () => {
    const res = resolveNearestServiceableNode(nodes, 22.75, 88.55);
    assert.equal(res.serviceable, false);
  });
});

describe("Cost & Compliance Guardrails", () => {
  it("remaps deprecated gemini-2.5-flash to gemini-3.5-flash-lite", () => {
    const res = resolveLLMModel("gemini-2.5-flash");
    assert.equal(res.model, "gemini-3.5-flash-lite");
    assert.ok(res.warnings.length > 0);
  });

  it("warns on gemini-3.8-flash price doubling", () => {
    const res = resolveLLMModel("gemini-3.8-flash");
    assert.ok(res.warnings.some((w) => w.includes("Jan 1, 2027")));
  });

  it("blocks Firebase Phone Auth SMS India trap", async () => {
    await assert.rejects(
      () =>
        sendIndiaOtp({
          tenantId: "t1",
          phoneE164: "+919830011223",
          code: "1234",
          provider: "firebase_sms",
        }),
      /disabled in India/i
    );
  });

  it("calculates Bolna 30s pulse billing and free no-answer calls", () => {
    const free = estimateBolnaCallCostInr(0, "no-answer", "value");
    assert.equal(free.inclGstInr, 0);
    const billed = estimateBolnaCallCostInr(45, "completed", "value");
    assert.equal(billed.billedMinutes, 1);
    assert.ok(billed.exGstInr > 3.5 && billed.exGstInr < 4.0);
    assert.equal(shouldTriggerMissedCallRecovery({ call_id: "1", agent_id: "a", status: "no-answer", from_number: "+91" }), true);
  });

  it("flags promotional words in WhatsApp utility templates", () => {
    const risk = classifyTemplateRisk("utility", "Your order is confirmed! Use coupon 20% off next time.");
    assert.equal(risk.safe, false);
    const ok = classifyTemplateRisk("utility", "Your order #1234 has been dispatched.");
    assert.equal(ok.safe, true);
  });

  it("detects en, hi, bn, and hinglish", () => {
    assert.equal(detectLanguage("আমি বিরিয়ানি চাই"), "bn");
    assert.equal(detectLanguage("मुझे बिरयानी चाहिए"), "hi");
    assert.equal(detectLanguage("bhai kya rate hai biryani ka"), "hinglish");
    assert.equal(detectLanguage("Do you deliver to Park Street?"), "en");
  });
});
