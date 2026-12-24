/** Local use only: creates the database while the server starts, so the first sign-in does not wait for it. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && !process.env.DATABASE_URL && (process.env.NODE_ENV !== "production" || process.env.ACCELSMB_LOCAL === "1")) {
    if (process.env.NEXT_PHASE === "phase-production-build") return;
    await (await import("./server/db")).getDb();
    // On your computer there is no scheduler, so timed work (follow-ups, the 9 PM summary) is checked every half minute here.
    const { runJobs } = await import("./server/jobs");
    setInterval(() => void runJobs().catch((e) => console.error("Timed work failed", e)), 30_000).unref();
  }
}
