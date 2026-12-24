import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { assertAuthorized, hasCapability, canAccessTenant } from "../src/lib/rbac.ts";
import { RazorpayAdapter } from "../src/adapters/payments/razorpay.ts";
import { verifyMetaWebhookSignature } from "../src/adapters/channels/whatsapp.ts";

describe("3-Tier RBAC & Tenant Isolation (DFY-02)", () => {
  it("grants full control to agency_admin", () => {
    const admin = { uid: "u1", role: "agency_admin" as const };
    assert.equal(hasCapability(admin, "tenant:crud"), true);
    assert.equal(hasCapability(admin, "api_vault:manage"), true);
    assert.equal(canAccessTenant(admin, "any-tenant"), true);
  });

  it("restricts operator from admin & cross-tenant actions", () => {
    const op = { uid: "u2", role: "operator" as const, tenantId: "tenant-A" };
    assert.equal(hasCapability(op, "order:manage"), true);
    assert.equal(hasCapability(op, "stock:toggle"), true);
    assert.equal(hasCapability(op, "tenant:crud"), false);
    assert.equal(hasCapability(op, "broadcast:send"), false);

    const crossTenant = assertAuthorized(op, "order:manage", "tenant-B");
    assert.equal(crossTenant.ok, false);
    if (!crossTenant.ok) assert.equal(crossTenant.status, 403);
  });

  it("enforces feature flags for delegated_manager", () => {
    const mgr = {
      uid: "u3",
      role: "delegated_manager" as const,
      tenantId: "tenant-A",
      permissions: { can_edit_catalog: true, can_send_broadcast: false },
    };
    assert.equal(hasCapability(mgr, "catalog:edit"), true);
    assert.equal(hasCapability(mgr, "broadcast:send"), false);
  });
});

describe("Webhook HMAC Signature Verification", () => {
  it("verifies Razorpay HMAC-SHA256 webhook signatures", () => {
    const secret = "test-rzp-secret";
    const body = JSON.stringify({ event: "payment_link.paid" });
    const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");
    const rzp = new RazorpayAdapter({ webhookSecret: secret });
    assert.equal(rzp.verifyWebhookSignature(body, sig), true);
    assert.equal(rzp.verifyWebhookSignature(body, "bad-sig"), false);
  });

  it("verifies Meta WhatsApp X-Hub-Signature-256", () => {
    const secret = "test-meta-secret";
    const body = JSON.stringify({ entry: [] });
    const sig = "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");
    assert.equal(verifyMetaWebhookSignature(body, sig, secret), true);
    assert.equal(verifyMetaWebhookSignature(body, "sha256=deadbeef", secret), false);
  });
});
