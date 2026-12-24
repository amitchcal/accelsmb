import { NextResponse } from "next/server";
import { isInrMigrationDeadlineApproaching } from "@/adapters/channels/whatsapp";
import { getStore } from "@/lib/db/store";

export async function GET() {
  const store = getStore();
  const inrStatus = isInrMigrationDeadlineApproaching();

  return NextResponse.json({
    ok: true,
    service: "accelsmb",
    mode: process.env.ACCELSMB_DEMO_MODE === "false" ? "live" : "demo",
    tenantsCount: store.tenants.length,
    ordersCount: store.orders.length,
    pendingOutboxEvents: store.orderEvents.filter((e) => !e.publishedToBus).length,
    deadlines: {
      metaWhatsAppInrMigration: inrStatus,
    },
    llmDefaultModel: process.env.LLM_MODEL || "gemini-3.5-flash-lite",
  });
}
