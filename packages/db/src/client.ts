import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Principal } from "@accelsmb/core";

export type Row = Record<string, unknown>;
/** Who is asking. `nodeId` limits someone to one outlet. */
export type Who = Pick<Principal, "role" | "tenantId"> & { nodeId?: string | null };
export interface Tx { query<T = Row>(sql: string, params?: unknown[]): Promise<T[]> }
export interface Db {
  /** As the table owner. Only for migrations, seeding and sign-in, before a user is known. */
  system<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  /** As a signed-in person. Row-level security applies to every statement. */
  as<T>(who: Who, fn: (tx: Tx) => Promise<T>): Promise<T>;
  /** Several statements, no parameters. Migrations only. */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

async function identify(tx: Tx, who: Who) {
  await tx.query("select set_config('app.role', $1, true), set_config('app.tenant_id', $2, true), set_config('app.node_id', $3, true)", [who.role, who.tenantId ?? "", who.nodeId ?? ""]);
  await tx.query("set local role accelsmb_app");
}

export async function openDb(opts: { url?: string; dir?: string } = {}): Promise<Db> {
  if (opts.url) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: opts.url, max: 5 });
    const run = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => {
      const c = await pool.connect();
      const tx: Tx = { query: async (sql, params) => (await c.query(sql, params)).rows };
      let broken = false;
      try {
        await c.query("begin");
        const out = await fn(tx);
        await c.query("commit");
        return out;
      } catch (e) {
        await c.query("rollback").catch(() => { broken = true; });
        throw e;
      } finally { c.release(broken); }
    };
    return {
      system: run,
      as: (who, fn) => run(async (tx) => { await identify(tx, who); return fn(tx); }),
      exec: async (sql) => { await run((tx) => tx.query(sql)); },
      close: () => pool.end(),
    };
  }
  // No DATABASE_URL: a real PostgreSQL that runs inside Node, stored in a folder (or in memory for tests).
  const [{ PGlite }, { vector }] = await Promise.all([import("@electric-sql/pglite"), import("@electric-sql/pglite-pgvector")]);
  if (opts.dir) mkdirSync(resolve(/*turbopackIgnore: true*/ opts.dir), { recursive: true });
  const lite = new PGlite({ ...(opts.dir ? { dataDir: resolve(/*turbopackIgnore: true*/ opts.dir) } : {}), extensions: { vector } });
  await lite.waitReady;
  const run = <T>(fn: (tx: Tx) => Promise<T>) =>
    lite.transaction((t) => fn({ query: async <R>(sql: string, params?: unknown[]) => (await t.query<R>(sql, params)).rows })) as Promise<T>;
  return {
    system: run,
    as: (who, fn) => run(async (tx) => { await identify(tx, who); return fn(tx); }),
    exec: async (sql) => { await lite.transaction(async (t) => { await t.exec(sql); }); },
    close: () => lite.close(),
  };
}
