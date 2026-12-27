import { resolveMx, resolveTxt } from "node:dns/promises";
import { FREE_MAIL, WARM_DAYS, addDays, can, dailyLimit, fillLetter, istDay, istTime, matches, sendingTime, type Criteria, type Organisation, type OutreachCampaign, type OutreachView, type Principal, type mailboxSchema, type outreachSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { as, iso, log, newToken, staffId, tenantOf, type Tenant } from "./common";
import { getDb } from "./db";
import { HttpError, forbidden, notFound } from "./errors";
import { isLocal } from "./llm";
import { stopLetters } from "./organisations";
import { publicHost } from "./safe-fetch";
import { seal, unseal } from "./secrets";
import { appUrl } from "./site-url";
import { linkUrl, shortCode } from "./sources";
import { bot } from "./usage";

type Box = { fromName: string; fromEmail: string; smtpHost: string; smtpPort: number; imapHost: string; username: string; perDay: number; warmFrom: string | null; warmDoneAt: Date | null; firstSentOn: string | null; domain: { spf?: boolean; dmarc?: boolean }; checkedAt: Date | null; problem: string | null };
export interface Letter { from: string; to: string; subject: string; text: string; messageId: string; stop: string }
export interface Heard { from: string; refs: string[]; automatic: boolean; bounce: boolean; first: string }
/** The two outside steps, kept together so that tests can stand in for them. */
export const post = {
  /** The practice copy writes letters down and sends none. */
  live: () => !isLocal(),
  async open(b: Box, password: string): Promise<{ send: (l: Letter) => Promise<void>; close: () => void }> {
    const { default: mailer } = await import("nodemailer");
    // Connects to the checked address itself, so the name cannot lead inside our own network.
    const t = mailer.createTransport({ host: await publicHost(b.smtpHost), port: b.smtpPort, secure: b.smtpPort === 465, requireTLS: true, auth: { user: b.username, pass: password }, tls: { servername: b.smtpHost }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000, disableFileAccess: true, disableUrlAccess: true });
    await t.verify();
    return { send: async (l) => { await t.sendMail({ from: { name: b.fromName, address: b.fromEmail }, to: l.to, subject: l.subject, text: l.text, messageId: l.messageId, headers: { "List-Unsubscribe": `<${l.stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }); }, close: () => t.close() };
  },
  async read(b: Box, password: string, since: Date): Promise<Heard[]> {
    const { ImapFlow } = await import("imapflow");
    const c = new ImapFlow({ host: await publicHost(b.imapHost), port: 993, secure: true, servername: b.imapHost, auth: { user: b.username, pass: password }, logger: false, connectionTimeout: 10_000, socketTimeout: 30_000 });
    c.on("error", () => {});
    await c.connect();
    const out: Heard[] = [];
    try {
      const lock = await c.getMailboxLock("INBOX", { readOnly: true });
      try {
        const ids = ((await c.search({ since }, { uid: true })) || []).slice(-300);
        if (ids.length) for await (const m of c.fetch(ids, { envelope: true, source: { maxLength: 60_000 } }, { uid: true })) out.push(hear(m.envelope?.from?.[0]?.address ?? "", m.source?.toString("utf8") ?? ""));
      } finally { lock.release(); }
    } finally { await c.logout().catch(() => c.close()); }
    return out;
  },
};
/** What one letter in the mailbox means: whose letter it answers, and whether a person or a machine wrote it. */
export function hear(from: string, source: string): Heard {
  const cut = source.search(/\r?\n\r?\n/), head = (cut < 0 ? source : source.slice(0, cut)).replace(/\r?\n[ \t]+/g, " "), body = cut < 0 ? "" : source.slice(cut);
  const field = (n: string) => new RegExp(`^${n}:\\s*(.*)$`, "im").exec(head)?.[1]?.trim() ?? "";
  const bounce = /^(mailer-daemon|postmaster)@/i.test(from) || /multipart\/report/i.test(field("content-type")), auto = field("auto-submitted");
  // A returned letter quotes ours inside its body; an answer names it in its own headers.
  const refs = (`${field("in-reply-to")} ${field("references")} ${bounce ? body : ""}`).match(/<[^<>\s]+@[^<>\s]+>/g) ?? [];
  const text = body.replace(/^[\s\S]*?content-type:\s*text\/plain[\s\S]*?\r?\n\r?\n/i, "");
  return { from: from.toLowerCase(), refs: [...new Set(refs)], automatic: !bounce && ((!!auto && !/^no\b/i.test(auto)) || !!field("x-autoreply")), bounce: bounce && !/^\s*action:\s*delayed/im.test(body), first: text.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith(">") && !l.startsWith("--"))?.slice(0, 80) ?? "" };
}
const NO = /^(no|nope|nahi|nahin|stop|unsubscribe|remove( me| us)?|not interested|no thanks?|no thank you|नहीं|না)[\s.!,]*$/i;

const BOX = `s.from_name as "fromName", s.from_email as "fromEmail", s.smtp_host as "smtpHost", s.smtp_port as "smtpPort", s.imap_host as "imapHost", s.username, s.per_day as "perDay", s.warm_from::text as "warmFrom", s.warm_done_at as "warmDoneAt", s.first_sent_on::text as "firstSentOn", s.domain_ok as domain, s.checked_at as "checkedAt", s.problem`;
const boxOf = async (tx: Tx, id: string) => (await tx.query<Box>(`select ${BOX} from outreach_settings s where s.tenant_id = $1`, [id]))[0] ?? null;
/** The password is read only by the software itself, never for a person's screen. */
const passwordOf = async (id: string): Promise<string | null> => { const [r] = await (await getDb()).system((tx) => tx.query<{ p: string | null }>("select mail_password as p from tenant_secrets where tenant_id = $1", [id])); return r?.p ? unseal(r.p, `${id}:mail`) : null; };
const domainOf = (s: string) => s.split("@").pop()!.toLowerCase();
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const limitOf = (b: Pick<Box, "perDay" | "firstSentOn">, today: string) => dailyLimit(b.perDay, b.firstSentOn ? days(b.firstSentOn, today) : null);
const TODAY = "(created_at at time zone 'Asia/Kolkata')::date = $2::date and status <> 'failed'";

export const outreachView = async (who: Principal, id: string): Promise<OutreachView> => {
  const [has] = await (await getDb()).system((tx) => tx.query<{ ok: boolean }>("select mail_password is not null as ok from tenant_secrets where tenant_id = $1", [id]));
  return as(who, async (tx) => {
    const t = await tenantOf(tx, id), b = await boxOf(tx, id), today = istDay();
    const [n] = await tx.query<{ n: number }>(`select count(*)::int as n from outreach_mails where tenant_id = $1 and ${TODAY}`, [id, today]);
    const orgs = await candidates(tx, id);
    const rows = await tx.query<Omit<OutreachCampaign, "matching" | "counts" | "createdAt"> & { createdAt: Date; people: number; sent: number; replied: number; stopped: number; bounced: number; won: number }>(
      `select c.id, c.name, c.criteria, c.steps, c.status, c.paused_why as "pausedWhy", u.name as "approvedBy", c.created_at as "createdAt",
         (select count(*)::int from outreach_members m where m.campaign_id = c.id) as people, (select count(*)::int from outreach_mails m where m.campaign_id = c.id and m.status in ('sent','test','bounced')) as sent,
         (select count(*)::int from outreach_members m where m.campaign_id = c.id and m.status = 'replied') as replied, (select count(*)::int from outreach_members m where m.campaign_id = c.id and m.status = 'stopped') as stopped, (select count(*)::int from outreach_members m where m.campaign_id = c.id and m.status = 'bounced') as bounced,
         (select count(*)::int from outreach_members m join organisations o on o.id = m.organisation_id where m.campaign_id = c.id and o.stage = 'won') as won
       from outreach_campaigns c left join tenant_users u on u.id = c.approved_by where c.tenant_id = $1 order by c.created_at desc limit 50`, [id]);
    const own = [t.profile.email && domainOf(t.profile.email), t.domain].filter(Boolean);
    return {
      practice: !post.live(), today: { sent: n!.n, limit: b ? limitOf(b, today) : 0 },
      mailbox: b && { fromName: b.fromName, fromEmail: b.fromEmail, smtpHost: b.smtpHost, smtpPort: b.smtpPort, imapHost: b.imapHost, username: b.username, perDay: b.perDay, hasPassword: !!has?.ok, checkedAt: iso(b.checkedAt), problem: b.problem, sameDomain: own.includes(domainOf(b.fromEmail)), domain: b.domain, warmFrom: b.warmFrom, warmDone: !!b.warmDoneAt, warmReadyOn: b.warmFrom && addDays(b.warmFrom, WARM_DAYS) },
      campaigns: rows.map(({ people, sent, replied, stopped, bounced, won, ...c }) => ({ ...c, createdAt: iso(c.createdAt)!, matching: orgs.filter((o) => matches(c.criteria, o)).length, counts: { people, sent, replied, stopped, bounced, won } })),
    };
  });
};
type Candidate = Pick<Organisation, "id" | "kind" | "distanceKm" | "headcount" | "area">;
/** Organisations with an address that may still be written to. */
const candidates = (tx: Tx, id: string) => tx.query<Candidate>(`select id, kind, distance_km::float8 as "distanceKm", headcount, area from organisations where tenant_id = $1 and email is not null and not do_not_contact and stage in ('new','contacted')`, [id]);

export const createOutreach = (who: Principal, id: string, v: z.output<typeof outreachSchema>) => as(who, async (tx) => {
  const [c] = await tx.query<{ id: string }>("insert into outreach_campaigns (tenant_id, name, criteria, steps, created_by) values ($1,$2,$3,$4,$5) returning id", [id, v.name, JSON.stringify(v.criteria), JSON.stringify(v.steps), staffId(who)]);
  await log(tx, who, id, "outreach.created", { campaignId: c!.id });
  return { id: c!.id };
});
/** A changed letter needs a new yes. */
export const updateOutreach = (who: Principal, id: string, campaignId: string, v: z.output<typeof outreachSchema>) => as(who, async (tx) => {
  const [c] = await tx.query("update outreach_campaigns set name = $3, criteria = $4, steps = $5, status = 'draft', paused_why = null, approved_by = null, approved_at = null where tenant_id = $1 and id = $2 and status in ('draft','paused') returning id", [id, campaignId, v.name, JSON.stringify(v.criteria), JSON.stringify(v.steps)]);
  if (!c) throw new HttpError(409, "pause_first", "Pause this campaign before you change it");
  await log(tx, who, id, "outreach.changed", { campaignId });
});
/** Adds the organisations that fit now. One that is already getting letters from another campaign is left out, so nobody hears from two at once. */
async function enrol(tx: Tx, id: string, campaignId: string, criteria: Criteria, now: Date) {
  const fit = (await candidates(tx, id)).filter((o) => matches(criteria, o)).map((o) => o.id);
  if (fit.length) await tx.query(`insert into outreach_members (tenant_id, campaign_id, organisation_id, next_at) select $1, $2, x, $4 from unnest($3::uuid[]) x
    where not exists (select 1 from outreach_members m where m.tenant_id = $1 and m.organisation_id = x and (m.status = 'active' or m.campaign_id = $2 or m.created_at > now() - interval '90 days')) on conflict do nothing`, [id, campaignId, fit, now.toISOString()]);
}
export const moveOutreach = (who: Principal, id: string, campaignId: string, to: "running" | "paused") => as(who, async (tx) => {
  const [c] = await tx.query<{ status: string; criteria: Criteria }>("select status, criteria from outreach_campaigns where tenant_id = $1 and id = $2 for update", [id, campaignId]);
  if (!c) throw notFound();
  if (to === "paused") { if (c.status === "running") { await tx.query("update outreach_campaigns set status = 'paused', paused_why = 'owner' where tenant_id = $1 and id = $2", [id, campaignId]); await log(tx, who, id, "outreach.paused", { campaignId }); } return; }
  // The client says yes for its own name. The agency can prepare everything, and pause, but not start.
  if (who.role === "agency_admin" || who.nodeId || !can(who, "campaigns.approve")) throw forbidden();
  if (c.status === "running") return;
  const b = await boxOf(tx, id);
  if (!b || (post.live() && !b.checkedAt)) throw new HttpError(409, "no_mailbox", "Connect the mailbox first");
  if (b.problem) throw new HttpError(409, "mailbox_problem", "The mailbox has a problem. Save its settings again");
  if (!b.warmDoneAt) throw new HttpError(409, "not_warm", "Finish the warm-up of this mailbox first");
  await tx.query("update outreach_campaigns set status = 'running', paused_why = null, approved_by = $3, approved_at = now() where tenant_id = $1 and id = $2", [id, campaignId, who.userId]);
  await enrol(tx, id, campaignId, c.criteria, new Date());
  await log(tx, who, id, "outreach.approved", { campaignId });
});

async function domainChecks(domain: string): Promise<{ spf: boolean; dmarc: boolean }> {
  const texts = async (n: string) => (await resolveTxt(n).catch(() => [])).map((r) => r.join(""));
  return { spf: (await texts(domain)).some((t) => /^v=spf1\b/i.test(t)), dmarc: (await texts(`_dmarc.${domain}`)).some((t) => /^v=DMARC1\b/i.test(t)) };
}
export async function saveMailbox(who: Principal, id: string, v: z.output<typeof mailboxSchema>): Promise<void> {
  if (who.nodeId) throw forbidden();
  if (FREE_MAIL.test(v.fromEmail)) throw new HttpError(400, "free_mail", "Use a mailbox on your own domain, not a free address");
  const old = await as(who, (tx) => boxOf(tx, id)), stored = await passwordOf(id);
  // A stored password is never handed to a different server or account.
  const same = old && old.smtpHost === v.smtpHost && old.imapHost === v.imapHost && old.username === v.username, password = v.password ?? (same ? stored : null);
  if (!password) throw new HttpError(400, "need_password", "Type the mailbox password");
  let domain = {};
  if (post.live()) {
    const b: Box = { ...v, warmFrom: null, warmDoneAt: null, firstSentOn: null, domain: {}, checkedAt: null, problem: null };
    try { (await post.open(b, password)).close(); await post.read(b, password, new Date()); } catch (e) { console.error("Mailbox check failed", (e as { code?: string }).code ?? "unknown"); throw new HttpError(400, "mailbox_refused", "The mailbox did not accept these details"); }
    if (!(await resolveMx(domainOf(v.fromEmail)).catch(() => [])).length) throw new HttpError(400, "mailbox_refused", "This domain cannot receive email");
    domain = await domainChecks(domainOf(v.fromEmail));
  }
  await as(who, async (tx) => {
    // Another address is another mailbox: it has to be warmed up from the beginning.
    const fresh = !old || old.fromEmail !== v.fromEmail;
    await tx.query(`insert into outreach_settings (tenant_id, from_name, from_email, smtp_host, smtp_port, imap_host, username, per_day, domain_ok, checked_at, problem) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,null)
      on conflict (tenant_id) do update set from_name = excluded.from_name, from_email = excluded.from_email, smtp_host = excluded.smtp_host, smtp_port = excluded.smtp_port, imap_host = excluded.imap_host, username = excluded.username, per_day = excluded.per_day, domain_ok = excluded.domain_ok, checked_at = excluded.checked_at, problem = null, updated_at = now()
        ${fresh ? ", warm_from = null, warm_done_at = null, first_sent_on = null" : ""}`, [id, v.fromName, v.fromEmail, v.smtpHost, v.smtpPort, v.imapHost, v.username, v.perDay, JSON.stringify(domain), post.live() ? new Date().toISOString() : null]);
    if (fresh) await tx.query("update outreach_campaigns set status = 'paused', paused_why = 'mailbox' where tenant_id = $1 and status = 'running'", [id]);
    await log(tx, who, id, "outreach.mailbox_saved", { fromEmail: v.fromEmail });
  });
  if (v.password) await (await getDb()).system((tx) => tx.query("insert into tenant_secrets (tenant_id, mail_password) values ($1,$2) on conflict (tenant_id) do update set mail_password = excluded.mail_password", [id, seal(v.password!, `${id}:mail`)]));
}
/** The warming itself is done by a service the client chooses, or by hand. We keep the dates and hold the real letters back until it is finished. */
export const warmup = (who: Principal, id: string, step: "start" | "finish") => as(who, async (tx) => {
  const b = await boxOf(tx, id), today = istDay();
  if (!b) throw new HttpError(409, "no_mailbox", "Connect the mailbox first");
  if (step === "start") { if (!b.warmFrom) await tx.query("update outreach_settings set warm_from = $2, updated_at = now() where tenant_id = $1", [id, today]); }
  else {
    if (!b.warmFrom || today < addDays(b.warmFrom, WARM_DAYS)) throw new HttpError(409, "not_warm", `A new mailbox needs at least ${WARM_DAYS} days of warm-up`);
    await tx.query("update outreach_settings set warm_done_at = coalesce(warm_done_at, now()), updated_at = now() where tenant_id = $1", [id]);
  }
  await log(tx, who, id, `outreach.warmup_${step}`, {});
});

/** The link in every letter: a tagged one, so enquiries that come from it are counted. */
async function letterLink(tx: Tx, t: Tenant): Promise<string> {
  const target = t.modules.bills && t.features.some((f) => ["catering", "gifting", "bridal", "tests"].includes(f)) ? "estimate" : "site";
  const [k] = await tx.query<{ code: string }>("select code from source_links where tenant_id = $1 and medium = 'cold' and target = $2 and is_active order by created_at limit 1", [t.id, target]);
  if (k) return linkUrl(t, k.code);
  const [made] = await tx.query<{ code: string }>("insert into source_links (tenant_id, code, label, medium, target, message) values ($1,$2,'Letters to companies','cold',$3,'') returning code", [t.id, shortCode(6), target]);
  return linkUrl(t, made!.code);
}
/** Who sent it, from where, why this address, and how to stop: in every letter, and not editable. */
export function footer(t: Pick<Tenant, "name" | "profile">, o: { name: string; source: string; emailFrom: string | null }, stop: string): string {
  const why = o.emailFrom ? `We found this address at ${o.emailFrom.replace(/^https?:\/\/(www\.)?/, "").slice(0, 120)}.` : o.source === "website" ? "You gave us this address." : `We wrote to ${o.name} as a nearby organisation.`;
  return ["--", t.profile.legalName || t.name, [t.profile.address, t.profile.city].filter(Boolean).join(", "), `${why} To stop these letters: ${stop}`].filter(Boolean).join("\n");
}
type Due = { member: string; campaign: string; org: string; name: string; contact: string; email: string; source: string; emailFrom: string | null; step: number; steps: OutreachCampaign["steps"] };
/** Sends today's share for one business. Letters are spread over the day, and one that may have gone out is never sent again. */
export async function sendOutreach(id: string, now: Date): Promise<number> {
  if (!sendingTime(now)) return 0;
  const who = bot(id), today = istDay(now);
  const ready = await as(who, async (tx) => {
    const b = await boxOf(tx, id);
    if (!b?.warmDoneAt || b.problem) return null;
    const running = await tx.query<{ id: string; criteria: Criteria }>("select id, criteria from outreach_campaigns where tenant_id = $1 and status = 'running'", [id]);
    if (!running.length) return null;
    for (const c of running) await enrol(tx, id, c.id, c.criteria, now);
    const [n] = await tx.query<{ n: number }>(`select count(*)::int as n from outreach_mails where tenant_id = $1 and ${TODAY}`, [id, today]);
    const [h, m] = istTime(now).split(":").map(Number), soFar = Math.min(1, (h! - 10 + m! / 60 + 1) / 7);
    const most = Math.min(5, Math.ceil(limitOf(b, today) * soFar) - n!.n);
    const [due] = await tx.query("select 1 from outreach_members m join outreach_campaigns c on c.id = m.campaign_id and c.status = 'running' where m.tenant_id = $1 and m.status = 'active' and m.next_at <= $2 limit 1", [id, now.toISOString()]);
    return due && most > 0 ? { b, most } : null;
  });
  if (!ready) return 0;
  const { b, most } = ready, live = post.live(), password = live ? await passwordOf(id) : null;
  let line: Awaited<ReturnType<typeof post.open>> | null = null;
  if (live) try { if (!password) throw new Error("No password"); line = await post.open(b, password); } catch { await mailboxFailed(id); return 0; }
  let sent = 0;
  try {
    for (let i = 0; i < most; i++) {
      const job = await as(who, async (tx) => {
        const [d] = await tx.query<Due>(
          `select m.id as member, c.id as campaign, o.id as org, o.name, o.contact, o.email, o.source, o.email_from as "emailFrom", m.next_step as step, c.steps from outreach_members m join outreach_campaigns c on c.id = m.campaign_id and c.status = 'running' join organisations o on o.id = m.organisation_id
           where m.tenant_id = $1 and m.status = 'active' and m.next_at <= $2 order by m.next_step desc, m.next_at, m.id limit 1 for update of m skip locked`, [id, now.toISOString()]);
        if (!d) return null;
        const step = d.steps[d.step], next = d.steps[d.step + 1];
        const [free] = await tx.query("select 1 from organisations where id = $1 and email is not null and not do_not_contact and stage in ('new','contacted')", [d.org]);
        if (!step || !free) { await tx.query("update outreach_members set status = $2 where id = $1", [d.member, step ? "stopped" : "done"]); return "skip" as const; }
        const t = await tenantOf(tx, id), link = await letterLink(tx, t), token = newToken(), messageId = `<${newToken()}@${domainOf(b.fromEmail)}>`, v = { organisation: d.name, contact: d.contact, business: t.name, link, phone: t.profile.phone };
        const l: Letter = { from: b.fromEmail, to: d.email, subject: fillLetter(step.subject, v).replace(/\s+/g, " ").slice(0, 200), text: `${fillLetter(step.body, v)}\n\n${footer(t, d, `${appUrl()}/unsubscribe/${token}`)}`, messageId, stop: `${appUrl()}/api/v1/outreach/stop/${token}` };
        const [m] = await tx.query<{ id: string }>("insert into outreach_mails (tenant_id, campaign_id, organisation_id, step, to_address, subject, body, token, message_id, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (campaign_id, organisation_id, step) do nothing returning id", [id, d.campaign, d.org, d.step, d.email, l.subject, l.text, token, messageId, now.toISOString()]);
        await tx.query("update outreach_members set next_step = next_step + 1, next_at = $2::timestamptz + make_interval(days => $3), status = $4 where id = $1", [d.member, now.toISOString(), next?.afterDays ?? 0, next ? "active" : "done"]);
        return m ? { l, mail: m.id, org: d.org, campaign: d.campaign } : ("skip" as const);
      });
      if (!job) break;
      if (job === "skip") continue;
      let status = "test", error: string | null = null, lost = false;
      if (line) try { await line.send(job.l); status = "sent"; } catch (e) {
        const code = (e as { responseCode?: number }).responseCode ?? 0, command = (e as { command?: string }).command ?? "";
        // 5xx about this one address is a returned letter; anything else is trouble with our own mailbox.
        status = code >= 500 && command === "RCPT TO" ? "bounced" : "failed"; lost = status === "failed" && !(code >= 400 && command === "RCPT TO"); error = `The mail server answered ${code || "nothing"}`;
      }
      await as(who, async (tx) => {
        await tx.query("update outreach_mails set status = $3, error = $4 where tenant_id = $1 and id = $2", [id, job.mail, status, error]);
        if (status === "sent" || status === "test") {
          await tx.query("update outreach_settings set first_sent_on = coalesce(first_sent_on, $2::date) where tenant_id = $1", [id, today]);
          await tx.query("update organisations set stage = case when stage = 'new' then 'contacted' else stage end where tenant_id = $1 and id = $2", [id, job.org]);
          await tx.query("insert into organisation_touches (tenant_id, organisation_id, kind, note) values ($1,$2,'email',$3)", [id, job.org, `${status === "test" ? "Practice, not sent: " : ""}${job.l.subject}`]);
        }
        if (status === "bounced") await returned(tx, id, job.org);
      });
      if (status === "sent" || status === "test") sent++;
      if (lost) { await mailboxFailed(id); break; }
      if (status === "bounced") await tooManyReturned(id);
    }
  } finally { line?.close(); }
  return sent;
}
const returned = async (tx: Tx, id: string, orgId: string) => { await tx.query("update outreach_members set status = 'bounced' where tenant_id = $1 and organisation_id = $2 and status in ('active','done')", [id, orgId]); await tx.query("update organisations set email = null, email_from = null, notes = left(concat_ws(E'\\n', nullif(notes, ''), 'The email address did not work: ' || email), 4000) where tenant_id = $1 and id = $2 and email is not null", [id, orgId]); };
async function pauseAll(id: string, why: "bounces" | "mailbox", problem: string | null) {
  const paused = await as(bot(id), async (tx) => { if (problem) await tx.query("update outreach_settings set problem = $2 where tenant_id = $1", [id, problem]); return tx.query("update outreach_campaigns set status = 'paused', paused_why = $2 where tenant_id = $1 and status = 'running' returning id", [id, why]); });
  if (paused.length) { const { alertBusiness } = await import("./alerts"); await alertBusiness(id, "alertOutreach", why === "bounces" ? "Too many letters came back" : "The mailbox did not answer", "/app/corporate"); }
}
const mailboxFailed = (id: string) => pauseAll(id, "mailbox", "The mailbox did not accept our sign-in");
/** More than 3 returned out of the last 50: mail companies would soon distrust the address, so everything waits for a person. */
async function tooManyReturned(id: string) {
  const [r] = await as(bot(id), (tx) => tx.query<{ n: number }>("select count(*) filter (where status = 'bounced')::int as n from (select status from outreach_mails where tenant_id = $1 and status in ('sent','bounced') order by created_at desc limit 50) x", [id]));
  if (r!.n > 3) await pauseAll(id, "bounces", null);
}
/** Looks for answers and returned letters. Only the fact is kept, never the text of a person's mail. */
export async function readAnswers(id: string, now: Date): Promise<number> {
  const b = await as(bot(id), (tx) => boxOf(tx, id));
  if (!post.live() || !b || b.problem || !b.firstSentOn) return 0;
  const password = await passwordOf(id);
  if (!password) return 0;
  let mail: Heard[];
  try { mail = await post.read(b, password, new Date((b.checkedAt ? new Date(b.checkedAt) : now).getTime() - 2 * 86_400_000)); } catch { await mailboxFailed(id); return 0; }
  let heard = 0, back = false;
  for (const m of mail) {
    const news = await as(bot(id), async (tx) => {
      const [hit] = await tx.query<{ org: string; name: string; mail: string }>(`select o.id as org, o.name, x.id as mail from outreach_mails x join organisations o on o.id = x.organisation_id where x.tenant_id = $1 and (x.message_id = any($2::text[]) or (not $4::boolean and x.to_address = $3)) and x.status in ('sent','test') order by x.created_at desc limit 1`, [id, m.refs, m.from, m.bounce]);
      if (!hit || m.automatic) return null;
      if (m.bounce) { if (!m.refs.length) return null; await tx.query("update outreach_mails set status = 'bounced' where tenant_id = $1 and id = $2", [id, hit.mail]); await returned(tx, id, hit.org); return "back" as const; }
      const no = NO.test(m.first);
      const [fresh] = await tx.query("update organisations set stage = 'replied', next_on = case when $3::boolean then null else $4::date end, do_not_contact = do_not_contact or $3::boolean where tenant_id = $1 and id = $2 and stage in ('new','contacted') returning id", [id, hit.org, no, istDay(now)]);
      await stopLetters(tx, id, hit.org, no ? "stopped" : "replied");
      if (!fresh) return null;
      await tx.query("update outreach_members set status = $3 where tenant_id = $1 and organisation_id = $2 and status = 'done'", [id, hit.org, no ? "stopped" : "replied"]);
      await tx.query("insert into organisation_touches (tenant_id, organisation_id, kind, note) values ($1,$2,'reply',$3)", [id, hit.org, no ? "Answered by email: please stop" : "Answered by email"]);
      return no ? null : hit.name;
    });
    if (news === "back") back = true;
    else if (news) { heard++; const { alertBusiness } = await import("./alerts"); await alertBusiness(id, "alertOutreach", news, "/app/corporate"); }
  }
  await as(bot(id), (tx) => tx.query("update outreach_settings set checked_at = $2 where tenant_id = $1", [id, now.toISOString()]));
  if (back) await tooManyReturned(id);
  return heard;
}
export const letterOwner = async (token: string) => (await (await getDb()).system((tx) => tx.query<{ business: string; stopped: boolean }>("select t.name as business, o.do_not_contact as stopped from outreach_mails m join tenants t on t.id = m.tenant_id join organisations o on o.id = m.organisation_id where m.token = $1", [token])))[0] ?? null;
/** Returns false when the code belongs to no letter of ours. */
export async function stopByToken(token: string): Promise<boolean> {
  const [m] = await (await getDb()).system((tx) => tx.query<{ tenantId: string; org: string }>(`select tenant_id as "tenantId", organisation_id as org from outreach_mails where token = $1`, [token]));
  if (!m) return false;
  await as(bot(m.tenantId), async (tx) => { await tx.query("update organisations set do_not_contact = true, next_on = null where tenant_id = $1 and id = $2", [m.tenantId, m.org]); await stopLetters(tx, m.tenantId, m.org, "stopped"); });
  return true;
}
