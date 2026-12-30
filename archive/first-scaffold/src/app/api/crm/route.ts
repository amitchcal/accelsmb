import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/db/store";
import { assertAuthorized, resolveRequestClaims } from "@/lib/rbac";

const UpdateLeadSchema = z.object({
  leadId: z.string(),
  tenantId: z.string(),
  stage: z.enum(["new", "contacted", "booked", "won", "lost"]).optional(),
  handoffMode: z.enum(["ai", "human"]).optional(),
  dripPaused: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const claims = resolveRequestClaims(req.headers);
  const tenantId = req.nextUrl.searchParams.get("tenantId") ?? claims?.tenantId;
  const auth = assertAuthorized(claims, "crm:manage", tenantId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const store = getStore();
  return NextResponse.json({
    leads: store.leads.filter((l) => !tenantId || l.tenantId === tenantId),
    messages: store.messages.filter((m) => !tenantId || m.tenantId === tenantId),
  });
}

export async function PATCH(req: NextRequest) {
  const parsed = UpdateLeadSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const claims = resolveRequestClaims(req.headers);
  const auth = assertAuthorized(claims, "crm:manage", parsed.data.tenantId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const store = getStore();
  const lead = store.leads.find(
    (l) => l.id === parsed.data.leadId && l.tenantId === parsed.data.tenantId
  );
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }
  if (parsed.data.stage) lead.stage = parsed.data.stage;
  if (parsed.data.handoffMode) {
    lead.handoffMode = parsed.data.handoffMode;
    if (parsed.data.handoffMode === "human") lead.dripPaused = true;
  }
  if (parsed.data.dripPaused !== undefined) lead.dripPaused = parsed.data.dripPaused;
  lead.lastInteractionAt = new Date().toISOString();

  return NextResponse.json({ lead });
}
