import { advisorCalls } from "./advisor.ts";
import type { Feature, LeadStage, Locale, ModuleFlags, Role, TenantStatus, Vertical } from "./domain.ts";
import type { QuotaLevel } from "./metering.ts";
import type { Capability, Toggles } from "./rbac.ts";
import type { Zone } from "./geofence.ts";
import type { Fulfilment, OrderStatus } from "./order-machine.ts";
import { contentCalls } from "./content.ts";
import { growthCalls } from "./growth-api.ts";
import { reachCalls } from "./reach-api.ts";
import type { Figures } from "./reach.ts";
import type { Brand, BusinessProfile, ItemAttributes, OrderingSettings } from "./schemas.ts";

export interface Me { userId: string; name: string; phone: string; role: Role; tenantId: string | null; tenantName: string | null; modules: ModuleFlags | null; features: Feature[]; locale: Locale; capabilities: Capability[]; outletId: string | null; outletName: string | null }
export interface TenantSummary { id: string; slug: string; name: string; vertical: Vertical; status: TenantStatus; customDomain: string | null }
export interface TenantDetail extends TenantSummary { defaultLocale: Locale; /** What works now; what is set is in `switches`. */ modules: ModuleFlags; features: Feature[]; profile: BusinessProfile; monthlyBudgetPaise: number; retainerPaise: number; brand: Brand; whatsappPhoneNumberId: string | null; voiceAgentId: string | null; voiceNumber: string | null }
export interface TenantHealth extends TenantSummary {
  whatsapp: "connected" | "not_connected" | "error"; lastWebhookAt: string | null; failedWebhooks24h: number;
  leadsToday: number; leads7d: number; spentPaise: number; budgetPaise: number; quotaPercent: number; quotaLevel: QuotaLevel;
}
export interface CatalogItem { id: string; name: string; category: string; description: string; pricePaise: number; isActive: boolean; inStock: boolean; attributes: ItemAttributes }
export interface StaffMember { id: string; name: string; phone: string; role: Role; toggles: Toggles; isActive: boolean; getsBrief: boolean; outletId: string | null }
/** `business` is there only for people who may see how the business is doing. */
export interface AppHome {
  tenantName: string; leadsToday: number; openOrders: number; outOfStock: number; itemCount: number; waiting: number; tickets: number; bookingsToday: number; openApplications: number; onDuty: boolean | null;
  business: { today: BriefData; month: Required<Figures>; lastMonth: Figures; before: Figures; offersToApprove: number; followUpsDue: number; /** Policies, instalments and deposits due within seven days, or late. */ duesSoon: number; unpaidBills: number; unpaidPaise: number; atWork: number; brief: { day: string; data: BriefData } | null } | null;
}

export type MessageStatus = "received" | "queued" | "sending" | "sent" | "delivered" | "read" | "failed" | "test";
export interface ChatSummary { id: string; channel: "whatsapp" | "web" | "instagram"; name: string; phone: string | null; leadId: string | null; mode: "ai" | "human"; needsHuman: boolean; summary: string; unread: number; lastMessageAt: string; preview: string }
export interface ChatMessage { id: string; author: "customer" | "ai" | "staff" | "system"; kind: "text" | "audio" | "template" | "image" | "document" | "other"; body: string; status: MessageStatus; error: string | null; createdAt: string; /** A picture or document kept privately. */ fileId?: string | null }
/** `canReply` is false on WhatsApp once 24 hours have passed since the customer last wrote. */
export interface Chat extends ChatSummary { messages: ChatMessage[]; canReply: boolean }
export interface Lead { id: string; name: string; phone: string | null; source: string; stage: LeadStage; optedOut: boolean; createdAt: string; lastInteractionAt: string }
export interface CallRecord { id: string; direction: "inbound" | "outbound"; outcome: "answered" | "missed"; summary: string; transcript: string; durationSeconds: number; recovered: boolean; createdAt: string }
export interface LeadDetail extends Lead { notes: string; chats: ChatSummary[]; calls: CallRecord[]; orders: { id: string; orderNumber: number; status: string; totalPaise: number; createdAt: string }[]; followups: { step: number; dueAt: string; status: "scheduled" | "sent" | "cancelled" }[]; reviews: { id: string; rating: number | null; comment: string; ticket: "open" | "closed" | null; createdAt: string }[] }
export interface Feedback { id: string; rating: number; comment: string; ticket: "open" | "closed" | null; ratedAt: string; leadId: string | null; name: string; phone: string | null; outletName: string | null; orderId: string | null; escalated: boolean; apologyCode: string | null }
export interface BriefData { leads: number; chats: number; calls: number; missedCalls: number; recovered: number; orders: number; salesPaise: number; reviews: number; averageRating: number | null; waiting: number; tickets: number }
export interface Faq { question: string; answer: string }
export interface MediaItem { id: string; kind: "hero" | "gallery"; alt: string; width: number; height: number }
export interface AuditFinding { id: string; skill: string; category: string; title: string; status: "fail" | "warn" | "pass" | "not_assessed"; severity: string; detail: string }
export interface AuditResult { url: string; pages: number; scores: { skill: string; score: number | null }[]; assessed: number; total: number; findings: AuditFinding[] }
export interface Audit { id: string; createdAt: string; result: AuditResult }
export interface VisitorChat { messages: ChatMessage[]; mode: "ai" | "human"; needsHuman: boolean; waiting: boolean; hasPhone: boolean }

export interface Outlet { id: string; code: string; name: string; isHq: boolean; isActive: boolean; accepting: boolean; address: string; phone: string | null; lat: number | null; lng: number | null; radiusKm: number | null; zone: Zone | null; baseFeePaise: number; perKmFeePaise: number }
export interface Rider { id: string; name: string; phone: string; outletId: string | null; isActive: boolean }
export interface OrderLine { id: string; name: string; qty: number; pricePaise: number; /** Which pack size, for items sold in several. */ option?: number }
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export interface OrderSummary { id: string; number: number; status: OrderStatus; version: number; fulfilment: Fulfilment; channel: "pwa" | "whatsapp" | "voice" | "pos"; outletId: string; outletName: string; name: string; items: OrderLine[]; totalPaise: number; paymentMode: "prepaid" | "cod"; paymentStatus: PaymentStatus; refund: "due" | "done" | "failed" | null; createdAt: string; etaAt: string | null; scheduledFor: string | null }
export interface OrderDetail extends OrderSummary {
  phone: string; address: string; place: { lat: number; lng: number } | null; note: string; reason: string | null; subtotalPaise: number; feePaise: number; discountPaise: number; leadId: string | null; fileId: string | null; canCourier: boolean;
  events: { status: string; by: string; at: string }[];
  delivery: { rider: string; phone: string | null; status: "assigned" | "started" | "delivered" | "cancelled"; link: string | null; trackingUrl: string | null; place: { lat: number; lng: number } | null; placeAt: string | null; hasPhoto: boolean } | null;
}
/** Why a basket cannot be ordered as it stands. */
export type QuoteProblem = "closed" | "too_far" | "no_outlet" | "unavailable" | "minimum" | "time";
export interface Quote { problem: QuoteProblem | null; outlet: { id: string; name: string; address: string; phone: string | null } | null; lines: OrderLine[]; unavailable: string[]; subtotalPaise: number; feePaise: number; discountPaise: number; /** null when no code was entered */ couponOk: boolean | null; needsRx: boolean; totalPaise: number; minutes: number; minOrderPaise: number; cod: boolean; prepaid: boolean }
/** What the browser needs to open the payment window. "practice" exists only on a developer's computer. */
export type PayWith = { provider: "razorpay"; keyId: string; orderId: string; amountPaise: number } | { provider: "practice"; amountPaise: number };
/** What the customer sees on their own order page. */
export interface TrackedOrder { number: number; status: OrderStatus; fulfilment: Fulfilment; paymentMode: "prepaid" | "cod"; paymentStatus: PaymentStatus; refund: OrderSummary["refund"]; lines: OrderLine[]; subtotalPaise: number; feePaise: number; discountPaise: number; totalPaise: number; createdAt: string; etaAt: string | null; scheduledFor: string | null; reason: string | null; outlet: { name: string; address: string; phone: string | null; place: { lat: number; lng: number } | null }; address: string; place: { lat: number; lng: number } | null; canCancel: boolean; rider: { name: string; phone: string | null; code: string | null; place: { lat: number; lng: number } | null; trackingUrl: string | null } | null }
export interface RiderJob { business: string; locale: Locale; number: number; status: "assigned" | "started" | "delivered" | "cancelled"; name: string; phone: string; address: string; place: { lat: number; lng: number } | null; note: string; items: { name: string; qty: number }[]; collectPaise: number; outlet: { name: string; address: string; phone: string | null } }

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

/** The one client used by both the website and the phone app. */
export function createApi(opts: { baseUrl: string; token?: () => Promise<string | null>; onUnauthorised?: () => void }) {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await opts.token?.();
    let res: Response;
    try {
      res = await fetch(`${opts.baseUrl}/api/v1${path}`, {
        method,
        headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch { throw new ApiError(0, "offline", "No connection"); }
    const data = (await res.json().catch(() => null)) as { error?: { code: string; message: string } } | null;
    if (!res.ok) {
      if (res.status === 401) opts.onUnauthorised?.();
      throw new ApiError(res.status, data?.error?.code ?? "error", data?.error?.message ?? "Something went wrong");
    }
    return data as T;
  }
  return {
    /** A private picture, fetched with the person's own sign-in. */
    file: async (path: string): Promise<Blob> => {
      const token = await opts.token?.();
      let res: Response;
      try { res = await fetch(`${opts.baseUrl}/api/v1${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }); } catch { throw new ApiError(0, "offline", "No connection"); }
      if (!res.ok) throw new ApiError(res.status, "error", "Something went wrong");
      return res.blob();
    },
    requestCode: (phone: string) => call<{ ok: true }>("POST", "/auth/code", { phone }),
    verifyCode: (phone: string, code: string, client: "web" | "mobile") => call<{ me: Me; token?: string }>("POST", "/auth/verify", { phone, code, client }),
    logout: () => call<{ ok: true }>("POST", "/auth/logout", {}),
    me: () => call<Me>("GET", "/me"),
    setLocale: (locale: Locale) => call<{ ok: true }>("PATCH", "/me", { locale }),
    home: () => call<AppHome>("GET", "/home"),
    health: () => call<TenantHealth[]>("GET", "/health/tenants"),
    createTenant: (input: unknown) => call<{ id: string }>("POST", "/tenants", input),
    updateTenant: (id: string, input: unknown) => call<{ ok: true }>("PATCH", `/tenants/${id}`, input),
    saveProfile: (id: string, input: unknown) => call<{ ok: true }>("PUT", `/tenants/${id}/profile`, input),
    catalog: (id: string) => call<CatalogItem[]>("GET", `/tenants/${id}/catalog`),
    createItem: (id: string, input: unknown) => call<{ id: string }>("POST", `/tenants/${id}/catalog`, input),
    updateItem: (id: string, itemId: string, input: unknown) => call<{ ok: true }>("PATCH", `/tenants/${id}/catalog/${itemId}`, input),
    setStock: (id: string, itemId: string, inStock: boolean) => call<{ ok: true }>("PUT", `/tenants/${id}/catalog/${itemId}/stock`, { inStock }),
    staff: (id: string) => call<StaffMember[]>("GET", `/tenants/${id}/staff`),
    createStaff: (id: string, input: unknown) => call<{ id: string }>("POST", `/tenants/${id}/staff`, input),
    updateStaff: (id: string, userId: string, input: unknown) => call<{ ok: true }>("PATCH", `/tenants/${id}/staff/${userId}`, input),
    chats: (id: string) => call<ChatSummary[]>("GET", `/tenants/${id}/chats`),
    chat: (id: string, chatId: string) => call<Chat>("GET", `/tenants/${id}/chats/${chatId}`),
    reply: (id: string, chatId: string, text: string) => call<Chat>("POST", `/tenants/${id}/chats/${chatId}/messages`, { text }),
    setChatMode: (id: string, chatId: string, mode: "ai" | "human") => call<Chat>("PUT", `/tenants/${id}/chats/${chatId}/mode`, { mode }),
    leads: (id: string) => call<Lead[]>("GET", `/tenants/${id}/leads`),
    lead: (id: string, leadId: string) => call<LeadDetail>("GET", `/tenants/${id}/leads/${leadId}`),
    createLead: (id: string, input: unknown) => call<{ id: string }>("POST", `/tenants/${id}/leads`, input),
    updateLead: (id: string, leadId: string, input: { name?: string; stage?: LeadStage; notes?: string }) => call<{ ok: true }>("PATCH", `/tenants/${id}/leads/${leadId}`, input),
    askReview: (id: string, leadId: string) => call<{ ok: true }>("POST", `/tenants/${id}/leads/${leadId}/review`, {}),
    feedback: (id: string) => call<Feedback[]>("GET", `/tenants/${id}/feedback`),
    closeTicket: (id: string, reviewId: string) => call<{ ok: true }>("POST", `/tenants/${id}/feedback/${reviewId}/close`, {}),
    saveBrand: (id: string, input: unknown) => call<{ ok: true }>("PUT", `/tenants/${id}/brand`, input),
    saveFaqs: (id: string, faqs: Faq[]) => call<{ ok: true }>("PUT", `/tenants/${id}/faqs`, { faqs }),
    addMedia: (id: string, input: unknown) => call<{ id: string }>("POST", `/tenants/${id}/media`, input),
    removeMedia: (id: string, mediaId: string) => call<{ ok: true }>("POST", `/tenants/${id}/media/${mediaId}/remove`, {}),
    runAudit: (id: string) => call<Audit>("POST", `/tenants/${id}/audit`, {}),
    siteChat: (site: string, visitor: string) => call<VisitorChat>("POST", `/site/${site}/chat/sync`, { visitor }),
    siteSend: (site: string, visitor: string, text: string) => call<VisitorChat>("POST", `/site/${site}/chat`, { visitor, text }),
    siteContact: (site: string, input: unknown) => call<VisitorChat>("POST", `/site/${site}/chat/contact`, input),
    rate: (site: string, input: unknown) => call<{ ticket: boolean }>("POST", `/site/${site}/rate`, input),
    outlets: (id: string) => call<Outlet[]>("GET", `/tenants/${id}/outlets`),
    createOutlet: (id: string, input: unknown) => call<{ id: string }>("POST", `/tenants/${id}/outlets`, input),
    updateOutlet: (id: string, outlet: string, input: unknown) => call<{ ok: true }>("PUT", `/tenants/${id}/outlets/${outlet}`, input),
    setAccepting: (id: string, outlet: string, accepting: boolean) => call<{ ok: true }>("PUT", `/tenants/${id}/outlets/${outlet}/accepting`, { accepting }),
    outletCatalog: (id: string, outlet: string) => call<CatalogItem[]>("GET", `/tenants/${id}/outlets/${outlet}/catalog`),
    setOutletStock: (id: string, outlet: string, item: string, inStock: boolean) => call<{ ok: true }>("PUT", `/tenants/${id}/outlets/${outlet}/stock/${item}`, { inStock }),
    riders: (id: string) => call<Rider[]>("GET", `/tenants/${id}/riders`),
    createRider: (id: string, input: unknown) => call<{ id: string }>("POST", `/tenants/${id}/riders`, input),
    updateRider: (id: string, rider: string, input: unknown) => call<{ ok: true }>("PUT", `/tenants/${id}/riders/${rider}`, input),
    orders: (id: string) => call<OrderSummary[]>("GET", `/tenants/${id}/orders`),
    order: (id: string, order: string) => call<OrderDetail>("GET", `/tenants/${id}/orders/${order}`),
    moveOrder: (id: string, order: string, input: { to: OrderStatus; version: number; reason?: string }) => call<OrderDetail>("POST", `/tenants/${id}/orders/${order}/move`, input),
    assignOrder: (id: string, order: string, input: { riderId: string } | { company: string; trackingUrl?: string }) => call<OrderDetail>("POST", `/tenants/${id}/orders/${order}/assign`, input),
    saveOrdering: (id: string, input: OrderingSettings) => call<{ ok: true }>("PUT", `/tenants/${id}/ordering`, input),
    savePaymentKeys: (id: string, input: unknown) => call<{ ok: true }>("PUT", `/tenants/${id}/payment-keys`, input),
    quote: (site: string, input: unknown) => call<Quote>("POST", `/site/${site}/quote`, input),
    placeOrder: (site: string, input: unknown) => call<{ token: string; pay: PayWith | null }>("POST", `/site/${site}/orders`, input),
    track: (site: string, token: string) => call<TrackedOrder>("POST", `/site/${site}/orders/track`, { token }),
    payOrder: (site: string, token: string) => call<PayWith>("POST", `/site/${site}/orders/pay`, { token }),
    orderPaid: (site: string, input: unknown) => call<TrackedOrder>("POST", `/site/${site}/orders/paid`, input),
    practicePay: (site: string, token: string) => call<TrackedOrder>("POST", `/site/${site}/orders/practice-pay`, { token }),
    confirmOrder: (site: string, token: string, code: string) => call<TrackedOrder>("POST", `/site/${site}/orders/confirm`, { token, code }),
    cancelOrder: (site: string, token: string) => call<TrackedOrder>("POST", `/site/${site}/orders/cancel`, { token }),
    riderJob: (token: string) => call<RiderJob>("POST", "/rider/job", { token }),
    riderStart: (token: string) => call<RiderJob>("POST", "/rider/start", { token }),
    riderPlace: (token: string, lat: number, lng: number) => call<{ ok: true }>("POST", "/rider/place", { token, lat, lng }),
    riderDeliver: (input: { token: string; code?: string; photo?: string }) => call<RiderJob>("POST", "/rider/deliver", input),
    testPush: () => call<{ sent: number }>("POST", "/push/test", {}),
    ...growthCalls(call),
    ...advisorCalls(call),
    ...reachCalls(call),
    ...contentCalls(call),
    subscribePush: (sub: unknown) => call<{ ok: true }>("POST", "/push", sub),
  };
}
export type Api = ReturnType<typeof createApi>;
