import type { OrderLine } from "./api.ts";
import type { AppointmentStatus, BillPurpose, FileKind, LinkTarget, Medium, ResourceKind, Segment, SequenceStep, CAMPAIGN_TEMPLATES } from "./growth.ts";

import type { ContentChannel, ContentKind } from "./content.ts";
export interface SourceLink { id: string; code: string; label: string; medium: Medium; target: LinkTarget; message: string; visits: number; leads: number; isActive: boolean; url: string }
export interface SourceRow { medium: Medium; visits: number; leads: number; customers: number; orders: number; salesPaise: number }
export interface Coupon { id: string; code: string; label: string; kind: "percent" | "flat"; value: number; minOrderPaise: number; maxDiscountPaise: number | null; reason: string; maxUses: number; uses: number; expiresAt: string | null; isActive: boolean; forName: string | null }
export interface RewardSummary { points: number; valuePaise: number; minRedeem: number; referralCode: string; referralUrl: string; referred: number; lines: { points: number; reason: string; at: string }[] }
export interface Campaign { id: string; name: string; template: (typeof CAMPAIGN_TEMPLATES)[number]; preview: string; status: "draft" | "waiting" | "approved" | "sending" | "sent" | "declined" | "cancelled"; sendAt: string; note: string; createdAt: string; approvedBy: string | null; people: number; sent: number; read: number; orders: number; salesPaise: number }
export interface Audience { people: number; costPaise: number }
export interface ChangeRequest { id: string; body: string; hasAudio: boolean; status: "open" | "working" | "done"; answer: string; createdAt: string; updatedAt: string; by: string | null }
export interface AgencyRequest extends ChangeRequest { tenantId: string; tenantName: string }
export interface Sequence { id: string; name: string; steps: SequenceStep[]; isActive: boolean; active: number; finished: number; stopped: number }

export interface Resource { id: string; name: string; kind: ResourceKind; outletId: string; minutes: number; seats: number; advancePaise: number; isActive: boolean }
export interface BookingChoice extends Resource { outletName: string }
export interface Appointment { id: string; resourceId: string; resourceName: string; kind: ResourceKind; service: string; day: string; startsAt: string | null; queueNumber: number | null; party: number; name: string; phone: string; address: string; note: string; status: AppointmentStatus; leadId: string | null; channel: string }
/** What the customer sees on their own booking page. */
export interface BookingView { what: string; withWhom: string; kind: ResourceKind; status: AppointmentStatus; day: string; startsAt: string | null; queueNumber: number | null; ahead: number | null; serving: number | null; party: number; outlet: string; address: string; mapsUrl: string | null; bill: string | null; canCancel: boolean }

export type BillStatus = "draft" | "sent" | "accepted" | "declined" | "paid" | "cancelled";
export type BillLine = Omit<OrderLine, "id">;
export interface Bill { id: string; kind: "estimate" | "invoice"; number: number; purpose: BillPurpose; title: string; lines: BillLine[]; discountPaise: number; totalPaise: number; status: BillStatus; note: string; dueOn: string | null; validUntil: string | null; createdAt: string; paidAt: string | null; paidHow: string | null; leadId: string | null; name: string; phone: string | null; details: { people?: number; day?: string | null; place?: string }; url: string }
export interface BillView extends Pick<Bill, "kind" | "number" | "purpose" | "title" | "lines" | "discountPaise" | "totalPaise" | "status" | "note" | "dueOn" | "validUntil" | "createdAt" | "paidAt" | "name"> { business: { name: string; address: string; phone: string }; canPay: boolean; canAnswer: boolean; invoice: string | null }

export interface Member { id: string; leadId: string; name: string; phone: string | null; plan: string; expiresOn: string; daysLeft: number; lastVisit: string | null; hereToday: boolean }
/** Parts of a customer's record beyond chats, calls and orders. */
export interface LeadExtras {
  medium: Medium | null; link: string | null; email: string | null; guardianPhone: string | null; callConsent: boolean; dnd: boolean; emailBasis: string | null; emailOptedOut: boolean; whatsappConsent: boolean; club: boolean;
  membership: { plan: string; expiresOn: string; daysLeft: number; visits: number } | null;
  progress: { title: string; score: number | null; outOf: number | null; note: string; at: string }[];
  bookings: { id: string; what: string; day: string; startsAt: string | null; status: AppointmentStatus }[];
  bills: { id: string; kind: "estimate" | "invoice"; number: number; title: string; totalPaise: number; status: BillStatus }[];
  files: { id: string; kind: FileKind; status: "new" | "approved" | "refused"; at: string }[];
  nudges: { kind: string; status: "scheduled" | "sent" | "cancelled"; at: string }[];
}
export interface StockLevel { itemId: string; name: string; category: string; quantity: number | null; low: boolean }
export interface StockBatch { id: string; itemId: string; name: string; batch: string; expiresOn: string | null; quantity: number; daysLeft: number | null }
export interface CustomerFile { id: string; kind: FileKind; mime: string; reading: string; status: "new" | "approved" | "refused"; createdAt: string; leadId: string | null; name: string; phone: string | null; orderId: string | null; orderNumber: number | null; opened: boolean }

export interface GoogleReview { id: string; author: string; rating: number; comment: string; reviewedAt: string; reply: string; status: "new" | "drafted" | "queued" | "posted" | "test" | "failed"; error: string | null }
export interface GooglePost { id: string; summary: string; linkTarget: "site" | "order" | "book"; status: "draft" | "queued" | "posted" | "test" | "failed" | "cancelled"; error: string | null; createdAt: string }
/** `ready` means the agency has set up its Google app; `connected` means this client has agreed. */
export interface GoogleView { ready: boolean; connected: boolean; place: string | null; error: string | null; lastSyncAt: string | null; reviews: GoogleReview[]; posts: GooglePost[]; /** Posts are planned and approved in the content calendar instead of here (ORG-12). */ inCalendar: boolean }
export interface Connection { provider: string; externalId: string | null; status: string; error: string | null; lastSyncAt: string | null }

/** `traced` is false for a post without a tagged link: nobody can tell what it brought. */
export interface ContentResult { id: string; title: string; kind: ContentKind; channel: ContentChannel; traced: boolean; visits: number; leads: number; orders: number; salesPaise: number }
export interface ReportData { from: string; to: string; leads: number; chats: number; aiReplies: number; calls: number; recovered: number; orders: number; salesPaise: number; bookings: number; reviews: number; averageRating: number | null; googleReviews: number; aggregatorPaise: number; commissionPercent: number; commissionSavedPaise: number; sources: { medium: Medium; leads: number; salesPaise: number }[]; /** Each article, area page and post, when the client has the content calendar (ORG-09). */ content?: ContentResult[] }
export interface Report { id: string; kind: "weekly" | "monthly"; startsOn: string; data: ReportData; createdAt: string }
export interface EconomicsRow { id: string; name: string; retainerPaise: number; budgetPaise: number; aiPaise: number; tokens: number; whatsappPaise: number; messages: number; voicePaise: number; voiceMinutes: number; costPaise: number; marginPaise: number }
export interface OutletRow { id: string; name: string; orders: number; directPaise: number; appsPaise: number; counterPaise: number; directShare: number | null; acceptSeconds: number; lost: number; complaints: number; averageRating: number | null }
export interface OutletBoard { outlets: OutletRow[]; commissionPercent: number }
export interface DayClose { id: string; day: string; expectedPaise: number; countedPaise: number; note: string; by: string | null }
export interface StaffDay { outletId: string; onDuty: boolean; expectedPaise: number; shifts: { id: string; name: string; startedAt: string; endedAt: string | null }[]; closes: DayClose[] }
export interface CallRequest { id: string; purpose: string; dueAt: string; status: "scheduled" | "calling" | "done" | "blocked" | "failed" | "test"; reason: string | null; leadId: string; name: string; phone: string | null }
export interface Prospect { id: string; name: string; phone: string | null; email: string | null; website: string | null; /** Set once it is a client. */ tenantId: string | null; /** The latest audit, 0 to 100. */ score: number | null; city: string; category: string; stage: "new" | "contacted" | "interested" | "client" | "lost"; notes: string; source: string; createdAt: string }
export interface FoundPlace { id: string; name: string; address: string; phone: string; website: string; mapsUrl: string }

type Call = <T>(method: string, path: string, body?: unknown) => Promise<T>;
type Ok = { ok: true };
type Id = { id: string };
/** Everything the growth tools can be asked, for the website and the phone app alike. */
export const growthCalls = (call: Call) => {
  const t = (id: string, path: string) => `/tenants/${id}${path}`;
  return {
    links: (id: string) => call<SourceLink[]>("GET", t(id, "/links")),
    createLink: (id: string, v: unknown) => call<Id>("POST", t(id, "/links"), v),
    setLink: (id: string, link: string, on: boolean) => call<Ok>("PUT", t(id, `/links/${link}`), { on }),
    sourceReport: (id: string, days = 30) => call<SourceRow[]>("GET", t(id, `/sources?days=${days}`)),
    coupons: (id: string) => call<Coupon[]>("GET", t(id, "/coupons")),
    createCoupon: (id: string, v: unknown) => call<Id>("POST", t(id, "/coupons"), v),
    setCoupon: (id: string, coupon: string, on: boolean) => call<Ok>("PUT", t(id, `/coupons/${coupon}`), { on }),
    rewards: (id: string, lead: string) => call<RewardSummary>("GET", t(id, `/leads/${lead}/rewards`)),
    redeem: (id: string, lead: string, points: number) => call<{ code: string }>("POST", t(id, `/leads/${lead}/redeem`), { points }),
    apologise: (id: string, review: string) => call<{ code: string }>("POST", t(id, `/feedback/${review}/apologise`), {}),
    campaigns: (id: string) => call<Campaign[]>("GET", t(id, "/campaigns")),
    createCampaign: (id: string, v: unknown) => call<Id>("POST", t(id, "/campaigns"), v),
    audience: (id: string, v: Partial<Segment>) => call<Audience>("POST", t(id, "/campaigns/audience"), v),
    decideCampaign: (id: string, campaign: string, approve: boolean, note = "") => call<Ok>("POST", t(id, `/campaigns/${campaign}/decide`), { approve, note }),
    cancelCampaign: (id: string, campaign: string) => call<Ok>("POST", t(id, `/campaigns/${campaign}/cancel`), {}),
    requests: (id: string) => call<ChangeRequest[]>("GET", t(id, "/requests")),
    createRequest: (id: string, v: { body?: string; audio?: string; audioType?: string }) => call<Id>("POST", t(id, "/requests"), v),
    answerRequest: (id: string, request: string, v: { status: ChangeRequest["status"]; answer: string }) => call<Ok>("PUT", t(id, `/requests/${request}`), v),
    allRequests: () => call<AgencyRequest[]>("GET", "/requests"),
    sequences: (id: string) => call<Sequence[]>("GET", t(id, "/sequences")),
    createSequence: (id: string, v: unknown) => call<Id>("POST", t(id, "/sequences"), v),
    setSequence: (id: string, sequence: string, on: boolean) => call<Ok>("PUT", t(id, `/sequences/${sequence}`), { on }),
    enrol: (id: string, sequence: string, v: { leadIds: string[]; basis: string }) => call<{ added: number; skipped: number }>("POST", t(id, `/sequences/${sequence}/people`), v),
    resources: (id: string) => call<Resource[]>("GET", t(id, "/resources")),
    createResource: (id: string, v: unknown) => call<Id>("POST", t(id, "/resources"), v),
    updateResource: (id: string, resource: string, v: unknown) => call<Ok>("PUT", t(id, `/resources/${resource}`), v),
    appointments: (id: string, from: string, days = 1) => call<Appointment[]>("GET", t(id, `/appointments?from=${from}&days=${days}`)),
    freeTimes: (id: string, resource: string, day: string) => call<{ slots: string[]; waiting: number }>("GET", t(id, `/resources/${resource}/slots?day=${day}`)),
    bookFor: (id: string, v: unknown) => call<Id>("POST", t(id, "/appointments"), v),
    moveAppointment: (id: string, appointment: string, to: AppointmentStatus, time?: string) => call<Ok>("POST", t(id, `/appointments/${appointment}/move`), { to, ...(time ? { time } : {}) }),
    bills: (id: string) => call<Bill[]>("GET", t(id, "/bills")),
    createBill: (id: string, v: unknown) => call<Id>("POST", t(id, "/bills"), v),
    billReceived: (id: string, bill: string, how: "cash" | "upi" | "card" | "bank") => call<Ok>("POST", t(id, `/bills/${bill}/paid`), { how }),
    cancelBill: (id: string, bill: string) => call<Ok>("POST", t(id, `/bills/${bill}/cancel`), {}),
    members: (id: string) => call<Member[]>("GET", t(id, "/members")),
    startMembership: (id: string, v: unknown) => call<Id>("POST", t(id, "/members"), v),
    checkIn: (id: string, lead: string) => call<Ok>("POST", t(id, `/leads/${lead}/checkin`), {}),
    addProgress: (id: string, lead: string, v: unknown) => call<{ told: boolean }>("POST", t(id, `/leads/${lead}/progress`), v),
    setGuardian: (id: string, lead: string, phone: string | null) => call<Ok>("PUT", t(id, `/leads/${lead}/guardian`), { phone }),
    setConsent: (id: string, lead: string, v: { callConsent?: boolean; dnd?: boolean; email?: string; emailBasis?: string | null }) => call<Ok>("PUT", t(id, `/leads/${lead}/consent`), v),
    leadExtras: (id: string, lead: string) => call<LeadExtras>("GET", t(id, `/leads/${lead}/extras`)),
    stockLevels: (id: string, outlet: string) => call<{ levels: StockLevel[]; batches: StockBatch[] }>("GET", t(id, `/outlets/${outlet}/batches`)),
    addBatch: (id: string, v: unknown) => call<Id>("POST", t(id, "/batches"), v),
    countBatch: (id: string, batch: string, quantity: number) => call<Ok>("PUT", t(id, `/batches/${batch}`), { quantity }),
    files: (id: string) => call<CustomerFile[]>("GET", t(id, "/files")),
    reviewFile: (id: string, file: string, v: { status: "approved" | "refused"; reading?: string }) => call<Ok>("POST", t(id, `/files/${file}/review`), v),
    sendReport: (id: string, lead: string, data: string) => call<Ok>("POST", t(id, `/leads/${lead}/report`), { data }),
    google: (id: string) => call<GoogleView>("GET", t(id, "/google")),
    googleConnect: (id: string) => call<{ url: string }>("POST", t(id, "/google/connect"), {}),
    googlePlaces: (id: string) => call<{ id: string; name: string }[]>("GET", t(id, "/google/places")),
    setGooglePlace: (id: string, location: string) => call<Ok>("PUT", t(id, "/google/place"), { location }),
    googleReply: (id: string, review: string, reply: string) => call<Ok>("POST", t(id, `/google/reviews/${review}/reply`), { reply }),
    createPost: (id: string, v: { summary: string; linkTarget: string }) => call<Id>("POST", t(id, "/google/posts"), v),
    publishPost: (id: string, post: string, summary?: string) => call<Ok>("POST", t(id, `/google/posts/${post}/publish`), summary ? { summary } : {}),
    pushHours: (id: string) => call<{ sent: boolean }>("POST", t(id, "/google/hours"), {}),
    connections: (id: string) => call<Connection[]>("GET", t(id, "/connections")),
    saveConnection: (id: string, v: unknown) => call<Ok>("POST", t(id, "/connections"), v),
    reports: (id: string) => call<Report[]>("GET", t(id, "/reports")),
    outletBoard: (id: string, days = 30) => call<OutletBoard>("GET", t(id, `/outlet-board?days=${days}`)),
    staffDay: (id: string, outlet?: string) => call<StaffDay>("GET", t(id, `/staff-day${outlet ? `?outlet=${outlet}` : ""}`)),
    clock: (id: string, on: boolean) => call<Ok>("POST", t(id, "/clock"), { on }),
    closeDay: (id: string, v: { countedPaise: number; note?: string; outletId?: string | null }) => call<Ok>("POST", t(id, "/cash-close"), v),
    callRequests: (id: string) => call<CallRequest[]>("GET", t(id, "/call-requests")),
    requestCall: (id: string, v: { leadId: string; purpose: string; dueAt?: string | null }) => call<Id>("POST", t(id, "/call-requests"), v),
    courier: (id: string, order: string) => call<Ok>("POST", t(id, `/orders/${order}/courier`), {}),
    saveGrowth: (id: string, v: unknown) => call<Ok>("PUT", t(id, "/growth"), v),
    economics: () => call<EconomicsRow[]>("GET", "/economics"),
    saveAgency: (v: unknown) => call<Ok>("PUT", "/agency", v),
    prospects: () => call<Prospect[]>("GET", "/prospects"),
    addProspect: (v: unknown) => call<Id>("POST", "/prospects", v),
    updateProspect: (id: string, v: { stage?: Prospect["stage"]; notes?: string }) => call<Ok>("PATCH", `/prospects/${id}`, v),
    importProspects: (csv: string) => call<{ added: number; skipped: number }>("POST", "/prospects/import", { csv }),
    findBusinesses: (query: string) => call<{ ready: boolean; places: FoundPlace[] }>("POST", "/prospects/search", { query }),
    // Open to a client's customers
    siteLead: (site: string, v: unknown) => call<Ok>("POST", `/site/${site}/lead`, v),
    joinClub: (site: string, v: unknown) => call<Ok>("POST", `/site/${site}/club`, v),
    siteSlots: (site: string, resourceId: string, day: string) => call<{ slots: string[]; waiting: number }>("POST", `/site/${site}/slots`, { resourceId, day }),
    siteBook: (site: string, v: unknown) => call<{ token: string; bill: string | null }>("POST", `/site/${site}/book`, v),
    booking: (site: string, token: string) => call<BookingView>("POST", `/site/${site}/booking`, { token }),
    cancelBooking: (site: string, token: string) => call<BookingView>("POST", `/site/${site}/booking/cancel`, { token }),
    enquire: (site: string, v: unknown) => call<{ token: string | null }>("POST", `/site/${site}/enquiry`, v),
    bill: (site: string, token: string) => call<BillView>("POST", `/site/${site}/bill`, { token }),
    answerBill: (site: string, token: string, accept: boolean) => call<BillView>("POST", `/site/${site}/bill/answer`, { token, accept }),
    payBill: (site: string, token: string) => call<import("./api.ts").PayWith>("POST", `/site/${site}/bill/pay`, { token }),
    billPaid: (site: string, v: unknown) => call<BillView>("POST", `/site/${site}/bill/paid`, v),
    practicePayBill: (site: string, token: string) => call<BillView>("POST", `/site/${site}/bill/practice-pay`, { token }),
    sendFile: (site: string, v: unknown) => call<Ok>("POST", `/site/${site}/files`, v),
    unsubscribe: (token: string) => call<Ok>("POST", "/unsubscribe", { token }),
  };
};
