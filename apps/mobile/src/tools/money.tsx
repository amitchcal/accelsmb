import { useState } from "react";
import { Linking, Share, Text, View } from "react-native";
import { dayText, formatPaise, istDay, rupeesToPaise, sumLines, when } from "@accelsmb/core";
import { useSession } from "@/session";
import { Button, C, s } from "@/ui";
import { Card, Empty, Form, Head, OutletPick, Page, Row, State, Who, myOutlets, useTool, type Ask } from "./kit";

const HOW = ["cash", "upi", "card", "bank"] as const;
export function Bills() {
  const tool = useTool((api, id) => api.bills(id)), { api, id, t, locale, data, busy, run } = tool, [adding, setAdding] = useState(false), [lines, setLines] = useState(1), [paying, setPaying] = useState<string | null>(null);
  const each = (i: number): Ask[] => [{ key: `n${i}`, label: `${t("lineName")} ${i + 1}`, max: 160 }, { key: `q${i}`, label: t("quantity"), kind: "number", value: "1" }, { key: `p${i}`, label: t("price"), kind: "number" }];
  return (
    <Page tool={tool}>{data && <>
      {adding ? <Form busy={busy} submit={t("sendBill")} close={() => setAdding(false)} ask={[{ key: "leadId", label: t("customer"), kind: "person" }, { key: "kind", label: t("bills"), kind: "choice", options: [{ value: "estimate", label: t("bill_estimate") }, { value: "invoice", label: t("bill_invoice") }] }, { key: "title", label: t("billTitle"), max: 160 }, ...Array.from({ length: lines }, (_, i) => each(i)).flat(), { key: "discount", label: `${t("discount")} (₹)`, kind: "number", value: "0" }, { key: "due", label: t("dueOn"), kind: "date", optional: true }, { key: "note", label: t("notes"), optional: true, max: 1000 }]}
        onSubmit={async (v) => { if (await run(() => api.createBill(id, { kind: v.kind, leadId: v.leadId, title: v.title, lines: Array.from({ length: lines }, (_, i) => ({ name: v[`n${i}`], qty: Number(v[`q${i}`]), pricePaise: rupeesToPaise(Number(v[`p${i}`])) })), discountPaise: rupeesToPaise(Number(v.discount)), note: v.note, dueOn: v.due || null }))) { setAdding(false); setLines(1); } }}><Button quiet label={t("addLine")} onPress={() => setLines(lines + 1)} /></Form>
        : <Button label={t("newBill")} onPress={() => setAdding(true)} />}
      {data.length === 0 && <Empty>{t("noBills")}</Empty>}
      {data.map((b) => <Card key={b.id}><Row strong a={b.title} b={formatPaise(b.totalPaise)} /><Text style={s.text}>{t(`bill_${b.kind}`)} {b.number}</Text><Who leadId={b.leadId}>{b.name || b.phone || ""}</Who>
        <State tone={b.status === "paid" || b.status === "accepted" ? "good" : b.status === "declined" || b.status === "cancelled" ? "bad" : "wait"}>{t(`bs_${b.status}`)}{b.paidHow && b.paidHow !== "online" ? `, ${t(`how_${b.paidHow}` as "how_cash")}` : ""}</State>
        {b.lines.map((l, i) => <Row key={i} a={`${l.qty} × ${l.name}`} b={formatPaise(l.qty * l.pricePaise)} />)}{b.discountPaise > 0 && <Row a={t("discount")} b={formatPaise(sumLines(b.lines) - b.totalPaise)} />}{b.dueOn && b.status === "sent" && <Text style={s.muted}>{t("dueOn")} {dayText(b.dueOn, locale)}</Text>}
        <Button quiet label={t("printPage")} onPress={() => void Linking.openURL(b.url)} /><Button quiet label={t("copyLink")} onPress={() => void Share.share({ message: b.url }).catch(() => {})} />
        {b.status === "sent" && b.kind === "invoice" && paying !== b.id && <Button label={t("receivedBy")} onPress={() => setPaying(b.id)} />}
        {paying === b.id && HOW.map((h) => <Button key={h} busy={busy} label={t(`how_${h}`)} onPress={async () => { if (await run(() => api.billReceived(id, b.id, h))) setPaying(null); }} />)}
        {b.status === "sent" && <Button quiet busy={busy} label={t("cancelBill")} onPress={() => void run(() => api.cancelBill(id, b.id))} />}</Card>)}</>}
    </Page>
  );
}
export function Members() {
  const tool = useTool((api, id) => api.members(id)), { api, id, t, locale, data, busy, run } = tool, [adding, setAdding] = useState(false);
  return (
    <Page tool={tool}>{data && <>
      {adding ? <Form busy={busy} submit={t("sendBill")} close={() => setAdding(false)} ask={[{ key: "leadId", label: t("customer"), kind: "person" }, { key: "plan", label: t("plan"), max: 80 }, { key: "price", label: t("price"), kind: "number" }, { key: "months", label: t("months"), kind: "number", value: "1" }, { key: "starts", label: t("startsOn"), kind: "date", value: istDay() }]}
        onSubmit={async (v) => { if (await run(() => api.startMembership(id, { leadId: v.leadId, plan: v.plan, pricePaise: rupeesToPaise(Number(v.price)), months: Number(v.months), startsOn: v.starts }))) setAdding(false); }} />
        : tool.can("bills.manage") && <Button label={t("newMember")} onPress={() => setAdding(true)} />}
      {data.length === 0 && <Empty>{t("noMembers")}</Empty>}
      {data.map((m) => <Card key={m.id}><Who leadId={m.leadId}>{m.name || m.phone || ""}</Who><State tone={m.daysLeft < 0 ? "bad" : m.daysLeft <= 7 ? "wait" : "good"}>{m.daysLeft < 0 ? t("ended") : `${t("validUntil")} ${dayText(m.expiresOn, locale)}`}</State><Text style={s.muted}>{m.plan}{m.lastVisit ? `, ${t("lastVisit")} ${dayText(m.lastVisit, locale)}` : ""}</Text>
        {m.hereToday ? <State tone="good">{t("presentToday")}</State> : m.daysLeft >= 0 && <Button quiet busy={busy} label={t("markPresent")} onPress={() => void run(() => api.checkIn(id, m.leadId))} />}</Card>)}</>}
    </Page>
  );
}
export function Day() {
  const { me } = useSession(), [outlet, setOutlet] = useState(me?.outletId ?? "");
  const tool = useTool(async (api, id) => { const [day, outlets] = await Promise.all([api.staffDay(id, outlet || undefined), myOutlets(api, id, me?.outletId)]); return { ...day, outlets }; }, outlet), { api, id, t, locale, data, busy, run } = tool;
  return (
    <Page tool={tool}>{data && <>
      {me?.role !== "agency_admin" && <Button quiet={data.onDuty} busy={busy} label={t(data.onDuty ? "clockOut" : "clockIn")} onPress={() => void run(() => api.clock(id, !data.onDuty))} />}
      <OutletPick value={outlet || data.outletId} outlets={data.outlets} onChange={setOutlet} />
      <Head>{t("todayShifts")}</Head>{data.shifts.length === 0 && <Empty>{t("noShifts")}</Empty>}{data.shifts.map((x) => <Card key={x.id}><Text style={s.strong}>{x.name}</Text><Text style={s.text}>{when(x.startedAt, locale)} – {x.endedAt ? when(x.endedAt, locale) : t("onDuty")}</Text></Card>)}
      {!data.closes.some((c) => c.day === istDay()) && <><Head>{t("closeDay")}</Head><View style={s.panel}><Row a={t("expectedCash")} b={formatPaise(data.expectedPaise)} strong /></View>
        <Form busy={busy} submit={t("closeDay")} ask={[{ key: "counted", label: t("countedCash"), kind: "number" }, { key: "note", label: t("notes"), optional: true, max: 500 }]} onSubmit={(v) => run(() => api.closeDay(id, { countedPaise: rupeesToPaise(Number(v.counted)), note: v.note ?? "", outletId: outlet || data.outletId || null }))} /></>}
      {data.closes.length > 0 && <Head>{t("pastCloses")}</Head>}{data.closes.map((c) => <Card key={c.id}><Row strong a={dayText(c.day, locale)} b={formatPaise(c.countedPaise)} /><Text style={c.countedPaise === c.expectedPaise ? s.muted : [s.strong, { color: C.bad }]}>{t("difference")}: {formatPaise(c.countedPaise - c.expectedPaise)}</Text>{(!!c.note || !!c.by) && <Text style={s.muted}>{[c.by, c.note].filter(Boolean).join(", ")}</Text>}</Card>)}</>}
    </Page>
  );
}
