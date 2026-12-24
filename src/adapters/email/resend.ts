export interface EmailRequest {
  to: string;
  subject: string;
  html: string;
  fromName?: string;
}

export async function sendEmailViaResend(
  req: EmailRequest
): Promise<{ sent: boolean; mode: "live" | "demo"; id: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const fromDomain = process.env.EMAIL_FROM_DOMAIN || "accelsmb.local";
  if (!apiKey) {
    return { sent: true, mode: "demo", id: `demo-email-${Date.now()}` };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `${req.fromName || "AccelSMB"} <noreply@${fromDomain}>`,
      to: [req.to],
      subject: req.subject,
      html: req.html,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend error (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as { id: string };
  return { sent: true, mode: "live", id: data.id };
}
