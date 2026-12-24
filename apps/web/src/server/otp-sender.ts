import { HttpError } from "./errors";

/** Sends a sign-in code. WhatsApp when configured; the terminal on a developer's computer; refuses otherwise. */
export async function sendCode(phone: string, code: string): Promise<void> {
  const { META_GRAPH_VERSION: v, META_WA_PHONE_NUMBER_ID: id, META_WA_ACCESS_TOKEN: token, WA_AUTH_TEMPLATE_NAME: template, WA_AUTH_TEMPLATE_LANGUAGE: language } = process.env;
  if (v && id && token && template) {
    const res = await fetch(`https://graph.facebook.com/${v}/${id}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to: phone.slice(1), type: "template",
        template: { name: template, language: { code: language || "en" }, components: [
          { type: "body", parameters: [{ type: "text", text: code }] },
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
        ] },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("WhatsApp sign-in code was not accepted", res.status);
    return;
  }
  if (process.env.NODE_ENV !== "production" || process.env.ACCELSMB_LOCAL === "1") {
    console.log(`\n  Sign-in code for ${phone}: ${code}\n`);
    return;
  }
  throw new HttpError(503, "sign_in_unavailable", "Sign-in codes are not set up yet");
}
