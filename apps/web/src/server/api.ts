import {
  acceptingSchema, assignSchema, confirmOrderSchema, moveOrderSchema, orderTokenSchema, orderingSchema, outletSchema, paidSchema, paymentKeysSchema, placeOrderSchema, quoteSchema, riderDeliverSchema, riderPlaceSchema, riderSchema, brandSchema, can, canAccessTenant, catalogItemSchema, chatContactSchema, chatSendSchema, chatSyncSchema, createLeadSchema, faqsSchema, mediaSchema, modeSchema, rateSchema, staffReplySchema, updateLeadSchema, createStaffSchema, createTenantSchema, localeSchema, profileSchema, pushSubscriptionSchema, requestCodeSchema,
  stockSchema, updateCatalogItemSchema, updateStaffSchema, updateTenantSchema, verifyCodeSchema, type Capability, type Principal,
} from "@accelsmb/core";
import type { z } from "zod";
import { COOKIE, SESSION_DAYS, endSession, principalFor, requestCode, verifyCode } from "./auth";
import { getDb } from "./db";
import { HttpError, forbidden, notFound } from "./errors";
import { pushToUser, subscribe } from "./push";
import { runAudit } from "./audit";
import * as inbox from "./inbox";
import * as orders from "./orders";
import * as outlets from "./outlets";
import { razorpayEvent, savePaymentKeys } from "./payments";
import * as s from "./services";
import * as site from "./site";
import * as hooks from "./webhooks";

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

  route("GET", "/tenants/:tenant/chats", "inbox.use", null, ({ who, params }) => inbox.listChats(who, params.tenant!)),
  route("GET", "/tenants/:tenant/chats/:chat", "inbox.use", null, ({ who, params }) => inbox.getChat(who, params.tenant!, params.chat!)),
  route("POST", "/tenants/:tenant/chats/:chat/messages", "inbox.use", staffReplySchema, ({ who, params, body }) => inbox.reply(who, params.tenant!, params.chat!, body.text)),
  route("PUT", "/tenants/:tenant/chats/:chat/mode", "inbox.use", modeSchema, ({ who, params, body }) => inbox.setMode(who, params.tenant!, params.chat!, body.mode)),
  route("GET", "/tenants/:tenant/leads", "crm.use", null, ({ who, params }) => inbox.listLeads(who, params.tenant!)),
  route("POST", "/tenants/:tenant/leads", "crm.use", createLeadSchema, ({ who, params, body }) => inbox.createLead(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/leads/:lead", "crm.use", null, ({ who, params }) => inbox.getLead(who, params.tenant!, params.lead!)),
  route("PATCH", "/tenants/:tenant/leads/:lead", "crm.use", updateLeadSchema, ({ who, params, body }) => inbox.updateLead(who, params.tenant!, params.lead!, body)),
  route("POST", "/tenants/:tenant/leads/:lead/review", "crm.use", null, ({ who, params }) => inbox.askReview(who, params.tenant!, params.lead!)),
  route("GET", "/tenants/:tenant/feedback", "crm.use", null, ({ who, params }) => inbox.listFeedback(who, params.tenant!)),
  route("POST", "/tenants/:tenant/feedback/:review/close", "crm.use", null, ({ who, params }) => inbox.closeTicket(who, params.tenant!, params.review!)),

  route("PUT", "/tenants/:tenant/brand", "tenants.manage", brandSchema, ({ who, params, body }) => site.saveBrand(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/faqs", "tenants.manage", faqsSchema, ({ who, params, body }) => site.saveFaqs(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/media", "tenants.manage", mediaSchema, ({ who, params, body }) => site.addMedia(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/media/:media/remove", "tenants.manage", null, ({ who, params }) => site.removeMedia(who, params.tenant!, params.media!)),
  route("POST", "/tenants/:tenant/audit", "tenants.manage", null, ({ who, params }) => runAudit(who, params.tenant!)),

  route("GET", "/tenants/:tenant/outlets", "orders.manage", null, ({ who, params }) => outlets.listOutlets(who, params.tenant!)),
  route("POST", "/tenants/:tenant/outlets", "tenants.manage", outletSchema, ({ who, params, body }) => outlets.createOutlet(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/outlets/:outlet", "tenants.manage", outletSchema, ({ who, params, body }) => outlets.updateOutlet(who, params.tenant!, params.outlet!, body)),
  route("PUT", "/tenants/:tenant/outlets/:outlet/accepting", "orders.manage", acceptingSchema, ({ who, params, body }) => outlets.setAccepting(who, params.tenant!, params.outlet!, body.accepting)),
  route("GET", "/tenants/:tenant/outlets/:outlet/catalog", "catalog.view", null, ({ who, params }) => outlets.outletCatalog(who, params.tenant!, params.outlet!)),
  route("PUT", "/tenants/:tenant/outlets/:outlet/stock/:item", "stock.toggle", stockSchema, ({ who, params, body }) => outlets.setOutletStock(who, params.tenant!, params.outlet!, params.item!, body.inStock)),
  route("GET", "/tenants/:tenant/riders", "orders.manage", null, ({ who, params }) => outlets.listRiders(who, params.tenant!)),
  route("POST", "/tenants/:tenant/riders", "orders.manage", riderSchema, ({ who, params, body }) => outlets.createRider(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/riders/:rider", "orders.manage", riderSchema, ({ who, params, body }) => outlets.updateRider(who, params.tenant!, params.rider!, body)),
  route("PUT", "/tenants/:tenant/ordering", "tenants.manage", orderingSchema, ({ who, params, body }) => outlets.saveOrdering(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/payment-keys", "tenants.manage", paymentKeysSchema, ({ who, params, body }) => savePaymentKeys(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/orders", "orders.manage", null, ({ who, params }) => orders.listOrders(who, params.tenant!)),
  route("GET", "/tenants/:tenant/orders/:order", "orders.manage", null, ({ who, params }) => orders.getOrder(who, params.tenant!, params.order!)),
  route("POST", "/tenants/:tenant/orders/:order/move", "orders.manage", moveOrderSchema, ({ who, params, body }) => orders.moveOrder(who, params.tenant!, params.order!, body)),
  route("POST", "/tenants/:tenant/orders/:order/assign", "orders.manage", assignSchema, ({ who, params, body }) => orders.assignOrder(who, params.tenant!, params.order!, body)),
  route("GET", "/tenants/:tenant/orders/:order/photo", "orders.manage", null, ({ who, params }) => orders.deliveryPhoto(who, params.tenant!, params.order!)),

  // Open to website visitors. Each checks that the client's site is live and limits how often it can be used.
  route("GET", "/media/:media", "public", null, ({ params }) => site.mediaFile(params.media!)),
  route("POST", "/site/:site/chat/sync", "public", chatSyncSchema, ({ params, body }) => site.visitorChat(params.site!, body.visitor)),
  route("POST", "/site/:site/chat", "public", chatSendSchema, ({ params, body }) => site.visitorSays(params.site!, body.visitor, body.text)),
  route("POST", "/site/:site/chat/contact", "public", chatContactSchema, ({ params, body }) => site.visitorPhone(params.site!, body)),
  route("POST", "/site/:site/rate", "public", rateSchema, ({ params, body }) => site.rate(params.site!, body)),

  route("POST", "/site/:site/quote", "public", quoteSchema, ({ params, body }) => orders.quote(params.site!, body)),
  route("POST", "/site/:site/orders", "public", placeOrderSchema, ({ params, body }) => orders.placeOrder(params.site!, body)),
  route("POST", "/site/:site/orders/track", "public", orderTokenSchema, ({ params, body }) => orders.track(params.site!, body.token)),
  route("POST", "/site/:site/orders/pay", "public", orderTokenSchema, ({ params, body }) => orders.payAgain(params.site!, body.token)),
  route("POST", "/site/:site/orders/paid", "public", paidSchema, ({ params, body }) => orders.orderPaid(params.site!, body.token, body.orderId, body.paymentId, body.signature)),
  route("POST", "/site/:site/orders/practice-pay", "public", orderTokenSchema, ({ params, body }) => orders.practicePay(params.site!, body.token)),
  route("POST", "/site/:site/orders/confirm", "public", confirmOrderSchema, ({ params, body }) => orders.confirmOrder(params.site!, body.token, body.code)),
  route("POST", "/site/:site/orders/cancel", "public", orderTokenSchema, ({ params, body }) => orders.cancelByCustomer(params.site!, body.token)),
  // A rider needs no account: the private link is the key to one delivery.
  route("POST", "/rider/job", "public", orderTokenSchema, ({ body }) => orders.riderJob(body.token)),
  route("POST", "/rider/start", "public", orderTokenSchema, ({ body }) => orders.riderStart(body.token)),
  route("POST", "/rider/place", "public", riderPlaceSchema, ({ body }) => orders.riderPlace(body.token, body.lat, body.lng)),
  route("POST", "/rider/deliver", "public", riderDeliverSchema, ({ body }) => orders.riderDeliver(body)),

  // Called by other systems. Each proves itself with a signature or a shared secret.
  route("GET", "/webhooks/whatsapp", "public", null, async ({ req }) => hooks.whatsappVerify(req)),
  route("POST", "/webhooks/whatsapp", "public", null, ({ req }) => hooks.whatsappEvents(req)),
  route("POST", "/webhooks/voice/bolna", "public", null, ({ req }) => hooks.voiceEvent(req)),
  route("POST", "/webhooks/voice/missed", "public", null, ({ req }) => hooks.missedCallEvent(req)),
  route("POST", "/webhooks/voice/menu", "public", null, ({ req }) => hooks.voiceMenu(req)),
  route("POST", "/webhooks/voice/order", "public", null, ({ req }) => hooks.voiceOrder(req)),
  route("POST", "/webhooks/razorpay/:site", "public", null, ({ req, params }) => razorpayEvent(req, params.site!)),
  route("POST", "/jobs/run", "public", null, ({ req }) => hooks.jobsNow(req)),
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
    if (Number(req.headers.get("content-length") ?? 0) > 12_000_000) throw new HttpError(413, "invalid", "That is too large");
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
