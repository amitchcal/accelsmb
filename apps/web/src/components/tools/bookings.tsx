"use client";
import { useEffect, useState } from "react";
import { RESOURCE_KINDS, addDays, dayText, formatPaise, istDay, nextAppointment, rupeesToPaise, timeText, type Appointment, type AppointmentStatus, type Resource, type ResourceKind } from "@accelsmb/core";
import { Field, api } from "@/components/client";
import { Choice, Empty, FormBox, Page, Tag, Text, Who, num, str, useTool, type Ctx } from "./kit";

const TONE: Record<AppointmentStatus, "good" | "wait" | "bad" | "plain"> = { awaiting_payment: "wait", waitlist: "wait", booked: "plain", arrived: "good", serving: "good", done: "plain", no_show: "bad", cancelled: "bad" };
export function Bookings({ ctx }: { ctx: Ctx }) {
  const [day, setDay] = useState(istDay()), [open, setOpen] = useState<"book" | "thing" | null>(null), [editing, setEditing] = useState<Resource | null>(null), [seating, setSeating] = useState<Appointment | null>(null);
  const { t, data, note, busy, run } = useTool(ctx, async () => { const [list, things] = await Promise.all([api.appointments(ctx.tenantId, day), api.resources(ctx.tenantId)]); return { list, things }; }, [ctx.tenantId, day]);
  const move = (a: Appointment, to: AppointmentStatus, time?: string) => run(() => api.moveAppointment(ctx.tenantId, a.id, to, time));
  const groups = data ? data.things.map((r) => [r, data.list.filter((a) => a.resourceId === r.id)] as const).filter(([, l]) => l.length) : [];
  return (
    <Page t={t} title={t("bookings")} note={note} loading={!data} action={!!data?.things.some((r) => r.isActive) && <button type="button" className="btn-main" onClick={() => setOpen("book")}>{t("addBooking")}</button>}>
      <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn-quiet" onClick={() => setDay(addDays(day, -1))}>{t("previousDay")}</button><input type="date" aria-label={t("day")} className="field w-auto" value={day} onChange={(e) => { if (e.target.value) setDay(e.target.value); }} /><button type="button" className="btn-quiet" onClick={() => setDay(addDays(day, 1))}>{t("nextDay")}</button><strong className="ml-auto text-lg">{dayText(day, ctx.locale)}</strong></div>
      {open === "book" && data && <BookForm ctx={ctx} things={data.things.filter((r) => r.isActive)} day={day} busy={busy} close={() => setOpen(null)} save={async (v) => { if (await run(() => api.bookFor(ctx.tenantId, v))) setOpen(null); }} t={t} />}
      {groups.length === 0 && <Empty>{t("noBookings")}</Empty>}
      {groups.map(([r, list]) => <section key={r.id}><h2 className="mb-2 text-xl font-bold">{r.name}</h2><ul className="panel divide-y divide-line">{list.map((a) => (
        <li key={a.id} className="grid grid-cols-[4.75rem_1fr] gap-x-4 gap-y-2 p-4"><strong className="text-xl tabular-nums">{a.queueNumber ?? (a.startsAt ? timeText(a.startsAt, ctx.locale) : "")}</strong>
          <div className="min-w-0"><p className="flex flex-wrap items-center gap-x-3 gap-y-1"><Who ctx={ctx} leadId={a.leadId}>{a.name}</Who><Tag tone={TONE[a.status]}>{t(`ap_${a.status}`)}</Tag></p><p className="text-muted">{[a.service, a.kind === "table" && `${t("people")}: ${a.party}`].filter(Boolean).join(", ")}</p>{a.address && <p>{a.address}</p>}{a.note && <p>{a.note}</p>}<a href={`tel:${a.phone}`} className="inline-flex min-h-11 items-center text-brand underline">{a.phone}</a></div>
          {nextAppointment(a.status).length > 0 && <div className="col-span-2 flex flex-wrap gap-2">{nextAppointment(a.status).map((to, i) => <button key={to} type="button" disabled={busy} className={i === 0 ? "btn-main" : to === "cancelled" || to === "no_show" ? "btn text-bad underline underline-offset-4" : "btn-quiet"} onClick={() => (a.status === "waitlist" && to === "booked" ? setSeating(a) : void move(a, to))}>{t(`go_${to}` as "go_booked")}</button>)}</div>}
          {seating?.id === a.id && <form className="col-span-2 flex flex-wrap items-end gap-3" onSubmit={async (e) => { e.preventDefault(); if (await move(a, "booked", str(new FormData(e.currentTarget), "time"))) setSeating(null); }}><Text label={t("time")} name="time" type="time" autoFocus /><button className="btn-main" disabled={busy}>{t("save")}</button></form>}</li>))}</ul></section>)}
      {data && <section className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{t("bookable")}</h2><button type="button" className="btn-quiet" onClick={() => { setEditing(null); setOpen("thing"); }}>{t("addBookable")}</button></div>
        {open === "thing" && <ThingForm key={editing?.id ?? "new"} ctx={ctx} thing={editing} busy={busy} close={() => setOpen(null)} t={t} save={async (v) => { if (await run(() => (editing ? api.updateResource(ctx.tenantId, editing.id, v) : api.createResource(ctx.tenantId, v)))) setOpen(null); }} />}
        {data.things.length > 0 && <ul className="panel divide-y divide-line">{data.things.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 p-4"><div><p className="font-bold">{r.name}{!r.isActive && <span className="ml-2 font-normal text-bad">{t("hidden")}</span>}</p><p className="text-muted">{[t(`kind_${r.kind}`), r.kind === "table" && `${t("people")}: ${r.seats}`, r.advancePaise > 0 && formatPaise(r.advancePaise)].filter(Boolean).join(", ")}</p></div><button type="button" className="btn-quiet" aria-label={`${t("edit")}: ${r.name}`} onClick={() => { setEditing(r); setOpen("thing"); }}>{t("edit")}</button></li>)}</ul>}</section>}
    </Page>
  );
}
type Form = { busy: boolean; close: () => void; save: (v: unknown) => unknown; t: ReturnType<typeof useTool>["t"]; ctx: Ctx };
function BookForm({ ctx, things, day: from, busy, close, save, t }: Form & { things: Resource[]; day: string }) {
  const [id, setId] = useState(things[0]!.id), [day, setDay] = useState(from), [free, setFree] = useState<{ slots: string[] } | null>(null), thing = things.find((r) => r.id === id)!;
  useEffect(() => { let live = true; if (thing.kind !== "queue") api.freeTimes(ctx.tenantId, id, day).then((v) => { if (live) setFree(v); }).catch(() => { if (live) setFree({ slots: [] }); }); return () => { live = false; }; }, [ctx.tenantId, id, day, thing.kind]);
  const full = thing.kind !== "queue" && free?.slots.length === 0;
  return (
    <FormBox t={t} busy={busy || (full && thing.kind !== "table")} close={close} submit={t(full && thing.kind === "table" ? "joinWaitlist" : "addBooking")} onSubmit={(f) => save({ resourceId: id, day, time: str(f, "time") || null, waitlist: full, party: num(f, "party") || 1, name: str(f, "name"), phone: str(f, "phone"), address: str(f, "address"), note: str(f, "note"), consent: false })}>
      <Choice label={t("bookable")} options={things.map((r) => [r.id, r.name])} value={id} onChange={(v) => { setFree(null); setId(v); }} />
      <Field label={t("day")}>{(p) => <input {...p} type="date" min={istDay()} value={day} onChange={(e) => { if (e.target.value) { setFree(null); setDay(e.target.value); } }} />}</Field>
      {thing.kind !== "queue" && (full ? <p className="self-end pb-2 font-semibold text-gold-ink">{t("noTimes")}</p> : <Choice key={`${id}${day}${free ? 1 : 0}`} label={t("time")} name="time" options={(free?.slots ?? []).map((s) => [s, s])} />)}
      {thing.kind === "table" && <Text label={t("people")} name="party" type="number" min={1} max={thing.seats} value={2} />}
      <Text label={t("name")} name="name" minLength={2} maxLength={80} /><Text label={t("phone")} name="phone" type="tel" />
      {thing.kind === "home_visit" && <Text label={t("address")} name="address" minLength={5} maxLength={400} />}
      <Text label={`${t("notes")} (${t("optional")})`} name="note" required={false} maxLength={500} />
    </FormBox>
  );
}
function ThingForm({ ctx, thing: r, busy, close, save, t }: Form & { thing: Resource | null }) {
  const kinds = RESOURCE_KINDS.filter((k) => k === r?.kind || ctx.features.includes(({ appointment: "bookings", queue: "queue", table: "tables", home_visit: "home_visits", trial: "trials" } as const)[k]));
  const [kind, setKind] = useState<ResourceKind>(r?.kind ?? kinds[0]!);
  return (
    <FormBox t={t} busy={busy} close={close} submit={t("save")} onSubmit={(f) => save({ name: str(f, "name"), kind, outletId: str(f, "outlet") || r?.outletId || null, minutes: num(f, "minutes"), seats: num(f, "seats") || 1, advancePaise: rupeesToPaise(num(f, "advance")), isActive: f.get("active") === "on" })}>
      <Text label={t("bookableName")} name="name" value={r?.name} minLength={2} maxLength={80} autoFocus />
      <Choice label={t("bookKind")} options={kinds.map((k) => [k, t(`kind_${k}`)])} value={kind} onChange={setKind} />
      <Text label={t("minutes")} name="minutes" type="number" min={5} max={480} value={r?.minutes ?? 30} />
      {kind === "table" && <Text label={t("seats")} name="seats" type="number" min={1} max={100} value={r?.seats ?? 4} />}
      {kind !== "queue" && <Text label={t("advance")} name="advance" type="number" min={0} step="0.01" value={(r?.advancePaise ?? 0) / 100} />}
      {ctx.outlets.length > 1 && !ctx.outletId && <Choice label={t("outlet")} name="outlet" options={ctx.outlets.map((o) => [o.id, o.name])} value={r?.outletId} />}
      <label className="flex min-h-11 items-center gap-3 self-end"><input type="checkbox" name="active" defaultChecked={r?.isActive ?? true} className="size-5 accent-brand" />{t("showCustomers")}</label>
    </FormBox>
  );
}
