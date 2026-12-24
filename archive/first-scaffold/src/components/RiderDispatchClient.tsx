"use client";

import { useState } from "react";
import { Bike, CheckCircle2, MapPin, ShieldCheck } from "lucide-react";
import type { Fulfillment, NodeOutlet, Order } from "@/lib/types";

interface Props {
  token: string;
  initialFulfillment: Fulfillment;
  order?: Order;
  node?: NodeOutlet;
}

export function RiderDispatchClient({ token, initialFulfillment, order, node }: Props) {
  const [fulfillment, setFulfillment] = useState<Fulfillment>(initialFulfillment);
  const [otp, setOtp] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function updateStatus(status: "PICKED_UP" | "OUT_FOR_DELIVERY" | "DELIVERED") {
    setMsg(null);
    const res = await fetch(`/api/dispatch/${token}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        otpCode: status === "DELIVERED" ? otp : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return;
    }
    setFulfillment(data.fulfillment);
    setMsg(`Status updated to ${data.fulfillment.status}`);
  }

  const osmUrl =
    order?.deliveryLat && order?.deliveryLng
      ? `https://www.openstreetmap.org/?mlat=${order.deliveryLat}&mlon=${order.deliveryLng}#map=16/${order.deliveryLat}/${order.deliveryLng}`
      : null;

  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <div className="card p-6">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 text-brand-600 font-semibold text-sm">
            <Bike className="h-5 w-5" /> Rider Dispatch PWA
          </div>
          <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
            {fulfillment.status}
          </span>
        </div>

        <h1 className="mt-4 text-xl font-bold text-slate-900">
          {order?.orderNumber ?? "Active Delivery"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Rider: {fulfillment.riderName} ({fulfillment.provider})
        </p>

        <div className="mt-5 space-y-3 text-sm">
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs font-semibold uppercase text-slate-500">Pickup</div>
            <div className="mt-1 font-medium text-slate-900">{node?.name ?? "Outlet"}</div>
            <div className="text-xs text-slate-600">{node?.address}</div>
          </div>
          <div className="rounded-xl bg-teal-50 p-3">
            <div className="text-xs font-semibold uppercase text-teal-700">Drop</div>
            <div className="mt-1 font-medium text-slate-900">{order?.customerName}</div>
            <div className="text-xs text-slate-700">{order?.deliveryAddress}</div>
            {osmUrl && (
              <a
                href={osmUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
              >
                <MapPin className="h-3.5 w-3.5" /> Open Free Leaflet/OSM Map
              </a>
            )}
          </div>
        </div>

        {msg && (
          <div className="mt-4 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-800">
            {msg}
          </div>
        )}

        {fulfillment.status !== "DELIVERED" ? (
          <div className="mt-5 space-y-3">
            <button
              onClick={() => updateStatus("PICKED_UP")}
              className="w-full rounded-xl bg-brand-500 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
            >
              Mark Picked Up
            </button>
            <div className="rounded-xl border border-slate-200 p-3">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <ShieldCheck className="h-4 w-4 text-teal-600" />
                Delivery OTP Proof (demo OTP: {fulfillment.otpCode})
              </label>
              <input
                type="text"
                maxLength={4}
                placeholder="4-digit customer OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-center font-mono text-lg tracking-widest"
              />
              <button
                onClick={() => updateStatus("DELIVERED")}
                className="mt-2 w-full rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
              >
                Verify OTP & Complete Delivery
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-5 w-5" /> Delivered! Proof logged.
          </div>
        )}
      </div>
    </main>
  );
}
