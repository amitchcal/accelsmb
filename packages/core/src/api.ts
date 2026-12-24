import type { LeadStage, Locale, ModuleFlags, Role, TenantStatus, Vertical } from "./domain.ts";
import type { QuotaLevel } from "./metering.ts";
import type { Capability, Toggles } from "./rbac.ts";
import type { Brand, BusinessProfile } from "./schemas.ts";

export interface Me { userId: string; name: string; phone: string; role: Role; tenantId: string | null; tenantName: string | null; modules: ModuleFlags | null; locale: Locale; capabilities: Capability[] }
export interface TenantSummary { id: string; slug: string; name: string; vertical: Vertical; status: TenantStatus; customDomain: string | null }
export interface TenantDetail extends TenantSummary { defaultLocale: Locale; modules: ModuleFlags; profile: BusinessProfile; monthlyBudgetPaise: number; retainerPaise: number; brand: Brand; whatsappPhoneNumberId: string | null; voiceAgentId: string | null; voiceNumber: string | null }
export interface TenantHealth extends TenantSummary {
  whatsapp: "connected" | "not_connected" | "error"; lastWebhookAt: string | null; failedWebhooks24h: number;
  leadsToday: number; leads7d: number; spentPaise: number; budgetPaise: number; quotaPercent: number; quotaLevel: QuotaLevel;
}
export interface CatalogItem { id: string; name: string; category: string; description: string; pricePaise: number; isActive: boolean; inStock: boolean }
export interface StaffMember { id: string; name: string; phone: string; role: Role; toggles: Toggles; isActive: boolean; getsBrief: boolean }
export interface AppHome { tenantName: string; leadsToday: number; openOrders: number; outOfStock: number; itemCount: number; waiting: number; tickets: number; brief: { day: string; data: BriefData } | null }

export type MessageStatus = "received" | "queued" | "sending" | "sent" | "delivered" | "read" | "failed" | "test";
export interface ChatSummary { id: string; channel: "whatsapp" | "web"; name: string; phone: string | null; leadId: string | null; mode: "ai" | "human"; needsHuman: boolean; summary: string; unread: number; lastMessageAt: string; preview: string }
export interface ChatMessage { id: string; author: "customer" | "ai" | "staff" | "system"; kind: "text" | "audio" | "template" | "other"; body: string; status: MessageStatus; error: string | null; createdAt: string }
/** `canReply` is false on WhatsApp once 24 hours have passed since the customer last wrote. */
export interface Chat extends ChatSummary { messages: ChatMessage[]; canReply: boolean }
export interface Lead { id: string; name: string; phone: string | null; source: string; stage: LeadStage; optedOut: boolean; createdAt: string; lastInteractionAt: string }
export interface CallRecord { id: string; direction: "inbound" | "outbound"; outcome: "answered" | "missed"; summary: string; transcript: string; durationSeconds: number; recovered: boolean; createdAt: string }
export interface LeadDetail extends Lead { notes: string; chats: ChatSummary[]; calls: CallRecord[]; orders: { id: string; orderNumber: number; status: string; totalPaise: number; createdAt: string }[]; followups: { step: number; dueAt: string; status: "scheduled" | "sent" | "cancelled" }[]; reviews: { id: string; rating: number | null; comment: string; ticket: "open" | "closed" | null; createdAt: string }[] }
export interface Feedback { id: string; rating: number; comment: string; ticket: "open" | "closed" | null; ratedAt: string; leadId: string | null; name: string; phone: string | null }
export interface BriefData { leads: number; chats: number; calls: number; missedCalls: number; recovered: number; orders: number; salesPaise: number; reviews: number; averageRating: number | null; waiting: number; tickets: number }
export interface Faq { question: string; answer: string }
export interface MediaItem { id: string; kind: "hero" | "gallery"; alt: string; width: number; height: number }
export interface AuditFinding { id: string; skill: string; category: string; title: string; status: "fail" | "warn" | "pass" | "not_assessed"; severity: string; detail: string }
export interface AuditResult { url: string; pages: number; scores: { skill: string; score: number | null }[]; assessed: number; total: number; findings: AuditFinding[] }
export interface Audit { id: string; createdAt: string; result: AuditResult }
export interface VisitorChat { messages: ChatMessage[]; mode: "ai" | "human"; needsHuman: boolean; waiting: boolean; hasPhone: boolean }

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
    testPush: () => call<{ sent: number }>("POST", "/push/test", {}),
    subscribePush: (sub: unknown) => call<{ ok: true }>("POST", "/push", sub),
  };
}
export type Api = ReturnType<typeof createApi>;
