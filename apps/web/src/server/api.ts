import {
  addFoundSchema, askSwitchSchema, baselineSchema, detailsSchema, finderSchema, mailboxSchema, organisationSchema, outreachMoveSchema, outreachSchema, prospectAuditSchema, searchCheckSchema, touchSchema, updateOrganisationSchema, visitSchema, warmupSchema,
  applicationSchema, holdingSchema, registrationsSchema, updateApplicationSchema,
  agencySchema, answerRequestSchema, batchSchema, billAnswerSchema, billPaidSchema, billSchema, bookSchema, callRequestSchema, campaignSchema, cashSchema, clubSchema, connectionSchema, consentSchema, couponSchema, decideSchema, enquirySchema, enrolSchema, googlePlaceSchema, googlePostSchema, googleReplySchema, growthSchema, guardianSchema, incomingLeadSchema, linkSchema, membershipSchema, moveAppointmentSchema, onSchema, openReportSchema, progressSchema, prospectCsvSchema, prospectSchema, prospectSearchSchema, publishPostSchema, recountSchema, redeemSchema, reportFileSchema, requestSchema, resourceSchema, reviewFileSchema, segmentSchema, sequenceSchema, slotsSchema, tokenSchema, updateProspectSchema, uploadSchema,
  contentPhotoSchema, contentSchema, contentSettingsSchema, copyContentSchema, dropPhotoSchema, readContentSchema, sharePhotoSchema, decideContentSchema, openContentSchema, postedSchema, updateContentSchema,
  acceptingSchema, assignSchema, confirmOrderSchema, moveOrderSchema, orderTokenSchema, orderingSchema, outletSchema, paidSchema, paymentKeysSchema, placeOrderSchema, quoteSchema, riderDeliverSchema, riderPlaceSchema, riderSchema, brandSchema, can, canAccessTenant, catalogItemSchema, chatContactSchema, chatSendSchema, chatSyncSchema, createLeadSchema, faqsSchema, mediaSchema, modeSchema, rateSchema, staffReplySchema, updateLeadSchema, createStaffSchema, createTenantSchema, localeSchema, profileSchema, pushSubscriptionSchema, requestCodeSchema,
  stockSchema, updateCatalogItemSchema, updateStaffSchema, updateTenantSchema, verifyCodeSchema, type Capability, type Principal,
} from "@accelsmb/core";
import type { z } from "zod";
import { COOKIE, SESSION_DAYS, endSession, principalFor, requestCode, verifyCode } from "./auth";
import { getDb } from "./db";
import { HttpError, forbidden, notFound } from "./errors";
import { pushToUser, subscribe } from "./push";
import { runAudit } from "./audit";
import * as advisor from "./advisor";
import * as agency from "./agency";
import * as batches from "./batches";
import * as bills from "./bills";
import * as bookings from "./bookings";
import * as campaigns from "./campaigns";
import * as content from "./content";
import { contentTopics, copyContent, readContent, saveSettings } from "./content-family";
import { pushContent } from "./posting";
import { searchView } from "./search";
import { publicPhoto } from "./pages";
import * as photos from "./photos";
import * as courier from "./courier";
import * as email from "./email";
import * as files from "./files";
import * as google from "./google";
import * as incoming from "./incoming";
import * as insights from "./insights";
import * as members from "./members";
import * as calls from "./outcalls";
import * as rewards from "./rewards";
import * as sources from "./sources";
import * as inbox from "./inbox";
import * as orders from "./orders";
import * as outlets from "./outlets";
import { razorpayEvent, savePaymentKeys } from "./payments";
import * as s from "./services";
import * as site from "./site";
import { askSwitch, requireSwitch, switchFor, switchesView } from "./switches";
import * as reach from "./discovery";
import * as orgs from "./organisations";
import * as outreach from "./outreach";
import * as growth from "./before-after";
import { auditProspect, listProspectAudits } from "./prospect-audit";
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

/** A whole number from the address, kept between two limits. */
const count = (req: Request, name: string, fallback: number, max: number) => Math.min(max, Math.max(1, Math.trunc(Number(new URL(req.url).searchParams.get(name))) || fallback));
const dayIn = (req: Request, name: string) => { const v = new URL(req.url).searchParams.get(name) ?? ""; if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new HttpError(400, "invalid", "Choose a day"); return v; };
const uuidIn = (req: Request, name: string) => { const v = new URL(req.url).searchParams.get(name); if (v && !UUID.test(v)) throw notFound(); return v; };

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
  route("PUT", "/tenants/:tenant/profile", "tenants.manage", profileSchema, ({ who, params, body }) => s.saveProfile(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/switches", "profile.edit", null, ({ who, params }) => switchesView(who, params.tenant!)),
  route("POST", "/tenants/:tenant/switches/ask", "profile.edit", askSwitchSchema, ({ who, params, body }) => askSwitch(who, params.tenant!, body.key)),
  route("PUT", "/tenants/:tenant/details", "profile.edit", detailsSchema, ({ who, params, body }) => s.saveDetails(who, params.tenant!, body)),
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

  route("GET", "/tenants/:tenant/links", "campaigns.approve", null, ({ who, params }) => sources.listLinks(who, params.tenant!)),
  route("POST", "/tenants/:tenant/links", "broadcast.send", linkSchema, ({ who, params, body }) => sources.createLink(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/links/:link", "broadcast.send", onSchema, ({ who, params, body }) => sources.setLink(who, params.tenant!, params.link!, body.on)),
  route("GET", "/tenants/:tenant/links/:link/qr", "campaigns.approve", null, ({ who, params }) => sources.linkQr(who, params.tenant!, params.link!)),
  route("GET", "/tenants/:tenant/sources", "reports.view", null, ({ who, params, req }) => sources.sourceReport(who, params.tenant!, count(req, "days", 30, 366))),
  route("GET", "/tenants/:tenant/coupons", "campaigns.approve", null, ({ who, params }) => rewards.listCoupons(who, params.tenant!)),
  route("POST", "/tenants/:tenant/coupons", "broadcast.send", couponSchema, ({ who, params, body }) => rewards.createCoupon(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/coupons/:coupon", "broadcast.send", onSchema, ({ who, params, body }) => rewards.setCoupon(who, params.tenant!, params.coupon!, body.on)),
  route("GET", "/tenants/:tenant/leads/:lead/rewards", "crm.use", null, ({ who, params }) => rewards.rewardsOf(who, params.tenant!, params.lead!)),
  route("POST", "/tenants/:tenant/leads/:lead/redeem", "crm.use", redeemSchema, ({ who, params, body }) => rewards.redeem(who, params.tenant!, params.lead!, body.points)),
  route("POST", "/tenants/:tenant/feedback/:review/apologise", "crm.use", null, ({ who, params }) => rewards.apologise(who, params.tenant!, params.review!)),
  route("GET", "/tenants/:tenant/campaigns", "campaigns.approve", null, ({ who, params }) => campaigns.listCampaigns(who, params.tenant!)),
  route("POST", "/tenants/:tenant/campaigns", "broadcast.send", campaignSchema, ({ who, params, body }) => campaigns.createCampaign(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/campaigns/audience", "broadcast.send", segmentSchema, ({ who, params, body }) => campaigns.countPeople(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/campaigns/:campaign/decide", "campaigns.approve", decideSchema, ({ who, params, body }) => campaigns.decideCampaign(who, params.tenant!, params.campaign!, body)),
  route("POST", "/tenants/:tenant/campaigns/:campaign/cancel", "broadcast.send", null, ({ who, params }) => campaigns.cancelCampaign(who, params.tenant!, params.campaign!)),
  // Organic content: whoever may prepare offers prepares it, and only the client approves it.
  route("GET", "/content", "tenants.manage", null, ({ who }) => content.allContent(who)),
  route("GET", "/tenants/:tenant/content", "campaigns.approve", null, ({ who, params }) => content.contentView(who, params.tenant!)),
  route("POST", "/tenants/:tenant/content", "content.prepare", contentSchema, ({ who, params, body }) => content.addContent(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/content/decide", "campaigns.approve", decideContentSchema, ({ who, params, body }) => content.decideContent(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/content/photos", "campaigns.approve", sharePhotoSchema, ({ who, params, body }) => photos.sharePhoto(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/content/photos/:photo", "campaigns.approve", null, ({ who, params }) => photos.sharedPhoto(who, params.tenant!, params.photo!)),
  route("POST", "/tenants/:tenant/content/photos/:photo/remove", "campaigns.approve", null, ({ who, params }) => photos.removePhoto(who, params.tenant!, params.photo!)),
  route("PUT", "/tenants/:tenant/content/settings", "tenants.manage", contentSettingsSchema, ({ who, params, body }) => saveSettings(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/content/topics", "content.prepare", null, ({ who, params }) => contentTopics(who, params.tenant!)),
  route("GET", "/tenants/:tenant/content/search", "campaigns.approve", null, ({ who, params }) => searchView(who, params.tenant!)),
  route("POST", "/tenants/:tenant/content/:piece/copy", "content.prepare", copyContentSchema, ({ who, params, body }) => copyContent(who, params.tenant!, params.piece!, body)),
  route("POST", "/tenants/:tenant/content/:piece/read", "content.prepare", readContentSchema, ({ who, params, body }) => readContent(who, params.tenant!, params.piece!, body)),
  route("POST", "/tenants/:tenant/content/:piece/push", "content.prepare", null, ({ who, params }) => pushContent(who, params.tenant!, params.piece!)),
  route("POST", "/tenants/:tenant/content/:piece/link", "content.prepare", null, ({ who, params }) => content.linkContent(who, params.tenant!, params.piece!)),
  route("PATCH", "/tenants/:tenant/content/:piece", "content.prepare", updateContentSchema, ({ who, params, body }) => content.editContent(who, params.tenant!, params.piece!, body)),
  route("POST", "/tenants/:tenant/content/:piece/write", "content.prepare", null, ({ who, params }) => content.writeContent(who, params.tenant!, params.piece!)),
  route("GET", "/tenants/:tenant/content/:piece/photo", "campaigns.approve", null, ({ who, params, req }) => content.photoFile(who, params.tenant!, params.piece!, new URL(req.url).searchParams.has("download"), new URL(req.url).searchParams.get("photo"))),
  route("PUT", "/tenants/:tenant/content/:piece/photo", "content.prepare", contentPhotoSchema, ({ who, params, body }) => content.setPhoto(who, params.tenant!, params.piece!, body)),
  route("POST", "/tenants/:tenant/content/:piece/photo/remove", "content.prepare", dropPhotoSchema, ({ who, params, body }) => content.setPhoto(who, params.tenant!, params.piece!, null, body.photoId)),
  route("POST", "/tenants/:tenant/content/:piece/send", "content.prepare", null, ({ who, params }) => content.sendContent(who, params.tenant!, params.piece!)),
  route("POST", "/tenants/:tenant/content/:piece/open", "campaigns.approve", openContentSchema, ({ who, params, body }) => content.openContent(who, params.tenant!, params.piece!, body.version)),
  route("POST", "/tenants/:tenant/content/:piece/cancel", "content.prepare", null, ({ who, params }) => content.cancelContent(who, params.tenant!, params.piece!)),
  route("POST", "/tenants/:tenant/content/:piece/publish", "content.prepare", null, ({ who, params }) => content.publishContent(who, params.tenant!, params.piece!)),
  route("POST", "/tenants/:tenant/content/:piece/take-down", "content.prepare", null, ({ who, params }) => content.takeDownContent(who, params.tenant!, params.piece!)),
  route("POST", "/tenants/:tenant/content/:piece/posted", "campaigns.approve", postedSchema, ({ who, params, body }) => content.markPosted(who, params.tenant!, params.piece!, body.url)),
  route("GET", "/tenants/:tenant/requests", "support.use", null, ({ who, params }) => campaigns.listRequests(who, params.tenant!)),
  route("POST", "/tenants/:tenant/requests", "support.use", requestSchema, ({ who, params, body }) => campaigns.createRequest(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/requests/:request", "tenants.manage", answerRequestSchema, ({ who, params, body }) => campaigns.answerRequest(who, params.tenant!, params.request!, body)),
  route("GET", "/tenants/:tenant/requests/:request/audio", "support.use", null, ({ who, params }) => campaigns.requestAudio(who, params.tenant!, params.request!)),
  route("GET", "/requests", "tenants.manage", null, ({ who }) => campaigns.allRequests(who)),
  route("GET", "/tenants/:tenant/sequences", "campaigns.approve", null, ({ who, params }) => email.listSequences(who, params.tenant!)),
  route("POST", "/tenants/:tenant/sequences", "broadcast.send", sequenceSchema, ({ who, params, body }) => email.createSequence(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/sequences/:sequence", "broadcast.send", onSchema, ({ who, params, body }) => email.setSequence(who, params.tenant!, params.sequence!, body.on)),
  route("POST", "/tenants/:tenant/sequences/:sequence/people", "broadcast.send", enrolSchema, ({ who, params, body }) => email.enrol(who, params.tenant!, params.sequence!, body)),

  route("GET", "/tenants/:tenant/resources", "bookings.manage", null, ({ who, params }) => bookings.listResources(who, params.tenant!)),
  route("POST", "/tenants/:tenant/resources", "bookings.manage", resourceSchema, ({ who, params, body }) => bookings.createResource(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/resources/:resource", "bookings.manage", resourceSchema, ({ who, params, body }) => bookings.updateResource(who, params.tenant!, params.resource!, body)),
  route("GET", "/tenants/:tenant/resources/:resource/slots", "bookings.manage", null, ({ params, req }) => bookings.slots(params.tenant!, params.resource!, dayIn(req, "day"))),
  route("GET", "/tenants/:tenant/appointments", "bookings.manage", null, ({ who, params, req }) => bookings.listAppointments(who, params.tenant!, dayIn(req, "from"), count(req, "days", 1, 31))),
  route("POST", "/tenants/:tenant/appointments", "bookings.manage", bookSchema, ({ who, params, body }) => bookings.bookForCustomer(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/appointments/:appointment/move", "bookings.manage", moveAppointmentSchema, ({ who, params, body }) => bookings.moveAppointment(who, params.tenant!, params.appointment!, body)),
  route("GET", "/tenants/:tenant/bills", "bills.manage", null, ({ who, params }) => bills.listBills(who, params.tenant!)),
  route("POST", "/tenants/:tenant/bills", "bills.manage", billSchema, ({ who, params, body }) => bills.createBill(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/bills/:bill/paid", "bills.manage", billPaidSchema, ({ who, params, body }) => bills.markPaid(who, params.tenant!, params.bill!, body.how)),
  route("POST", "/tenants/:tenant/bills/:bill/cancel", "bills.manage", null, ({ who, params }) => bills.cancelBill(who, params.tenant!, params.bill!)),
  route("GET", "/tenants/:tenant/holdings", "holdings.use", null, ({ who, params }) => advisor.listHoldings(who, params.tenant!)),
  route("POST", "/tenants/:tenant/holdings", "holdings.use", holdingSchema, ({ who, params, body }) => advisor.addHolding(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/holdings/:holding", "holdings.use", holdingSchema, ({ who, params, body }) => advisor.saveHolding(who, params.tenant!, params.holding!, body)),
  route("POST", "/tenants/:tenant/holdings/:holding/close", "holdings.use", null, ({ who, params }) => advisor.closeHolding(who, params.tenant!, params.holding!)),
  route("POST", "/tenants/:tenant/holdings/:holding/done", "holdings.use", null, ({ who, params }) => advisor.dueDone(who, params.tenant!, params.holding!)),
  route("GET", "/tenants/:tenant/applications", "crm.use", null, ({ who, params }) => advisor.listApplications(who, params.tenant!)),
  route("POST", "/tenants/:tenant/applications", "crm.use", applicationSchema, ({ who, params, body }) => advisor.addApplication(who, params.tenant!, body)),
  route("PATCH", "/tenants/:tenant/applications/:application", "crm.use", updateApplicationSchema, ({ who, params, body }) => advisor.updateApplication(who, params.tenant!, params.application!, body)),
  route("GET", "/tenants/:tenant/registrations", "profile.view", null, ({ who, params }) => advisor.getRegistrations(who, params.tenant!)),
  route("PUT", "/tenants/:tenant/registrations", "profile.edit", registrationsSchema, ({ who, params, body }) => advisor.saveRegistrations(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/members", "crm.use", null, ({ who, params }) => members.listMembers(who, params.tenant!)),
  route("POST", "/tenants/:tenant/members", "bills.manage", membershipSchema, ({ who, params, body }) => bills.startMembership(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/leads/:lead/checkin", "crm.use", null, ({ who, params }) => members.checkIn(who, params.tenant!, params.lead!)),
  route("POST", "/tenants/:tenant/leads/:lead/progress", "crm.use", progressSchema, ({ who, params, body }) => members.addProgress(who, params.tenant!, params.lead!, body)),
  route("PUT", "/tenants/:tenant/leads/:lead/guardian", "crm.use", guardianSchema, ({ who, params, body }) => members.setGuardian(who, params.tenant!, params.lead!, body.phone)),
  route("PUT", "/tenants/:tenant/leads/:lead/consent", "crm.use", consentSchema, ({ who, params, body }) => members.setConsent(who, params.tenant!, params.lead!, body as never)),
  route("GET", "/tenants/:tenant/leads/:lead/extras", "crm.use", null, ({ who, params }) => members.leadExtras(who, params.tenant!, params.lead!)),
  route("POST", "/tenants/:tenant/leads/:lead/report", "crm.use", reportFileSchema, ({ who, params, body }) => files.sendReport(who, params.tenant!, params.lead!, body.data)),
  route("GET", "/tenants/:tenant/outlets/:outlet/batches", "stock.toggle", null, ({ who, params }) => batches.stockLevels(who, params.tenant!, params.outlet!)),
  route("POST", "/tenants/:tenant/batches", "stock.toggle", batchSchema, ({ who, params, body }) => batches.addBatch(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/batches/:batch", "stock.toggle", recountSchema, ({ who, params, body }) => batches.countBatch(who, params.tenant!, params.batch!, body.quantity)),
  route("GET", "/tenants/:tenant/files", "crm.use", null, ({ who, params }) => files.listFiles(who, params.tenant!)),
  route("GET", "/tenants/:tenant/files/:file", "crm.use", null, ({ who, params }) => files.showFile(who, params.tenant!, params.file!)),
  route("POST", "/tenants/:tenant/files/:file/review", "crm.use", reviewFileSchema, ({ who, params, body }) => files.reviewFile(who, params.tenant!, params.file!, body)),

  route("GET", "/tenants/:tenant/google", "google.use", null, ({ who, params }) => google.googleView(who, params.tenant!)),
  route("POST", "/tenants/:tenant/google/connect", "google.use", null, async ({ who, params }) => google.connectUrl(who, params.tenant!)),
  route("GET", "/google/callback", "google.use", null, ({ who, req }) => google.googleCallback(who, req)),
  route("GET", "/tenants/:tenant/google/places", "google.use", null, ({ who, params }) => google.listPlaces(who, params.tenant!)),
  route("PUT", "/tenants/:tenant/google/place", "google.use", googlePlaceSchema, ({ who, params, body }) => google.setPlace(who, params.tenant!, body.location)),
  route("POST", "/tenants/:tenant/google/reviews/:review/reply", "google.use", googleReplySchema, ({ who, params, body }) => google.sendReply(who, params.tenant!, params.review!, body.reply)),
  route("POST", "/tenants/:tenant/google/posts", "google.use", googlePostSchema, ({ who, params, body }) => google.createPost(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/google/posts/:post/publish", "google.use", publishPostSchema, ({ who, params, body }) => google.publishPost(who, params.tenant!, params.post!, body.summary)),
  route("POST", "/tenants/:tenant/google/hours", "google.use", null, ({ who, params }) => google.pushHours(who, params.tenant!)),
  route("GET", "/tenants/:tenant/connections", "tenants.manage", null, ({ who, params }) => incoming.listConnections(who, params.tenant!)),
  route("POST", "/tenants/:tenant/connections", "tenants.manage", connectionSchema, ({ who, params, body }) => incoming.saveConnection(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/reports", "reports.view", null, ({ who, params }) => insights.listReports(who, params.tenant!)),
  route("GET", "/tenants/:tenant/outlet-board", "reports.view", null, ({ who, params, req }) => insights.outletBoard(who, params.tenant!, count(req, "days", 30, 366))),
  route("GET", "/tenants/:tenant/staff-day", "staffday.use", null, ({ who, params, req }) => insights.staffDay(who, params.tenant!, uuidIn(req, "outlet"))),
  route("POST", "/tenants/:tenant/clock", "staffday.use", onSchema, ({ who, params, body }) => insights.clock(who, params.tenant!, body.on)),
  route("POST", "/tenants/:tenant/cash-close", "staffday.use", cashSchema, ({ who, params, body }) => insights.closeDay(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/call-requests", "crm.use", null, ({ who, params }) => calls.listCalls(who, params.tenant!)),
  route("POST", "/tenants/:tenant/call-requests", "crm.use", callRequestSchema, ({ who, params, body }) => calls.requestCall(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/orders/:order/courier", "orders.manage", null, ({ who, params }) => courier.bookCourier(who, params.tenant!, params.order!)),
  route("GET", "/tenants/:tenant/growth", "tenants.manage", null, ({ who, params }) => agency.getGrowth(who, params.tenant!)),
  route("PUT", "/tenants/:tenant/growth", "tenants.manage", growthSchema, ({ who, params, body }) => agency.saveGrowth(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/discovery", "reports.view", null, ({ who, params }) => reach.discovery(who, params.tenant!)),
  route("POST", "/tenants/:tenant/search-checks", "reports.view", searchCheckSchema, ({ who, params, body }) => reach.addSearchCheck(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/before-after", "reports.view", null, ({ who, params }) => growth.growthView(who, params.tenant!)),
  route("PUT", "/tenants/:tenant/baseline", "reports.view", baselineSchema, ({ who, params, body }) => growth.saveBaseline(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/organisations", "corporate.use", null, ({ who, params }) => orgs.listOrganisations(who, params.tenant!)),
  route("POST", "/tenants/:tenant/organisations", "corporate.use", organisationSchema, ({ who, params, body }) => orgs.addOrganisation(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/organisations/import", "corporate.use", prospectCsvSchema, ({ who, params, body }) => orgs.importOrganisations(who, params.tenant!, body.csv)),
  route("POST", "/tenants/:tenant/organisations/find", "corporate.use", finderSchema, ({ who, params, body }) => orgs.findOrganisations(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/organisations/add-found", "corporate.use", addFoundSchema, ({ who, params, body }) => orgs.addFound(who, params.tenant!, body)),
  route("GET", "/tenants/:tenant/organisations/:organisation", "corporate.use", null, ({ who, params }) => orgs.getOrganisation(who, params.tenant!, params.organisation!)),
  route("PATCH", "/tenants/:tenant/organisations/:organisation", "corporate.use", updateOrganisationSchema, ({ who, params, body }) => orgs.updateOrganisation(who, params.tenant!, params.organisation!, body)),
  route("POST", "/tenants/:tenant/organisations/:organisation/touches", "corporate.use", touchSchema, ({ who, params, body }) => orgs.touch(who, params.tenant!, params.organisation!, body)),
  route("GET", "/tenants/:tenant/outreach", "corporate.use", null, ({ who, params }) => outreach.outreachView(who, params.tenant!)),
  route("POST", "/tenants/:tenant/outreach", "corporate.use", outreachSchema, ({ who, params, body }) => outreach.createOutreach(who, params.tenant!, body)),
  route("PUT", "/tenants/:tenant/outreach/:campaign", "corporate.use", outreachSchema, ({ who, params, body }) => outreach.updateOutreach(who, params.tenant!, params.campaign!, body)),
  route("POST", "/tenants/:tenant/outreach/:campaign/move", "corporate.use", outreachMoveSchema, ({ who, params, body }) => outreach.moveOutreach(who, params.tenant!, params.campaign!, body.to)),
  route("PUT", "/tenants/:tenant/outreach-mailbox", "campaigns.approve", mailboxSchema, ({ who, params, body }) => outreach.saveMailbox(who, params.tenant!, body)),
  route("POST", "/tenants/:tenant/outreach-mailbox/warmup", "campaigns.approve", warmupSchema, ({ who, params, body }) => outreach.warmup(who, params.tenant!, body.step)),
  route("GET", "/prospects/:prospect/audits", "tenants.manage", null, ({ who, params }) => listProspectAudits(who, params.prospect!)),
  route("POST", "/prospects/:prospect/audits", "tenants.manage", prospectAuditSchema, ({ who, params, body }) => auditProspect(who, params.prospect!, body)),
  route("GET", "/economics", "tenants.manage", null, ({ who }) => insights.economics(who)),
  route("PUT", "/agency", "tenants.manage", agencySchema, ({ who, body }) => agency.saveAgency(who, body)),
  route("GET", "/prospects", "tenants.manage", null, ({ who }) => agency.listProspects(who)),
  route("GET", "/prospects/export", "tenants.manage", null, ({ who }) => agency.exportProspects(who)),
  route("POST", "/prospects", "tenants.manage", prospectSchema, ({ who, body }) => agency.addProspect(who, body)),
  route("POST", "/prospects/import", "tenants.manage", prospectCsvSchema, ({ who, body }) => agency.importProspects(who, body.csv)),
  route("POST", "/prospects/search", "tenants.manage", prospectSearchSchema, ({ who, body }) => agency.findBusinesses(who, body.query)),
  route("PATCH", "/prospects/:prospect", "tenants.manage", updateProspectSchema, ({ who, params, body }) => agency.updateProspect(who, params.prospect!, body)),

  route("POST", "/site/:site/visit", "public", visitSchema, ({ params, body, req }) => sources.visit(params.site!, body, req)),
  route("POST", "/site/:site/lead", "public", incomingLeadSchema, ({ params, body, req }) => incoming.formLead(params.site!, body, sources.sourceOf(req))),
  route("POST", "/site/:site/club", "public", clubSchema, ({ params, body, req }) => rewards.joinClub(params.site!, body, sources.sourceOf(req))),
  route("POST", "/site/:site/slots", "public", slotsSchema, ({ params, body }) => bookings.slots(params.site!, body.resourceId, body.day)),
  route("POST", "/site/:site/book", "public", bookSchema, ({ params, body, req }) => bookings.book(params.site!, body, "web", sources.sourceOf(req))),
  route("POST", "/site/:site/booking", "public", tokenSchema, ({ params, body }) => bookings.viewBooking(params.site!, body.token)),
  route("POST", "/site/:site/booking/cancel", "public", tokenSchema, ({ params, body }) => bookings.cancelBooking(params.site!, body.token)),
  route("POST", "/site/:site/enquiry", "public", enquirySchema, ({ params, body, req }) => bills.enquire(params.site!, body, "web", sources.sourceOf(req))),
  route("POST", "/site/:site/bill", "public", tokenSchema, ({ params, body }) => bills.viewBill(params.site!, body.token)),
  route("POST", "/site/:site/bill/answer", "public", billAnswerSchema, ({ params, body }) => bills.answerBill(params.site!, body.token, body.accept)),
  route("POST", "/site/:site/bill/pay", "public", tokenSchema, ({ params, body }) => bills.payBill(params.site!, body.token)),
  route("POST", "/site/:site/bill/paid", "public", paidSchema, ({ params, body }) => bills.billPaid(params.site!, body.token, body.orderId, body.paymentId, body.signature)),
  route("POST", "/site/:site/bill/practice-pay", "public", tokenSchema, ({ params, body }) => bills.practicePayBill(params.site!, body.token)),
  route("POST", "/site/:site/files", "public", uploadSchema, ({ params, body, req }) => files.upload(params.site!, body, sources.sourceOf(req))),
  route("POST", "/site/:site/report", "public", openReportSchema, ({ params, body }) => files.openReport(params.site!, body.token, body.digits)),
  route("POST", "/unsubscribe", "public", tokenSchema, async ({ body }) => { if (!(await outreach.stopByToken(body.token))) await email.unsubscribe(body.token); }),
  // The "Unsubscribe" button that Gmail and others show beside a letter posts here directly.
  route("POST", "/outreach/stop/:token", "public", null, async ({ params }) => { if (!(await outreach.stopByToken(params.token!))) throw notFound(); }),

  // Open to website visitors. Each checks that the client's site is live and limits how often it can be used.
  route("GET", "/content-photos/:photo", "public", null, ({ params, req }) => publicPhoto(params.photo!, req)),
  route("GET", "/media/:media", "public", null, ({ params }) => site.mediaFile(params.media!)),
  route("POST", "/site/:site/chat/sync", "public", chatSyncSchema, ({ params, body }) => site.visitorChat(params.site!, body.visitor)),
  route("POST", "/site/:site/chat", "public", chatSendSchema, ({ params, body }) => site.visitorSays(params.site!, body.visitor, body.text)),
  route("POST", "/site/:site/chat/contact", "public", chatContactSchema, ({ params, body }) => site.visitorPhone(params.site!, body)),
  route("POST", "/site/:site/rate", "public", rateSchema, ({ params, body }) => site.rate(params.site!, body)),

  route("POST", "/site/:site/quote", "public", quoteSchema, ({ params, body }) => orders.quote(params.site!, body)),
  route("POST", "/site/:site/orders", "public", placeOrderSchema, ({ params, body, req }) => orders.placeOrder(params.site!, body, sources.sourceOf(req))),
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
  route("POST", "/webhooks/voice/status", "public", null, ({ req }) => hooks.voiceStatus(req)),
  route("POST", "/webhooks/voice/book", "public", null, ({ req }) => hooks.voiceBook(req)),
  route("GET", "/webhooks/meta", "public", null, async ({ req }) => hooks.whatsappVerify(req)),
  route("POST", "/webhooks/meta", "public", null, ({ req }) => incoming.metaEvents(req)),
  route("POST", "/webhooks/leads/email", "public", null, ({ req }) => incoming.portalEmail(req)),
  route("POST", "/webhooks/resend", "public", null, ({ req }) => email.resendEvent(req)),
  route("POST", "/webhooks/borzo/:site", "public", null, ({ req, params }) => courier.borzoEvent(req, params.site!)),
  route("POST", "/webhooks/till/:site", "public", null, ({ req, params }) => insights.tillSales(req, params.site!)),
  route("POST", "/jobs/run", "public", null, ({ req }) => hooks.jobsNow(req)),
];

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function match(r: Route, parts: string[]): Record<string, string> | null {
  if (r.path.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (const [i, p] of r.path.entries()) {
    if (p.startsWith(":")) { if (!(p === ":token" ? /^[\w-]{16,64}$/ : UUID).test(parts[i]!)) return null; params[p.slice(1)] = parts[i]!; } else if (p !== parts[i]) return null;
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
    // A feature that is off is off here too, not only hidden from the screens. The agency's own settings stay open.
    const needs = r.access === "tenants.manage" ? null : switchFor(r.path);
    if (needs) await requireSwitch((params.tenant ?? params.site)!, needs);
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
