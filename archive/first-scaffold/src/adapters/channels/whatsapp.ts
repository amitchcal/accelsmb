import crypto from "node:crypto";

const PROMO_KEYWORDS = [
  "discount",
  "off",
  "% off",
  "coupon",
  "offer",
  "sale",
  "festival",
  "cashback",
  "free gift",
  "buy 1 get 1",
];

/**
 * Meta WhatsApp Cloud API India rate trap check:
 * Adding any promotional phrase inside a Utility template causes Meta to reclassify
 * it to Marketing (₹0.8631 vs ₹0.1150 ex-GST, ~7.5x cost).
 */
export function classifyTemplateRisk(
  intendedCategory: "utility" | "marketing",
  templateBody: string
): { safe: boolean; warnings: string[] } {
  const warnings: string[] = [];
  if (intendedCategory === "utility") {
    const lower = templateBody.toLowerCase();
    const hits = PROMO_KEYWORDS.filter((kw) => lower.includes(kw));
    if (hits.length > 0) {
      warnings.push(
        `Utility template contains promotional terms (${hits.join(", ")}). Meta may reclassify to Marketing rate (₹0.8631 vs ₹0.1150, ~7.5x higher).`
      );
      return { safe: false, warnings };
    }
  }
  return { safe: true, warnings };
}

export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!signatureHeader || !appSecret) return false;
  const expected =
    "sha256=" +
    crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const sigBuf = Buffer.from(signatureHeader, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export interface WhatsAppTextMessage {
  phoneNumberId?: string;
  to: string;
  body: string;
  buttons?: Array<{ id: string; title: string }>;
}

export async function sendWhatsAppMessage(
  msg: WhatsAppTextMessage
): Promise<{ sent: boolean; mode: "live" | "demo"; messageId: string }> {
  const token = process.env.META_WA_ACCESS_TOKEN;
  const phoneId = msg.phoneNumberId || process.env.META_WA_PHONE_NUMBER_ID;

  if (!token || !phoneId) {
    return {
      sent: true,
      mode: "demo",
      messageId: `demo-wa-${Date.now()}`,
    };
  }

  const payload =
    msg.buttons && msg.buttons.length > 0
      ? {
          messaging_product: "whatsapp",
          to: msg.to.replace(/\D/g, ""),
          type: "interactive",
          interactive: {
            type: "button",
            body: { text: msg.body },
            action: {
              buttons: msg.buttons.slice(0, 3).map((b) => ({
                type: "reply",
                reply: { id: b.id, title: b.title.slice(0, 20) },
              })),
            },
          },
        }
      : {
          messaging_product: "whatsapp",
          to: msg.to.replace(/\D/g, ""),
          type: "text",
          text: { body: msg.body },
        };

  const res = await fetch(`https://graph.facebook.com/v22.0/${phoneId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`WhatsApp send failed (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as { messages?: Array<{ id: string }> };
  return {
    sent: true,
    mode: "live",
    messageId: data.messages?.[0]?.id ?? `wa-${Date.now()}`,
  };
}

export function isInrMigrationDeadlineApproaching(now = new Date()): {
  deadline: string;
  daysLeft: number;
  urgent: boolean;
} {
  const deadline = new Date("2026-12-31T23:59:59+05:30");
  const daysLeft = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return { deadline: "2026-12-31", daysLeft, urgent: daysLeft <= 14 };
}
