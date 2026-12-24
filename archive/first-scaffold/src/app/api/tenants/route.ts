import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateId, getStore } from "@/lib/db/store";
import { assertAuthorized, resolveRequestClaims } from "@/lib/rbac";

const CreateTenantSchema = z.object({
  name: z.string().min(2),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  vertical: z.enum([
    "food_chain",
    "sweet_shop",
    "gym",
    "salon",
    "restaurant",
    "clinic",
    "edutech",
    "lab",
    "grocery_pharmacy",
  ]),
  customDomain: z.string().optional(),
  city: z.string().default("Kolkata"),
  phone: z.string().min(6),
  monthlyRetainerInr: z.number().nonnegative().default(12000),
});

export async function GET(req: NextRequest) {
  const claims = resolveRequestClaims(req.headers);
  const auth = assertAuthorized(claims, "inbox:read");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const store = getStore();
  const tenants =
    claims?.role === "agency_admin"
      ? store.tenants
      : store.tenants.filter((t) => t.id === claims?.tenantId);

  return NextResponse.json({ tenants });
}

export async function POST(req: NextRequest) {
  const claims = resolveRequestClaims(req.headers);
  const auth = assertAuthorized(claims, "tenant:crud");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = CreateTenantSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const store = getStore();
  if (store.tenants.some((t) => t.slug === parsed.data.slug)) {
    return NextResponse.json({ error: "Tenant slug already exists" }, { status: 409 });
  }

  const tenantId = generateId("tenant");
  const tenant = {
    id: tenantId,
    slug: parsed.data.slug,
    name: parsed.data.name,
    vertical: parsed.data.vertical,
    status: "trial" as const,
    customDomain: parsed.data.customDomain,
    defaultLocale: "en" as const,
    supportedLocales: ["en", "hi", "bn", "hinglish"] as Array<"en" | "hi" | "bn" | "hinglish">,
    profile: {
      legalName: parsed.data.name,
      phone: parsed.data.phone,
      email: `owner@${parsed.data.slug}.in`,
      whatsappNumber: parsed.data.phone,
      address: `${parsed.data.city}, India`,
      city: parsed.data.city,
      state: "West Bengal",
      hours: "Daily 10:00 AM – 10:00 PM IST",
      about: `${parsed.data.name} powered by AccelSMB multi-tenant platform.`,
    },
    brandConfig: {
      primaryColor: "#4e5b92",
      accentColor: "#0d9488",
      tagline: `Direct ordering & instant support — ${parsed.data.name}`,
      currency: "INR" as const,
    },
    featureFlags: {
      ordering_enabled: parsed.data.vertical === "food_chain" || parsed.data.vertical === "grocery_pharmacy",
      voice_ai_enabled: true,
      whatsapp_bot_enabled: true,
      cod_enabled: true,
      cod_wa_confirm_required: true,
      reviews_shield_enabled: true,
      seo_module_enabled: true,
      delegated_permissions: {
        can_edit_catalog: false,
        can_send_broadcast: false,
        can_view_analytics: true,
        can_manage_staff: false,
      },
    },
    secretRefs: {},
    monthlyRetainerInr: parsed.data.monthlyRetainerInr,
    health: { waApi: "ok" as const, webhooks: "ok" as const, quotaPct: 0, leadsToday: 0 },
    createdAt: new Date().toISOString(),
  };

  store.tenants.push(tenant);
  return NextResponse.json({ tenant }, { status: 201 });
}
