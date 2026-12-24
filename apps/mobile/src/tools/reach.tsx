import { useEffect, useState } from "react";
import { Share, Text, View } from "react-native";
import { CAMPAIGN_TEMPLATES, LINK_MEDIUMS, LINK_TARGETS, atIst, dayText, formatPaise, rupeesToPaise, when, type Audience } from "@accelsmb/core";
import { Button, C, s } from "@/ui";
import { Card, Empty, Form, Page, State, Toggle, useTool, type Ask } from "./kit";

const KIND = { accelsmb_campaign_offer: "ct_offer", accelsmb_campaign_festival: "ct_festival", accelsmb_campaign_news: "ct_news" } as const;
export function Campaigns() {
  const tool = useTool(async (api, id) => { const [list, coupons] = await Promise.all([api.campaigns(id), api.coupons(id)]); return { list, coupons: coupons.filter((c) => c.isActive && !c.forName) }; }), { api, id, t, locale, data, busy, run } = tool, make = tool.can("broadcast.send");
  const [adding, setAdding] = useState(false), [kind, setKind] = useState<(typeof CAMPAIGN_TEMPLATES)[number]>(CAMPAIGN_TEMPLATES[0]), [quietDays, setQuiet] = useState(0), [club, setClub] = useState(false), [count, setCount] = useState<Audience | null>(null);
  useEffect(() => { if (!adding) return; let live = true; const timer = setTimeout(() => void api.audience(id, { quietDays, club }).then((v) => { if (live) setCount(v); }).catch(() => {}), 300); return () => { live = false; clearTimeout(timer); }; }, [adding, quietDays, club, api, id]);
  return (
    <Page tool={tool}>{data && <><Text style={s.muted}>{t("ownerApproves")}</Text>
      {adding ? <Form busy={busy} submit={t("askApproval")} close={() => setAdding(false)} onChange={(k, v) => { if (k === "kind") setKind(v as typeof kind); if (k === "quiet") setQuiet(Math.min(730, Math.max(0, Math.trunc(Number(v)) || 0))); if (k === "club") setClub(v === "1"); }} ask={[
        { key: "name", label: t("campaignName"), max: 80 }, { key: "kind", label: t("campaignKind"), kind: "choice", options: CAMPAIGN_TEMPLATES.map((k) => ({ value: k, label: t(KIND[k]) })) },
        ...(kind === "accelsmb_campaign_festival" ? [{ key: "festival", label: t("festivalName"), max: 80 }] : []), { key: "message", label: t("message"), kind: "area", max: 200 },
        ...(kind === "accelsmb_campaign_offer" ? [{ key: "coupon", label: t("coupons"), kind: "choice" as const, options: data.coupons.map((c) => ({ value: c.id, label: c.code })) }, { key: "last", label: t("lastDay"), kind: "date" as const }] : []),
        { key: "day", label: t("sendAt"), kind: "date", optional: true }, { key: "time", label: t("time"), kind: "time", value: "11:00" }, { key: "quiet", label: t("quietDays"), kind: "number", value: "0" }, { key: "club", label: t("clubOnly"), kind: "switch" }]}
        onSubmit={async (v) => { const c = data.coupons.find((x) => x.id === v.coupon), params = kind === "accelsmb_campaign_offer" ? [v.message!, c?.code ?? "", v.last ? dayText(v.last, "en") : ""] : kind === "accelsmb_campaign_festival" ? [v.festival!, v.message!] : [v.message!]; if (await run(() => api.createCampaign(id, { name: v.name, template: kind, params, segment: { quietDays, club }, couponId: c?.id ?? null, sendAt: v.day ? atIst(v.day, v.time || "11:00").toISOString() : null }))) setAdding(false); }}>
        <Text style={[s.text, { backgroundColor: C.tint, padding: 12, borderRadius: 8 }]}>{t("audienceCount")}: {count?.people ?? "…"}. {t("aboutCost")}: {count ? formatPaise(count.costPaise) : "…"}. {t("consentOnly")}</Text></Form>
        : make && <Button label={t("newCampaign")} onPress={() => setAdding(true)} />}
      {data.list.length === 0 && <Empty>{t("noCampaigns")}</Empty>}
      {data.list.map((c) => <Card key={c.id} tone={c.status === "waiting" ? "wait" : undefined}><Text style={s.strong}>{c.name}</Text><State tone={c.status === "waiting" ? "wait" : c.status === "declined" || c.status === "cancelled" ? "bad" : c.status === "draft" ? "plain" : "good"}>{t(`cp_${c.status}`)}</State>
        <View style={{ backgroundColor: C.tint, borderRadius: 14, padding: 12 }}><Text style={s.text}>{c.preview}</Text></View><Text style={s.muted}>{[c.sendAt && `${t("sendAt")}: ${when(c.sendAt, locale)}`, `${t("people")}: ${c.people}`, c.sent > 0 && `${t("cp_sent")}: ${c.sent}`, c.read > 0 && `${t("readBy")}: ${c.read}`, c.orders > 0 && `${t("orders")}: ${c.orders}, ${formatPaise(c.salesPaise)}`].filter(Boolean).join(". ")}</Text>
        {c.status === "waiting" && <><Button busy={busy} label={t("approve")} onPress={() => void run(() => api.decideCampaign(id, c.id, true))} /><Button quiet busy={busy} label={t("decline")} onPress={() => void run(() => api.decideCampaign(id, c.id, false))} /></>}
        {make && ["waiting", "approved", "sending"].includes(c.status) && <Button quiet busy={busy} label={t("stopCampaign")} onPress={() => void run(() => api.cancelCampaign(id, c.id))} />}</Card>)}</>}
    </Page>
  );
}
export function Coupons() {
  const tool = useTool((api, id) => api.coupons(id)), { api, id, t, locale, data, busy, run } = tool, make = tool.can("broadcast.send"), [adding, setAdding] = useState(false), [kind, setKind] = useState("percent");
  const ask: Ask[] = [{ key: "code", label: t("couponCode"), max: 16 }, { key: "label", label: t("couponLabel"), max: 80 }, { key: "kind", label: t("discount"), kind: "choice", options: [{ value: "percent", label: t("percentOff") }, { value: "flat", label: t("amountOff") }] }, { key: "value", label: t(kind === "percent" ? "percentOff" : "amountOff"), kind: "number" }, { key: "min", label: t("minOrder"), kind: "number", value: "0" }, ...(kind === "percent" ? [{ key: "most", label: t("maxDiscount"), kind: "number" as const, optional: true }] : []), { key: "uses", label: t("maxUses"), kind: "number", value: "100" }, { key: "last", label: t("lastDay"), kind: "date", optional: true }];
  return (
    <Page tool={tool}>{data && <>
      {adding ? <Form busy={busy} submit={t("save")} close={() => setAdding(false)} ask={ask} onChange={(k, v) => { if (k === "kind") setKind(v); }} onSubmit={async (v) => { if (await run(() => api.createCoupon(id, { code: v.code, label: v.label, kind: v.kind, value: v.kind === "flat" ? rupeesToPaise(Number(v.value)) : Number(v.value), minOrderPaise: rupeesToPaise(Number(v.min)), maxDiscountPaise: v.most ? rupeesToPaise(Number(v.most)) : null, maxUses: Number(v.uses), expiresOn: v.last || null }))) setAdding(false); }} /> : make && <Button label={t("newCoupon")} onPress={() => { setKind("percent"); setAdding(true); }} />}
      {data.length === 0 && <Empty>{t("noCoupons")}</Empty>}
      {data.map((c) => <Card key={c.id}><Text style={[s.strong, { fontSize: 19, lineHeight: 28 }]}>{c.code}, {c.kind === "percent" ? `${c.value}%` : formatPaise(c.value)}</Text><Text style={s.muted}>{[c.label, c.forName, `${t("used")}: ${c.uses} / ${c.maxUses}`, c.expiresAt && `${t("lastDay")}: ${when(c.expiresAt, locale)}`].filter(Boolean).join(", ")}</Text>{make && <Toggle label={t(c.isActive ? "turnOff" : "turnOn")} on={c.isActive} busy={busy} onChange={(on) => void run(() => api.setCoupon(id, c.id, on))} />}</Card>)}</>}
    </Page>
  );
}
export function Links() {
  const tool = useTool((api, id) => api.links(id)), { api, id, t, data, busy, run } = tool, make = tool.can("broadcast.send"), [adding, setAdding] = useState(false);
  return (
    <Page tool={tool}>{data && <>
      {adding ? <Form busy={busy} submit={t("save")} close={() => setAdding(false)} ask={[{ key: "label", label: t("linkLabel"), max: 80 }, { key: "medium", label: t("linkMedium"), kind: "choice", options: LINK_MEDIUMS.map((m) => ({ value: m, label: t(`m_${m}`) })) }, { key: "target", label: t("linkTarget"), kind: "choice", options: LINK_TARGETS.map((m) => ({ value: m, label: t(`lt_${m}`) })) }, { key: "message", label: t("message"), optional: true }]} onSubmit={async (v) => { if (await run(() => api.createLink(id, { label: v.label, medium: v.medium, target: v.target, message: v.message }))) setAdding(false); }} /> : make && <Button label={t("newLink")} onPress={() => setAdding(true)} />}
      {data.length === 0 && <Empty>{t("noLinks")}</Empty>}
      {data.map((l) => <Card key={l.id}><Text style={s.strong}>{l.label}</Text><Text style={s.muted}>{t(`m_${l.medium}`)}, {t(`lt_${l.target}`)}. {t("visits")}: {l.visits}. {t("newLeads")}: {l.leads}.</Text><Text selectable style={s.text}>{l.url}</Text><Button quiet label={t("copyLink")} onPress={() => void Share.share({ message: l.url }).catch(() => {})} />{make && <Toggle label={t(l.isActive ? "turnOff" : "turnOn")} on={l.isActive} busy={busy} onChange={(on) => void run(() => api.setLink(id, l.id, on))} />}</Card>)}</>}
    </Page>
  );
}
export function Sequences() {
  const tool = useTool((api, id) => api.sequences(id)), { api, id, t, data, busy, run } = tool, make = tool.can("broadcast.send"), [steps, setSteps] = useState(0), [joining, setJoining] = useState<string | null>(null);
  return (
    <Page tool={tool}>{data && <><Text style={s.muted}>{t("sequencesHelp")}</Text>
      {steps > 0 ? <Form busy={busy} submit={t("save")} close={() => setSteps(0)} ask={[{ key: "name", label: t("name"), max: 80 }, ...Array.from({ length: steps }, (_, i): Ask[] => [{ key: `d${i}`, label: `${i + 1}. ${t("stepAfter")}`, kind: "number", value: i ? "3" : "0" }, { key: `b${i}`, label: `${i + 1}. ${t("message")} (WhatsApp)`, kind: "area", max: 600 }]).flat()]} onSubmit={async (v) => { if (await run(() => api.createSequence(id, { name: v.name, steps: Array.from({ length: steps }, (_, i) => ({ afterDays: Number(v[`d${i}`]), channel: "whatsapp", subject: "", body: v[`b${i}`] })) }))) setSteps(0); }}>{steps < 10 && <Button quiet label={t("addStep")} onPress={() => setSteps(steps + 1)} />}</Form> : make && <Button label={t("newSequence")} onPress={() => setSteps(1)} />}
      {data.length === 0 && !steps && <Empty>{t("noSequences")}</Empty>}
      {data.map((q) => <Card key={q.id}><Text style={s.strong}>{q.name}</Text>{q.steps.map((x, i) => <Text key={i} style={s.text}>{i + 1}. {x.subject || x.body} ({x.channel === "email" ? t("email") : "WhatsApp"}, +{x.afterDays})</Text>)}<Text style={s.muted}>{t("inSeries")}: {q.active}. {t("finished")}: {q.finished}. {t("stopped")}: {q.stopped}.</Text>
        {make && <Toggle label={t(q.isActive ? "turnOff" : "turnOn")} on={q.isActive} busy={busy} onChange={(on) => void run(() => api.setSequence(id, q.id, on))} />}
        {make && (joining === q.id ? <Form busy={busy} submit={t("enrolPeople")} close={() => setJoining(null)} ask={[{ key: "who", label: t("customer"), kind: "person" }, { key: "basis", label: t("basis") }]} onSubmit={async (v) => { if (await run(() => api.enrol(id, q.id, { leadIds: [v.who!], basis: v.basis! }))) setJoining(null); }} /> : <Button quiet label={t("enrolPeople")} onPress={() => setJoining(q.id)} />)}</Card>)}</>}
    </Page>
  );
}
