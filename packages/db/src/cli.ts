import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalisePhone } from "@accelsmb/core";
import { openDb } from "./client.ts";
import { VERIFY_SQL, migrate } from "./migrate.ts";
import { seedSample } from "./seed.ts";
import { seedShowcase } from "./showcase.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const envFile = resolve(root, "apps/web/.env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const url = process.env.DATABASE_URL || undefined;
const command = process.argv[2];
const db = await openDb(url ? { url } : { dir: process.env.ACCELSMB_DATA_DIR || resolve(root, ".data/pg") });
try {
  if (command === "migrate") {
    const done = await migrate(db, resolve(here, "../migrations"));
    console.log(done.length ? `Applied: ${done.join(", ")}` : "Nothing to apply; the database is up to date.");
  } else if (command === "seed") {
    if (url && !process.argv.includes("--yes-sample-data")) throw new Error("DATABASE_URL is set. Sample data is for local use; add --yes-sample-data if you really mean it.");
    const first = await seedSample(db), more = await seedShowcase(db);
    console.log(first || more ? `Sample clients added: ${(first ? 3 : 0) + more}.` : "Nothing to add; the sample clients are here already.");
  } else if (command === "verify") {
    const rows = await db.system((tx) => tx.query<{ name: string; result: string }>(VERIFY_SQL));
    console.table(rows);
    if (rows.some((r) => r.result !== "ok")) process.exitCode = 1;
  } else if (command === "admin") {
    const phone = normalisePhone(process.argv[3] ?? "");
    const name = process.argv[4] ?? "Agency Admin";
    if (!phone) throw new Error('Use: admin "+919800000000" "Full Name"');
    await db.system((tx) => tx.query("insert into tenant_users (name, phone, role) values ($1, $2, 'agency_admin')", [name, phone]));
    console.log("Agency admin added.");
  } else throw new Error("Use: migrate, seed, verify or admin");
} catch (e) { console.error((e as Error).message); process.exitCode = 1; } finally { await db.close(); }
