/** Local use only: creates the database while the server starts, so the first sign-in does not wait for it. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && !process.env.DATABASE_URL && (process.env.NODE_ENV !== "production" || process.env.ACCELSMB_LOCAL === "1")) {
    if (process.env.NEXT_PHASE === "phase-production-build") return;
    await (await import("./server/db")).getDb();
  }
}
