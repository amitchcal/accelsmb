"use client";
import { useEffect, useState } from "react";
import { CAMPAIGN_TEMPLATES, LINK_MEDIUMS, LINK_TARGETS, atIst, dayText, formatPaise, istDay, rupeesToPaise, when, type Audience, type Campaign, type Lead } from "@accelsmb/core";
import { Field, Switch, api } from "@/components/client";
import { Area, Choice, Empty, FormBox, Page, Tag, Text, num, orNull, str, useTool, type Ctx } from "./kit";

const KIND = { accelsmb_campaign_offer: "ct_offer", accelsmb_campaign_festival: "ct_festival", accelsmb_campaign_news: "ct_news" } as const;
export function Campaigns({ ctx }: { ctx: Ctx }) {
  const make = ctx.caps.includes("broadcast.send"), [adding, setAdding] = useState(false), [kind, setKind] = useState<(typeof CAMPAIGN_TEMPLATES)[number]>(CAMPAIGN_TEMPLATES[0]), [segment, setSegment] = useState({ quietDays: 0, club: false }), [count, setCount] = useState<Audience | null>(null);
  const { t, data, note, busy, run } = useTool(ctx, async () => { const [list, coupons] = await Promise.all([api.campaigns(ctx.tenantId), api.coupons(ctx.tenantId)]); return { list, coupons: coupons.filter((c) => c.isActive && !c.forName) }; }, [ctx.tenantId]);
  useEffect(() => { if (!adding) return; let live = true; const timer = setTimeout(() => void api.audience(ctx.tenantId, segment).then((v) => { if (live) setCount(v); }).catch(() => {}), 300); return () => { live = false; clearTimeout(timer); }; }, [adding, segment, ctx.tenantId]);
  const tone = (s: Campaign["status"]) => (s === "waiting" ? "wait" : s === "declined" || s === "cancelled" ? "bad" : s === "draft" ? "plain" : "good");
  return (
    <Page t={t} title={t("campaignsTitle")} note={note} loading={!data} action={make && <button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("newCampaign")}</button>}>
      <p className="text-muted">{t("ownerApproves")}</p>
      {adding && <FormBox t={t} busy={busy} submit={t("askApproval")} close={() => setAdding(false)} onSubmit={async (f) => {
        const coupon = data?.coupons.find((c) => c.id === str(f, "coupon")), message = str(f, "message"), params = kind === "accelsmb_campaign_offer" ? [message, coupon?.code ?? "", str(f, "last") ? dayText(str(f, "last"), "en") : ""] : kind === "accelsmb_campaign_festival" ? [str(f, "festival"), message] : [message];
        if (await run(() => api.createCampaign(ctx.tenantId, { name: str(f, "name"), template: kind, params, segment, couponId: coupon?.id ?? null, sendAt: str(f, "day") ? atIst(str(f, "day"), str(f, "time") || "11:00").toISOString() : null }))) setAdding(false);
      }}>
        <Text label={t("campaignName")} name="name" minLength={2} maxLength={80} autoFocus /><Choice label={t("campaignKind")} options={CAMPAIGN_TEMPLATES.map((k) => [k, t(KIND[k])])} value={kind} onChange={setKind} />
        {kind === "accelsmb_campaign_festival" && <Text label={t("festivalName")} name="festival" maxLength={80} />}
        <div className="sm:col-span-2"><Area label={t("message")} name="message" rows={2} maxLength={200} /></div>
        {kind === "accelsmb_campaign_offer" && <><Field label={t("couponCode")}>{(p) => <select {...p} name="coupon" required defaultValue=""><option value="" disabled>{t("coupons")}</option>{data?.coupons.map((c) => <option key={c.id} value={c.id}>{c.code}, {c.label}</option>)}</select>}</Field><Text label={t("lastDay")} name="last" type="date" min={istDay()} /></>}
        <Text label={`${t("sendAt")} (${t("optional")})`} name="day" type="date" min={istDay()} required={false} /><Text label={t("time")} name="time" type="time" value="11:00" min="09:00" max="21:00" />
        <Field label={t("quietDays")}>{(p) => <input {...p} type="number" min={0} max={730} value={segment.quietDays} onChange={(e) => setSegment({ ...segment, quietDays: Math.min(730, Math.max(0, Number(e.target.value))) })} />}</Field>
        <div className="flex items-center justify-between self-end"><span>{t("clubOnly")}</span><Switch on={segment.club} label={t("clubOnly")} onChange={(club) => setSegment({ ...segment, club })} /></div>
        <p className="rounded-lg bg-tint p-3 sm:col-span-2">{t("audienceCount")}: <strong>{count?.people ?? "…"}</strong>. {t("aboutCost")}: <strong>{count ? formatPaise(count.costPaise) : "…"}</strong>. {t("consentOnly")}</p>
      </FormBox>}
      {data?.list.length === 0 && <Empty>{t("noCampaigns")}</Empty>}
      <ul className="grid gap-3">{data?.list.map((c) => (
        <li key={c.id} className={`panel grid gap-3 p-4 ${c.status === "waiting" ? "border-gold" : ""}`}><p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"><strong className="text-lg">{c.name}</strong><Tag tone={tone(c.status)}>{t(`cp_${c.status}`)}</Tag></p>
          <p className="max-w-prose justify-self-start whitespace-pre-line rounded-2xl rounded-bl-sm bg-tint px-4 py-3">{c.preview}</p>
          <p className="text-muted">{[c.sendAt && `${t("sendAt")}: ${when(c.sendAt, ctx.locale)}`, `${t("people")}: ${c.people}`, c.sent > 0 && `${t("cp_sent")}: ${c.sent}`, c.read > 0 && `${t("readBy")}: ${c.read}`, c.orders > 0 && `${t("orders")}: ${c.orders}, ${formatPaise(c.salesPaise)}`].filter(Boolean).join(". ")}</p>{c.note && <p>{c.note}</p>}
          <div className="flex flex-wrap gap-2">{c.status === "waiting" && !ctx.agency && <><button type="button" className="btn-main" disabled={busy} onClick={() => void run(() => api.decideCampaign(ctx.tenantId, c.id, true))}>{t("approve")}</button><button type="button" className="btn-quiet" disabled={busy} onClick={() => void run(() => api.decideCampaign(ctx.tenantId, c.id, false))}>{t("decline")}</button></>}
            {make && ["waiting", "approved", "sending"].includes(c.status) && <button type="button" className="btn text-bad underline underline-offset-4" disabled={busy} onClick={() => void run(() => api.cancelCampaign(ctx.tenantId, c.id))}>{t("stopCampaign")}</button>}</div></li>))}</ul>
    </Page>
  );
}
export function Coupons({ ctx }: { ctx: Ctx }) {
  const make = ctx.caps.includes("broadcast.send"), [adding, setAdding] = useState(false), [kind, setKind] = useState<"percent" | "flat">("percent"), { t, data, note, busy, run } = useTool(ctx, () => api.coupons(ctx.tenantId), [ctx.tenantId]);
  return (
    <Page t={t} title={t("coupons")} note={note} loading={!data} action={make && <button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("newCoupon")}</button>}>
      {adding && <FormBox t={t} busy={busy} submit={t("save")} close={() => setAdding(false)} onSubmit={async (f) => { const most = num(f, "most"); if (await run(() => api.createCoupon(ctx.tenantId, { code: str(f, "code"), label: str(f, "label"), kind, value: kind === "flat" ? rupeesToPaise(num(f, "value")) : num(f, "value"), minOrderPaise: rupeesToPaise(num(f, "min")), maxDiscountPaise: most ? rupeesToPaise(most) : null, maxUses: num(f, "uses"), expiresOn: orNull(f, "last") }))) setAdding(false); }}>
        <Text label={t("couponCode")} name="code" minLength={4} maxLength={16} autoFocus /><Text label={t("couponLabel")} name="label" minLength={2} maxLength={80} />
        <Choice label={t("discount")} options={[["percent", t("percentOff")], ["flat", t("amountOff")]]} value={kind} onChange={setKind} /><Text label={t(kind === "percent" ? "percentOff" : "amountOff")} name="value" type="number" min={1} max={kind === "percent" ? 100 : 100000} />
        <Text label={t("minOrder")} name="min" type="number" min={0} value={0} />{kind === "percent" && <Text label={`${t("maxDiscount")} (${t("optional")})`} name="most" type="number" min={1} required={false} />}
        <Text label={t("maxUses")} name="uses" type="number" min={1} max={100000} value={100} /><Text label={`${t("lastDay")} (${t("optional")})`} name="last" type="date" min={istDay()} required={false} /></FormBox>}
      {data?.length === 0 && <Empty>{t("noCoupons")}</Empty>}
      {!!data?.length && <ul className="panel divide-y divide-line">{data.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 p-4"><div><p className="text-lg"><strong className="tracking-wide">{c.code}</strong>, {c.kind === "percent" ? `${c.value}%` : formatPaise(c.value)}</p><p className="text-muted">{[c.label, c.forName, `${t("used")}: ${c.uses} / ${c.maxUses}`, c.expiresAt && `${t("lastDay")}: ${when(c.expiresAt, ctx.locale)}`].filter(Boolean).join(", ")}</p></div>{make && <Switch on={c.isActive} disabled={busy} label={c.code} onChange={(on) => void run(() => api.setCoupon(ctx.tenantId, c.id, on))} />}</li>)}</ul>}
    </Page>
  );
}
export function Links({ ctx }: { ctx: Ctx }) {
  const make = ctx.caps.includes("broadcast.send"), [adding, setAdding] = useState(false), [copied, setCopied] = useState(""), { t, data, note, busy, run } = useTool(ctx, () => api.links(ctx.tenantId), [ctx.tenantId]);
  return (
    <Page t={t} title={t("links")} note={note} loading={!data} action={make && <button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("newLink")}</button>}>
      {adding && <FormBox t={t} busy={busy} submit={t("save")} close={() => setAdding(false)} onSubmit={async (f) => { if (await run(() => api.createLink(ctx.tenantId, { label: str(f, "label"), medium: str(f, "medium"), target: str(f, "target"), message: str(f, "message") }))) setAdding(false); }}>
        <Text label={t("linkLabel")} name="label" minLength={2} maxLength={80} autoFocus /><Choice label={t("linkMedium")} name="medium" options={LINK_MEDIUMS.map((m) => [m, t(`m_${m}`)])} /><Choice label={t("linkTarget")} name="target" options={LINK_TARGETS.map((m) => [m, t(`lt_${m}`)])} /><Text label={`${t("message")} (${t("optional")})`} name="message" required={false} maxLength={200} /></FormBox>}
      {data?.length === 0 && <Empty>{t("noLinks")}</Empty>}
      <ul className="grid gap-3">{data?.map((l) => <li key={l.id} className="panel grid gap-2 p-4"><div className="flex items-center justify-between gap-3"><p className="text-lg font-bold">{l.label}</p>{make && <Switch on={l.isActive} disabled={busy} label={l.label} onChange={(on) => void run(() => api.setLink(ctx.tenantId, l.id, on))} />}</div>
        <p className="text-muted">{t(`m_${l.medium}`)}, {t(`lt_${l.target}`)}. {t("visits")}: {l.visits}. {t("newLeads")}: {l.leads}.</p><p className="break-all font-semibold">{l.url}</p>
        <div className="flex flex-wrap gap-2"><button type="button" className="btn-quiet" onClick={() => void navigator.clipboard?.writeText(l.url).then(() => setCopied(l.id)).catch(() => {})}>{t(copied === l.id ? "copied" : "copyLink")}</button><a className="btn-quiet" href={`/api/v1/tenants/${ctx.tenantId}/links/${l.id}/qr`} target="_blank" rel="noreferrer">{t("qrCode")}</a></div></li>)}</ul>
    </Page>
  );
}
export function Sequences({ ctx }: { ctx: Ctx }) {
  const make = ctx.caps.includes("broadcast.send"), [steps, setSteps] = useState<{ key: number; channel: "whatsapp" | "email" }[] | null>(null), [joining, setJoining] = useState<string | null>(null), [people, setPeople] = useState<Lead[]>([]);
  const { t, data, note, busy, run } = useTool(ctx, () => api.sequences(ctx.tenantId), [ctx.tenantId]);
  const join = async (id: string) => { setJoining(id); setPeople((await api.leads(ctx.tenantId).catch(() => [])).filter((l) => !l.optedOut).slice(0, 200)); };
  return (
    <Page t={t} title={t("sequences")} note={note} loading={!data} action={make && <button type="button" className="btn-main" onClick={() => setSteps([{ key: 0, channel: "whatsapp" }])}>{t("newSequence")}</button>}>
      <p className="text-muted">{t("sequencesHelp")}</p>
      {steps && <FormBox t={t} busy={busy} submit={t("save")} close={() => setSteps(null)} onSubmit={async (f) => { if (await run(() => api.createSequence(ctx.tenantId, { name: str(f, "name"), steps: steps.map((s) => ({ afterDays: num(f, `d${s.key}`), channel: s.channel, subject: str(f, `s${s.key}`), body: str(f, `b${s.key}`) })) }))) setSteps(null); }}>
        <div className="sm:col-span-2"><Text label={t("name")} name="name" minLength={2} maxLength={80} autoFocus /></div>
        {steps.map((s, i) => <div key={s.key} className="grid gap-4 border-t border-line pt-4 sm:col-span-2 sm:grid-cols-2"><Text label={t("stepAfter")} name={`d${s.key}`} type="number" min={0} max={90} value={i ? 3 : 0} /><Choice label={t("message")} options={[["whatsapp", "WhatsApp"], ["email", t("email")]]} value={s.channel} onChange={(channel) => setSteps(steps.map((x) => (x.key === s.key ? { ...x, channel } : x)))} />
          {s.channel === "email" && <div className="sm:col-span-2"><Text label={t("subject")} name={`s${s.key}`} minLength={2} maxLength={150} /></div>}<div className="sm:col-span-2"><Area label={t("message")} name={`b${s.key}`} maxLength={s.channel === "email" ? 3000 : 600} /></div>{steps.length > 1 && <button type="button" className="btn justify-self-start text-bad" onClick={() => setSteps(steps.filter((x) => x.key !== s.key))}>{t("remove")}</button>}</div>)}
        {steps.length < 10 && <button type="button" className="btn-quiet justify-self-start" onClick={() => setSteps([...steps, { key: Math.max(...steps.map((s) => s.key)) + 1, channel: "whatsapp" }])}>{t("addStep")}</button>}</FormBox>}
      {data?.length === 0 && !steps && <Empty>{t("noCampaigns")}</Empty>}
      <ul className="grid gap-3">{data?.map((q) => <li key={q.id} className="panel grid gap-3 p-4"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">{q.name}</h2>{make && <Switch on={q.isActive} disabled={busy} label={q.name} onChange={(on) => void run(() => api.setSequence(ctx.tenantId, q.id, on))} />}</div>
        <ol className="grid list-decimal gap-1 pl-5">{q.steps.map((s, i) => <li key={i}>{s.subject || s.body} <span className="text-muted">({s.channel === "email" ? t("email") : "WhatsApp"}, +{s.afterDays})</span></li>)}</ol><p className="text-muted">{t("inSeries")}: {q.active}. {t("finished")}: {q.finished}. {t("stopped")}: {q.stopped}.</p>
        {make && (joining === q.id ? <FormBox t={t} busy={busy} submit={t("enrolPeople")} close={() => setJoining(null)} onSubmit={async (f) => { if (await run(() => api.enrol(ctx.tenantId, q.id, { leadIds: f.getAll("who").map(String), basis: str(f, "basis") }))) setJoining(null); }}><fieldset className="grid max-h-64 gap-1 overflow-y-auto sm:col-span-2"><legend className="font-semibold">{t("customers")}</legend>{people.map((l) => <label key={l.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="who" value={l.id} className="size-5 accent-brand" />{l.name || l.phone}</label>)}</fieldset><div className="sm:col-span-2"><Text label={t("basis")} name="basis" minLength={5} maxLength={200} /></div></FormBox>
          : <button type="button" className="btn-quiet justify-self-start" onClick={() => void join(q.id)}>{t("enrolPeople")}</button>)}</li>)}</ul>
    </Page>
  );
}
