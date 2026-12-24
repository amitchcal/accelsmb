"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AgencyBrand } from "@accelsmb/core";
import { Field, Note, Switch, api, useAction } from "@/components/client";
export function AgencyForm({ value }: { value: AgencyBrand }) {
  const { busy, note, run } = useAction(), router = useRouter(), [credit, setCredit] = useState(value.showCredit);
  return (
    <form className="panel grid max-w-xl gap-5 p-5" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await run(() => api.saveAgency({ name: f.get("name"), color: f.get("color"), supportPhone: f.get("phone"), showCredit: credit }))) router.refresh(); }}>
      <div><h1 className="text-3xl font-bold">Your agency</h1><p className="text-muted">Your own name on the staff screens and in the small credit on client websites.</p></div>
      <Field label="Agency name">{(p) => <input {...p} name="name" defaultValue={value.name} required minLength={2} maxLength={60} />}</Field><Field label="Colour">{(p) => <input {...p} name="color" type="color" defaultValue={value.color} className="field h-12 p-1" />}</Field><Field label="Support phone" hint="Clients see it on their Requests page.">{(p) => <input {...p} name="phone" type="tel" maxLength={20} defaultValue={value.supportPhone} />}</Field>
      <div className="flex items-center justify-between gap-3"><span>Show the credit on client websites</span><Switch on={credit} label="Show the credit on client websites" onChange={setCredit} /></div>
      <div className="flex flex-wrap items-center gap-4"><button className="btn-main" disabled={busy}>Save agency</button><Note note={note} /></div></form>
  );
}
