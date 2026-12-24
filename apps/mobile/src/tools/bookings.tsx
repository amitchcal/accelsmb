import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { RESOURCE_KINDS, addDays, dayText, formatPaise, istDay, nextAppointment, rupeesToPaise, timeText, type Appointment, type AppointmentStatus, type Resource } from "@accelsmb/core";
import { useSession } from "@/session";
import { Button, C, Choices, Dial, Input, s } from "@/ui";
import { Card, Empty, Form, Head, Page, Row, State, Who, myOutlets, readDay, shownDay, useTool } from "./kit";

const TONE: Record<AppointmentStatus, "good" | "wait" | "bad" | "plain"> = { awaiting_payment: "wait", waitlist: "wait", booked: "plain", arrived: "good", serving: "good", done: "plain", no_show: "bad", cancelled: "bad" };
export function Bookings() {
  const [day, setDay] = useState(istDay()), [open, setOpen] = useState<"book" | "thing" | null>(null), [editing, setEditing] = useState<Resource | null>(null), [seating, setSeating] = useState<string | null>(null);
  const { me } = useSession();
  const tool = useTool(async (api, id) => { const [list, things, outlets] = await Promise.all([api.appointments(id, day), api.resources(id), myOutlets(api, id, me?.outletId)]); return { list, things, outlets }; }, day), { api, id, t, locale, data, busy, run } = tool;
  const move = (a: Appointment, to: AppointmentStatus, time?: string) => run(() => api.moveAppointment(id, a.id, to, time));
  const kinds = RESOURCE_KINDS.filter((k) => k === editing?.kind || tool.has(({ appointment: "bookings", queue: "queue", table: "tables", home_visit: "home_visits", trial: "trials" } as const)[k]));
  return (
    <Page tool={tool}>{data && <>
      <Head>{dayText(day, locale)}</Head>
      <View style={{ flexDirection: "row", gap: 8 }}><View style={{ flex: 1 }}><Button quiet label={t("previousDay")} onPress={() => setDay(addDays(day, -1))} /></View><View style={{ flex: 1 }}><Button quiet label={t("nextDay")} onPress={() => setDay(addDays(day, 1))} /></View></View>
      {open !== "book" && data.things.some((r) => r.isActive) && <Button label={t("addBooking")} onPress={() => setOpen("book")} />}
      {open === "book" && <BookForm things={data.things.filter((r) => r.isActive)} from={day} busy={busy} close={() => setOpen(null)} save={async (v) => { if (await run(() => api.bookFor(id, v))) setOpen(null); }} />}
      {data.list.length === 0 && <Empty>{t("noBookings")}</Empty>}
      {data.things.map((r) => [r, data.list.filter((a) => a.resourceId === r.id)] as const).filter(([, l]) => l.length).map(([r, list]) => <View key={r.id} style={{ gap: 12 }}><Head>{r.name}</Head>{list.map((a) => (
        <Card key={a.id}><Row strong a={a.queueNumber ?? (a.startsAt ? timeText(a.startsAt, locale) : "")} b={<State tone={TONE[a.status]}>{t(`ap_${a.status}`)}</State>} /><Who leadId={a.leadId}>{a.name}</Who>
          {(!!a.service || a.kind === "table") && <Text style={s.muted}>{[a.service, a.kind === "table" && `${t("people")}: ${a.party}`].filter(Boolean).join(", ")}</Text>}{!!a.address && <Text style={s.text}>{a.address}</Text>}{!!a.note && <Text style={s.text}>{a.note}</Text>}<Dial phone={a.phone} />
          {nextAppointment(a.status).map((to, i) => <Button key={to} quiet={i > 0} busy={busy} label={t(`go_${to}` as "go_booked")} onPress={() => (a.status === "waitlist" && to === "booked" ? setSeating(a.id) : void move(a, to))} />)}
          {seating === a.id && <Form busy={busy} submit={t("save")} close={() => setSeating(null)} ask={[{ key: "time", label: t("time"), kind: "time" }]} onSubmit={async (v) => { if (await move(a, "booked", v.time)) setSeating(null); }} />}</Card>))}</View>)}
      <Head>{t("bookable")}</Head>
      {data.things.map((r) => <Card key={r.id}><Row strong a={r.name} b={r.isActive ? "" : t("hidden")} /><Text style={s.muted}>{[t(`kind_${r.kind}`), r.kind === "table" && `${t("people")}: ${r.seats}`, r.advancePaise > 0 && formatPaise(r.advancePaise)].filter(Boolean).join(", ")}</Text>
        {!(open === "thing" && editing?.id === r.id) && <Button quiet label={t("edit")} onPress={() => { setEditing(r); setOpen("thing"); }} />}</Card>)}
      {open === "thing" ? <Form key={editing?.id ?? "new"} busy={busy} submit={t("save")} close={() => setOpen(null)} ask={[
        { key: "name", label: t("bookableName"), value: editing?.name, max: 80 }, { key: "kind", label: t("bookKind"), kind: "choice", options: kinds.map((k) => ({ value: k, label: t(`kind_${k}`) })), value: editing?.kind },
        { key: "minutes", label: t("minutes"), kind: "number", value: String(editing?.minutes ?? 30) }, { key: "seats", label: t("seats"), kind: "number", value: String(editing?.seats ?? 1) }, { key: "advance", label: t("advance"), kind: "number", value: String((editing?.advancePaise ?? 0) / 100) },
        ...(data.outlets.length > 1 ? [{ key: "outlet", label: t("outlet"), kind: "choice" as const, options: data.outlets.map((o) => ({ value: o.id, label: o.name })), value: editing?.outletId }] : []), { key: "active", label: t("showCustomers"), kind: "switch", value: editing && !editing.isActive ? "" : "1" }]}
        onSubmit={async (v) => { const body = { name: v.name, kind: v.kind, outletId: v.outlet || editing?.outletId || null, minutes: Number(v.minutes), seats: Number(v.seats) || 1, advancePaise: v.kind === "queue" ? 0 : rupeesToPaise(Number(v.advance)), isActive: v.active === "1" }; if (await run(() => (editing ? api.updateResource(id, editing.id, body) : api.createResource(id, body)))) setOpen(null); }} />
        : <Button quiet label={t("addBookable")} onPress={() => { setEditing(null); setOpen("thing"); }} />}</>}
    </Page>
  );
}
function BookForm({ things, from, busy, close, save }: { things: Resource[]; from: string; busy: boolean; close: () => void; save: (v: unknown) => unknown }) {
  const { api, me, t } = useSession(), id = me?.tenantId ?? "", [what, setWhat] = useState(things[0]!.id), [typed, setTyped] = useState(shownDay(from)), [free, setFree] = useState<string[] | null>(null), [time, setTime] = useState("");
  const thing = things.find((r) => r.id === what)!, day = readDay(typed), queue = thing.kind === "queue", full = !queue && free?.length === 0;
  useEffect(() => { setFree(null); setTime(""); if (queue || !day) return; let live = true; api.freeTimes(id, what, day).then((v) => { if (live) setFree(v.slots); }).catch(() => { if (live) setFree([]); }); return () => { live = false; }; }, [api, id, what, day, queue]);
  const ready = !!day && (queue || !!time || (full && thing.kind === "table"));
  return (
    <View style={[s.panel, { gap: 14, borderColor: C.brand }]}><Text style={s.strong}>{t("bookable")}</Text><Choices label={t("bookable")} value={what} options={things.map((r) => ({ value: r.id, label: r.name }))} onChange={setWhat} />
      <Input label={t("day")} value={typed} onChangeText={setTyped} placeholder="25/12/2026" keyboardType="numbers-and-punctuation" />
      {!day && <Text accessibilityRole="alert" style={s.bad}>{t("invalid")}</Text>}
      {!queue && (full ? <Text style={[s.strong, { color: C.goldInk }]}>{t("noTimes")}</Text> : <><Text style={s.strong}>{t("time")}</Text><Choices label={t("time")} value={time} options={(free ?? []).map((x) => ({ value: x, label: x }))} onChange={setTime} /></>)}
      {ready ? <Form busy={busy} submit={t(full ? "joinWaitlist" : "addBooking")} close={close} ask={[...(thing.kind === "table" ? [{ key: "party", label: t("people"), kind: "number" as const, value: "2" }] : []), { key: "name", label: t("name"), max: 80 }, { key: "phone", label: t("phone"), kind: "phone" }, ...(thing.kind === "home_visit" ? [{ key: "address", label: t("address"), kind: "area" as const, max: 400 }] : []), { key: "note", label: t("notes"), optional: true, max: 500 }]}
        onSubmit={(v) => save({ resourceId: what, day, time: time || null, waitlist: full, party: Number(v.party) || 1, name: v.name, phone: v.phone, address: v.address ?? "", note: v.note, consent: false })} /> : <Button quiet label={t("cancel")} onPress={close} />}</View>
  );
}
