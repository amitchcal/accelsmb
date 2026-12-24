import pg from "pg";

const { Pool } = pg;

let pool: pg.Pool | null = null;

export function getDbPool(): pg.Pool | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || process.env.ACCELSMB_DEMO_MODE === "true") {
    return null;
  }
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 5, // Keep conservative for db-f1-micro (628.74 MB RAM) trial instance
      idleTimeoutMillis: 30_000,
    });
  }
  return pool;
}
