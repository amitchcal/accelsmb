"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { VERTICALS, VERTICAL_PRESETS, rupeesToPaise } from "@accelsmb/core";
import { Field, Note, api, useAction } from "@/components/client";

export function NewClient({ from }: { from: { id: string; name: string; phone: string } | null }) {
  const router = useRouter();
  const { busy, note, run } = useAction();
  const [name, setName] = useState(from?.name ?? "");
  const [slug, setSlug] = useState<string | null>(null);
  const auto = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return (
    <form className="mx-auto grid max-w-xl gap-5" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void run(async () => {
        const { id } = await api.createTenant({ name, slug: slug ?? auto, vertical: f.get("vertical"), ownerName: f.get("ownerName"), ownerPhone: f.get("ownerPhone"), monthlyBudgetPaise: rupeesToPaise(Number(f.get("budget"))), retainerPaise: rupeesToPaise(Number(f.get("retainer"))), prospectId: from?.id ?? null });
        router.push(`/admin/tenants/${id}`);
      }, "Client added");
    }}>
      <h1 className="text-3xl font-bold">Add client</h1>
      {from && <p className="text-muted">From the prospect {from.name}. The figures of its last audit become the client&apos;s &quot;before&quot;.</p>}
      <div className="panel grid gap-5 p-5">
        <Field label="Business name">{(p) => <input {...p} required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Type of business" hint="Sets the usual features. You can switch each one on or off afterwards.">{(p) => <select {...p} name="vertical">{VERTICALS.map((v) => <option key={v} value={v}>{VERTICAL_PRESETS[v].label}</option>)}</select>}</Field>
        <Field label="Short web name" hint="Lowercase letters, numbers and hyphens. Used in the client's web address.">{(p) => <input {...p} required value={slug ?? auto} onChange={(e) => setSlug(e.target.value)} autoCapitalize="none" spellCheck={false} />}</Field>
        <Field label="Owner's name">{(p) => <input {...p} name="ownerName" required minLength={2} />}</Field>
        <Field label="Owner's mobile number" hint="The owner signs in with this number.">{(p) => <input {...p} name="ownerPhone" type="tel" defaultValue={from?.phone} required />}</Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Monthly usage budget (₹)">{(p) => <input {...p} name="budget" type="number" min={0} step="0.01" defaultValue={5000} required />}</Field>
          <Field label="Monthly retainer (₹)">{(p) => <input {...p} name="retainer" type="number" min={0} step="0.01" defaultValue={0} required />}</Field>
        </div>
        <Note note={note} /><button className="btn-main" disabled={busy}>Add client</button>
      </div>
    </form>
  );
}
