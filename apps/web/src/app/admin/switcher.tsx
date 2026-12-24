"use client";
import { useParams, useRouter } from "next/navigation";
export function Switcher({ clients }: { clients: { id: string; name: string }[] }) {
  const router = useRouter();
  const { id } = useParams<{ id?: string }>();
  return (
    <select aria-label="Go to client" className="field text-ink" value={id ?? ""} onChange={(e) => router.push(e.target.value ? `/admin/tenants/${e.target.value}` : "/admin")}>
      <option value="">All clients</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
}
