import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateId, getStore } from "@/lib/db/store";

const LeadIngestSchema = z.object({
  tenantId: z.string(),
  name: z.string().min(1),
  phone: z.string().min(6),
  email: z.string().email().optional(),
  source: z.enum(["meta_ads", "ig", "web", "justdial", "indiamart", "qr", "cold"]),
  sourceTag: z.string().optional(),
  summary: z.string().optional(),
  estimatedValueInr: z.number().nonnegative().optional(),
});

export async function POST(req: NextRequest) {
  const parsed = LeadIngestSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const store = getStore();
  const lead = {
    id: generateId("lead"),
    tenantId: parsed.data.tenantId,
    name: parsed.data.name,
    phone: parsed.data.phone,
    email: parsed.data.email,
    source: parsed.data.source,
    sourceTag: parsed.data.sourceTag,
    stage: "new" as const,
    aiSummary: parsed.data.summary || `Auto-captured from ${parsed.data.source}`,
    handoffMode: "ai" as const,
    tags: [parsed.data.source],
    estimatedValueInr: parsed.data.estimatedValueInr ?? 0,
    dripTouchCount: 0,
    dripPaused: false,
    optedOut: false,
    lastInteractionAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  store.leads.unshift(lead);
  return NextResponse.json({ ok: true, lead }, { status: 201 });
}
