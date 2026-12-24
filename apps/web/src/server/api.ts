import {
  can, canAccessTenant, catalogItemSchema, createStaffSchema, createTenantSchema, localeSchema, profileSchema, pushSubscriptionSchema, requestCodeSchema,
  stockSchema, updateCatalogItemSchema, updateStaffSchema, updateTenantSchema, verifyCodeSchema, type Capability, type Principal,
} from "@accelsmb/core";
import type { z } from "zod";
import { COOKIE, SESSION_DAYS, endSession, principalFor, requestCode, verifyCode } from "./auth";
import { getDb } from "./db";
import { HttpError, forbidden, notFound } from "./errors";
import { pushToUser, subscribe } from "./push";
import * as s from "./services";

interface Ctx<B> { req: Request; who: Principal; params: Record<string, string>; body: B }
interface Route { method: string; path: string[]; access: "public" | "signed-in" | Capability; body?: z.ZodType; run: (c: Ctx<never>) => Promise<unknown> }

function route<S extends z.ZodType>(method: string, path: string, access: Route["access"], body: S, run: (c: Ctx<z.output<S>>) => Promise<unknown>): Route;
function route(method: string, path: string, access: Route["access"], body: null, run: (c: Ctx<undefined>) => Promise<unknown>): Route;
function route(method: string, path: string, access: Route["access"], body: z.ZodType | null, run: (c: never) => Promise<unknown>): Route {
  return { method, path: path.split("/").filter(Boolean), access, ...(body ? { body } : {}), run: run as Route["run"] };
}
const cookie = (value: string, maxAge: number) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === "production" && process.env.ACCELSMB_LOCAL !== "1" ? "; Secure" : ""}`;
const requester = (req: Request) => (process.env.TRUSTED_IP_HEADER ? req.headers.get(process.env.TRUSTED_IP_HEADER) ?? "" : "").slice(0, 64);
const withCookie = (data: unknown, value: string) => Response.json(data, { headers: { "set-cookie": value } });

/** Every endpoint, with who may use it. A path with :tenant is also checked against the person's own business. */
export const ROUTES: Route[] = [
  route("GET", "/ready", "public", null, async () => { await (await getDb()).system((tx) => tx.query("select 1")); }),
  route("POST", "/auth/code", "public", requestCodeSchema, async ({ req, body }) => { await requestCode(body.phone, requester(req)); }),
  route("POST", "/auth/verify", "public", verifyCodeSchema, async ({ body }) => {
    const token = await verifyCode(body.phone, body.code, body.client);
    const me = await s.me((await principalFor(token))!);
    // The phone app keeps its token in the device's secure storage; the browser never sees one in script.
    return body.client === "mobile" ? { me, token } : withCookie({ me }, cookie(token, SESSION_DAYS * 86400));
  }),
  route("POST", "/auth/logout", "signed-in", null, async ({ who }) => { await endSession(who.sessionId); return withCookie({ ok: true }, cookie("", 0)); }),
  route("GET", "/me", "signed-in", null, ({ who }) => s.me(who)),
  route("PATCH", "/me", "signed-in", localeSchema, ({ who, body }) => s.setLocale(who, body.locale)),
  route("POST", "/push", "signed-in", pushSubscriptionSchema, ({ who, body }) => subscribe(who, body)),
  route("POST", "/push/test", "signed-in", null, async ({ who }) => ({ sent: await pushToUser(who, { title: "AccelSMB", body: "Alerts are working on this device.", url: "/" }) })),
  route("GET", "/home", "catalog.view", null, ({ who }) => s.home(who)),
  route("GET", "/health/tenants", "health.view", null, ({ who }) => s.health(who)),
  route("POST", "/tenants", "tenants.manage", createTenantSchema, ({ who, body }) => s.createTenant(who, body)),
  route("GET", "/tenants/:tenant", "tenants.manage", null, ({ who, params }) => s.getTenant(who, params.tenant!)),
  route("PATCH", "/tenants/:tenant", "tenants.manage", updateTenantSchema, ({ who, params, body }) => s.updateTenant(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/profile", "profile.edit", profileSchema, ({ who, params, body }) => s.saveProfile(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/catalog", "catalog.view", null, ({ who, params }) => s.listCatalog(who, params.tenant!)),
  route("POST", "/tenants/:tenant/catalog", "catalog.edit", catalogItemSchema, ({ who, params, body }) => s.createItem(who, params.tenant!, body)),
  route("PATCH", "/tenants/:tenant/catalog/:item", "catalog.edit", updateCatalogItemSchema, ({ who, params, body }) => s.updateItem(who, params.tenant!, params.item!, body)),
  route("PUT", "/tenants/:tenant/catalog/:item/stock", "stock.toggle", stockSchema, ({ who, params, body }) => s.setStock(who, params.tenant!, params.item!, body.inStock)),
  route("GET", "/tenants/:tenant/staff", "staff.view", null, ({ who, params }) => s.listStaff(who, params.tenant!)),
  route("POST", "/tenants/:tenant/staff", "staff.manage", createStaffSchema, ({ who, params, body }) => s.createStaff(who, params.tenant!, body)),
  route("PATCH", "/tenants/:tenant/staff/:user", "staff.manage", updateStaffSchema, ({ who, params, body }) => s.updateStaff(who, params.tenant!, params.user!, body)),
];

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function match(r: Route, parts: string[]): Record<string, string> | null {
  if (r.path.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (const [i, p] of r.path.entries()) {
    if (p.startsWith(":")) { if (!UUID.test(parts[i]!)) return null; params[p.slice(1)] = parts[i]!; } else if (p !== parts[i]) return null;
  }
  return params;
}

/** Stops another website from using a signed-in browser. Requests carrying a bearer token cannot be forged that way. */
function assertSameSite(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) { if (req.headers.get("sec-fetch-site") === "cross-site") throw forbidden(); return; }
  const allowed = [req.headers.get("host"), process.env.APP_URL && new URL(process.env.APP_URL).host];
  if (!URL.canParse(origin) || !allowed.includes(new URL(origin).host)) throw forbidden();
}

export async function handle(req: Request): Promise<Response> {
  const fail = (e: HttpError) => Response.json({ error: { code: e.code, message: e.message } }, { status: e.status, headers: { "cache-control": "no-store" } });
  try {
    const parts = new URL(req.url).pathname.replace(/^\/api\/v1\//, "").split("/").filter(Boolean);
    const found = ROUTES.map((r) => ({ r, params: match(r, parts) })).find((x) => x.params && x.r.method === req.method);
    if (!found) throw notFound();
    const { r } = found, params = found.params!;
    const bearer = /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
    if (req.method !== "GET" && !bearer) assertSameSite(req);
    let who: Principal | null = null;
    if (r.access !== "public") {
      const fromCookie = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.get("cookie") ?? "")?.[1];
      who = await principalFor(bearer ?? fromCookie);
      if (!who) throw new HttpError(401, "signed_out", "Please sign in again");
      if (r.access !== "signed-in" && !can(who, r.access)) throw forbidden();
      if (params.tenant && !canAccessTenant(who, params.tenant)) throw notFound();
    }
    let body: unknown;
    if (r.body) {
      const parsed = r.body.safeParse(await req.json().catch(() => undefined));
      if (!parsed.success) { const i = parsed.error.issues[0]!; throw new HttpError(400, "invalid", i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message); }
      body = parsed.data;
    }
    const out = await r.run({ req, who, params, body } as never);
    if (out instanceof Response) return out;
    return Response.json(out ?? { ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof HttpError) return fail(e);
    const known = s.explainDbError(e);
    if (known) return fail(known);
    console.error(e);
    return fail(new HttpError(500, "error", "Something went wrong"));
  }
}
