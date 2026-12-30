import { join } from "node:path";
import { migrate, openDb, seedSample, seedShowcase, type Db } from "@accelsmb/db";

const holder = globalThis as unknown as { __accelsmbDb?: Promise<Db> };

async function open(): Promise<Db> {
  if (process.env.DATABASE_URL) return openDb({ url: process.env.DATABASE_URL });
  if (process.env.NODE_ENV === "production" && process.env.ACCELSMB_LOCAL !== "1") throw new Error("DATABASE_URL is required in production");
  // Local use: a database in the project's .data folder, created and filled with sample clients on first run.
  const root = join(process.cwd(), "../..");
  const db = await openDb({ dir: process.env.ACCELSMB_DATA_DIR || join(root, ".data/pg") });
  await migrate(db, join(root, "packages/db/migrations"));
  if (await seedSample(db)) await seedShowcase(db);
  return db;
}

export function getDb(): Promise<Db> {
  holder.__accelsmbDb ??= open().catch((e) => { holder.__accelsmbDb = undefined; throw e; });
  return holder.__accelsmbDb;
}
