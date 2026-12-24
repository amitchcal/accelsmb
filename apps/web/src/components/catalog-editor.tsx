"use client";
import { useOptimistic, useState, useTransition } from "react";
import { errorKey, formatPaise, rupeesToPaise, translate, type CatalogItem, type Locale } from "@accelsmb/core";
import { Field, Note, Switch, api, useAction } from "./client";
import { useRouter } from "next/navigation";

/** Stock switches for everyone; adding and editing only where the person may. */
export function CatalogEditor({ tenantId, items, canEdit, outletId = null, locale = "en" }: { /** Set to change the stock of one outlet only. */ outletId?: string | null; tenantId: string; items: CatalogItem[]; canEdit: boolean; locale?: Locale }) {
  const t = (k: Parameters<typeof translate>[1]) => translate(locale, k);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<CatalogItem | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const [shown, flip] = useOptimistic(items, (all, c: { id: string; inStock: boolean }) => all.map((i) => (i.id === c.id ? { ...i, ...c } : i)));
  const visible = shown.filter((i) => (canEdit || i.isActive) && `${i.name} ${i.category}`.toLowerCase().includes(q.trim().toLowerCase()));
  const groups = [...new Set(visible.map((i) => i.category))].map((c) => [c, visible.filter((i) => i.category === c)] as const);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{t(canEdit ? "catalog" : "stock")}</h2>{canEdit && <button type="button" className="btn-main" onClick={() => setEditing("new")}>{t("addItem")}</button>}</div>
      {editing && <ItemForm key={editing === "new" ? "new" : editing.id} tenantId={tenantId} item={editing === "new" ? null : editing} close={() => setEditing(null)} locale={locale} />}
      {items.length > 0 && <input type="search" className="field" aria-label={t("searchItems")} placeholder={t("searchItems")} value={q} onChange={(e) => setQ(e.target.value)} />}
      <p role="alert" className="font-semibold text-bad empty:hidden">{error}</p>
      {visible.length === 0 && <p className="panel p-5 text-muted">{items.length ? t("noMatch") : t(canEdit ? "addItem" : "noItems")}</p>}
      {groups.map(([category, list]) => (
        <section key={category}><h3 className="mb-1.5 font-bold text-muted">{category}</h3>
          <ul className="panel divide-y divide-line">{list.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-2 pl-4 pr-2">
              <div className="min-w-0 flex-1"><p className="font-semibold leading-tight">{i.name}{!i.isActive && <span className="ml-2 text-sm font-normal text-muted">{t("hidden")}</span>}</p>
                <p className="text-sm"><span className="tabular-nums text-muted">{formatPaise(i.pricePaise)}</span> · <span className={i.inStock ? "text-brand" : "font-semibold text-bad"}>{t(i.inStock ? "inStock" : "outOfStock")}</span></p></div>
              {canEdit && <button type="button" className="btn px-3 text-brand" aria-label={`${t("edit")}: ${i.name}`} onClick={() => setEditing(i)}>{t("edit")}</button>}
              <Switch on={i.inStock} label={`${i.name}: ${t("inStock")}`} onChange={(inStock) => start(async () => {
                flip({ id: i.id, inStock }); setError(null);
                try { await (outletId ? api.setOutletStock(tenantId, outletId, i.id, inStock) : api.setStock(tenantId, i.id, inStock)); } catch (e) { setError(t(errorKey(e))); }
                start(() => router.refresh());
              })} />
            </li>))}</ul></section>))}
    </div>
  );
}

function ItemForm({ tenantId, item, close, locale }: { tenantId: string; item: CatalogItem | null; close: () => void; locale: Locale }) {
  const { busy, note, run } = useAction(locale);
  const [sizes, setSizes] = useState((item?.attributes.options ?? []).map((o, key) => ({ ...o, key })));
  const t = (k: Parameters<typeof translate>[1]) => translate(locale, k);
  return (
    <form className="panel grid gap-4 border-brand p-5 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const v = { name: f.get("name"), category: f.get("category"), description: f.get("description"), pricePaise: rupeesToPaise(Number(f.get("price"))), isActive: f.get("active") === "on", attributes: { ...item?.attributes, options: sizes.map((s) => ({ label: String(f.get(`size${s.key}`)).trim(), pricePaise: rupeesToPaise(Number(f.get(`cost${s.key}`))) })), cycleDays: Number(f.get("cycle")) || undefined, needsRx: f.get("rx") === "on" } };
      if (await run(() => (item ? api.updateItem(tenantId, item.id, v) : api.createItem(tenantId, v)))) close();
    }}>
      <Field label={t("itemName")}>{(p) => <input {...p} name="name" defaultValue={item?.name} required autoFocus />}</Field>
      <Field label={t("category")}>{(p) => <input {...p} name="category" defaultValue={item?.category} required />}</Field>
      <Field label={t("price")}>{(p) => <input {...p} name="price" type="number" min={0} step="0.01" defaultValue={item ? item.pricePaise / 100 : ""} required />}</Field>
      <label className="flex min-h-11 items-center gap-3 self-end"><input type="checkbox" name="active" defaultChecked={item?.isActive ?? true} className="size-5 accent-brand" />{t("showCustomers")}</label>
      <div className="sm:col-span-2"><Field label={t("description")}>{(p) => <textarea {...p} name="description" rows={2} defaultValue={item?.description} />}</Field></div>
      <div className="grid gap-3 sm:col-span-2">{sizes.length > 0 && <p className="font-semibold">{t("sizes")}</p>}{sizes.map((s) => <div key={s.key} className="grid grid-cols-[1fr_7rem_auto] items-end gap-3"><Field label={t("sizeLabel")}>{(p) => <input {...p} name={`size${s.key}`} defaultValue={s.label} required maxLength={40} />}</Field><Field label={t("price")}>{(p) => <input {...p} name={`cost${s.key}`} type="number" min={0} step="0.01" defaultValue={s.pricePaise ? s.pricePaise / 100 : ""} required />}</Field><button type="button" className="btn px-2 text-bad" onClick={() => setSizes(sizes.filter((x) => x.key !== s.key))}>{t("remove")}</button></div>)}
        {sizes.length < 8 && <button type="button" className="btn-quiet justify-self-start" onClick={() => setSizes([...sizes, { label: "", pricePaise: 0, key: Math.max(0, ...sizes.map((s) => s.key)) + 1 }])}>{t("addSize")}</button>}</div>
      <Field label={`${t("cycleDays")} (${t("optional")})`}>{(p) => <input {...p} name="cycle" type="number" min={1} max={400} defaultValue={item?.attributes.cycleDays ?? ""} />}</Field>
      <label className="flex min-h-11 items-center gap-3 self-end"><input type="checkbox" name="rx" defaultChecked={item?.attributes.needsRx ?? false} className="size-5 accent-brand" />{t("needsRx")}</label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="btn-main" disabled={busy}>{t(item ? "save" : "addItem")}</button><button type="button" className="btn-quiet" onClick={close}>{t("cancel")}</button><Note note={note} /></div>
    </form>
  );
}
