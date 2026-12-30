import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Image, Switch, Text, View, type KeyboardTypeOptions } from "react-native";
import { useRouter } from "expo-router";
import { errorKey, type Api, type Lead, type MessageKey } from "@accelsmb/core";
import { useSession } from "@/session";
import { Button, C, Choices, Input, Screen, s, useLoad } from "@/ui";

type T = (k: MessageKey) => string;
/** Loads one tool's data, runs its changes, and loads again after each one. `dep` changes when it must load something else. */
export function useTool<D>(load: (api: Api, tenantId: string) => Promise<D>, dep = "") {
  const { api, me, t, locale } = useSession(), id = me?.tenantId ?? "";
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller names what the loading depends on
  const state = useLoad(useCallback(() => load(api, id), [api, id, dep]));
  const [busy, setBusy] = useState(false), [note, setNote] = useState<{ ok: boolean; key: MessageKey } | null>(null);
  const run = async (work: () => Promise<unknown>, done: MessageKey = "saved") => {
    setBusy(true); setNote(null);
    try { await work(); setNote({ ok: true, key: done }); await state.refresh(); return true; } catch (e) { setNote({ ok: false, key: errorKey(e) }); await state.refresh(); return false; } finally { setBusy(false); }
  };
  return { api, id, me, t, locale, state, data: state.data, busy, run, note, can: (c: NonNullable<typeof me>["capabilities"][number]) => !!me?.capabilities.includes(c), has: (f: NonNullable<typeof me>["features"][number]) => !!me?.features.includes(f) };
}
type Tooling = { state: Parameters<typeof Screen>[0]["state"]; note: { ok: boolean; key: MessageKey } | null; t: T };
export const Note = ({ note, t }: Pick<Tooling, "note" | "t">) => note && <Text accessibilityRole="alert" style={note.ok ? [s.strong, { color: C.brand }] : s.bad}>{t(note.key)}</Text>;
export const Page = ({ tool, children }: { tool: Tooling; children: ReactNode }) => <Screen state={tool.state}><Note note={tool.note} t={tool.t} />{children}</Screen>;
export const Head = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" style={[s.strong, { fontSize: 19, lineHeight: 28, marginTop: 8 }]}>{children}</Text>;
export const Empty = ({ children }: { children: ReactNode }) => <Text style={[s.panel, s.muted]}>{children}</Text>;
export const Card = ({ tone, children }: { tone?: "wait" | "bad"; children: ReactNode }) => <View style={[s.panel, { gap: 8 }, tone && { borderColor: tone === "bad" ? C.bad : C.gold }]}>{children}</View>;
export const Row = ({ a, b, strong }: { a: ReactNode; b: ReactNode; strong?: boolean }) => <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}><Text style={[strong ? s.strong : s.text, { flexShrink: 1 }]}>{a}</Text><Text style={[strong ? s.strong : s.text, { flexShrink: 1, textAlign: "right" }]}>{b}</Text></View>;
export const State = ({ tone, children }: { tone: "good" | "wait" | "bad" | "plain"; children: ReactNode }) => <Text style={[s.strong, { color: { good: C.brand, wait: C.goldInk, bad: C.bad, plain: C.muted }[tone] }]}>{children}</Text>;
export const Toggle = ({ label, on, busy, onChange }: { label: string; on: boolean; busy?: boolean; onChange: (on: boolean) => void }) => <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 48 }}><Text style={[s.text, { flex: 1 }]}>{label}</Text><Switch accessibilityLabel={label} value={on} disabled={busy} onValueChange={onChange} trackColor={{ true: C.brand, false: C.control }} thumbColor="#fff" /></View>;
export function Who({ leadId, children }: { leadId: string | null; children: string }) {
  const router = useRouter();
  return <Text {...(leadId ? { accessibilityRole: "link" as const, onPress: () => router.push({ pathname: "/customer/[id]", params: { id: leadId } }) } : {})} style={[s.strong, !!leadId && { textDecorationLine: "underline" }]}>{children}</Text>;
}
/** A private picture. It is fetched with the person's own sign-in, never from an open address. */
export function Picture({ path, label }: { path: string; label: string }) {
  const { api, t } = useSession(), [uri, setUri] = useState<string | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    api.file(path).then((b) => { const r = new FileReader(); r.onload = () => { if (live) setUri(String(r.result)); }; r.onerror = () => { if (live) setFailed(true); }; r.readAsDataURL(b); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [api, path]);
  return failed ? <Text style={s.bad}>{t("failed")}</Text> : uri ? <Image source={{ uri }} accessibilityLabel={label} resizeMode="contain" style={{ width: "100%", height: 280, borderRadius: 8, backgroundColor: C.bg }} /> : <Text style={s.muted}>{t("loading")}</Text>;
}

export interface Ask { key: string; label: string; kind?: "text" | "area" | "number" | "date" | "time" | "phone" | "email" | "choice" | "switch" | "person" | "secret"; options?: { value: string; label: string }[]; value?: string; optional?: boolean; max?: number }
const KEYS: Partial<Record<NonNullable<Ask["kind"]>, KeyboardTypeOptions>> = { number: "decimal-pad", date: "numbers-and-punctuation", time: "numbers-and-punctuation", phone: "phone-pad", email: "email-address" };
export const shownDay = (iso: string) => iso.split("-").reverse().join("/");
/** 25/12/2026 becomes 2026-12-25. Anything that is not a real day gives null. */
export function readDay(v: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`, d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}
/** A form made from a list of questions. Days come back as 2026-12-25; a switch comes back as "1" or "". */
export function Form({ ask, submit, busy, onSubmit, close, onChange, children }: { ask: Ask[]; submit: string; busy: boolean; onSubmit: (v: Record<string, string>) => unknown; close?: () => void; onChange?: (key: string, v: string) => void; children?: ReactNode }) {
  const { t } = useSession(), [typed, setTyped] = useState<Record<string, string>>({}), [wrong, setWrong] = useState<string[]>([]);
  const of = (a: Ask) => typed[a.key] ?? (a.kind === "date" && a.value ? shownDay(a.value) : a.value ?? (a.kind === "choice" ? a.options?.[0]?.value ?? "" : ""));
  const set = (k: string, v: string) => { setTyped((x) => ({ ...x, [k]: v })); setWrong((x) => x.filter((y) => y !== k)); onChange?.(k, v); };
  const send = () => {
    const out: Record<string, string> = {}, bad: string[] = [];
    for (const a of ask) {
      const v = of(a).trim();
      if (!v) { if (!a.optional && a.kind !== "switch") bad.push(a.key); out[a.key] = ""; continue; }
      if (a.kind === "date") { const day = readDay(v); if (day) out[a.key] = day; else bad.push(a.key); }
      else if (a.kind === "number" && !Number.isFinite(Number(v))) bad.push(a.key);
      else if (a.kind === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) bad.push(a.key);
      else out[a.key] = v;
    }
    setWrong(bad);
    if (!bad.length) void onSubmit(out);
  };
  return (
    <View style={[s.panel, { gap: 14, borderColor: C.brand }]}>{ask.map((a) => { const label = a.optional ? `${a.label} (${t("optional")})` : a.label, v = of(a); return (
      <View key={a.key} style={{ gap: 6 }}>
        {a.kind === "choice" ? <><Text style={s.strong}>{label}</Text><Choices label={label} value={v} options={a.options ?? []} onChange={(x) => set(a.key, x)} /></>
          : a.kind === "switch" ? <Toggle label={label} on={v === "1"} onChange={(on) => set(a.key, on ? "1" : "")} />
          : a.kind === "person" ? <Person value={v} onChange={(x) => set(a.key, x)} />
          : <Input label={label} value={v} onChangeText={(x) => set(a.key, x)} keyboardType={KEYS[a.kind ?? "text"] ?? "default"} multiline={a.kind === "area"} maxLength={a.max ?? 200} autoCapitalize={a.kind === "email" || a.kind === "secret" ? "none" : "sentences"} secureTextEntry={a.kind === "secret"} {...(a.kind === "date" ? { placeholder: "25/12/2026" } : a.kind === "time" ? { placeholder: "18:30" } : {})} />}
        {wrong.includes(a.key) && <Text accessibilityRole="alert" style={s.bad}>{t("invalid")}</Text>}
      </View>); })}{children}
      <Button label={submit} busy={busy} onPress={send} />{close && <Button quiet label={t("cancel")} onPress={close} />}</View>
  );
}
/** Finds a customer by name or number. */
function Person({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { api, me, t } = useSession(), id = me?.tenantId ?? "", [all, setAll] = useState<Lead[]>([]), [q, setQ] = useState("");
  useEffect(() => { let live = true; api.leads(id).then((l) => { if (live) setAll(l.filter((x) => x.phone)); }).catch(() => {}); return () => { live = false; }; }, [api, id]);
  const digits = q.replace(/\D/g, ""), chosen = all.find((l) => l.id === value), found = all.filter((l) => l.id !== value && (!q.trim() || l.name.toLowerCase().includes(q.trim().toLowerCase()) || (digits.length > 2 && l.phone!.includes(digits)))).slice(0, 6);
  return <><Input label={t("searchCustomers")} value={q} onChangeText={setQ} /><Text style={s.strong}>{t("chooseCustomer")}</Text><Choices label={t("customer")} value={value} options={(chosen ? [chosen, ...found] : found).map((l) => ({ value: l.id, label: l.name || l.phone! }))} onChange={onChange} /></>;
}
export function OutletPick({ value, outlets, onChange }: { value: string; outlets: { id: string; name: string }[]; onChange: (id: string) => void }) { const { t } = useSession(); return outlets.length > 1 ? <Choices label={t("outlet")} value={value} options={outlets.map((o) => ({ value: o.id, label: o.name }))} onChange={onChange} /> : null; }
/** The outlets this person may see: their own one, or all of them. */
export const myOutlets = async (api: Api, id: string, own: string | null | undefined) => (await api.outlets(id).catch(() => [])).filter((o) => o.isActive && (!own || o.id === own)).map((o) => ({ id: o.id, name: o.name }));
