"use client";

import { useState } from "react";
import { Minus, Plus, ShoppingBag, CheckCircle2, MapPin } from "lucide-react";
import type { CatalogItem } from "@/lib/types";

interface Props {
  tenantId: string;
  tenantName: string;
  catalog: CatalogItem[];
}

export function StorefrontOrdering({ tenantId, tenantName, catalog }: Props) {
  const [vegOnly, setVegOnly] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("+91");
  const [address, setAddress] = useState("Park Street, Kolkata");
  const [paymentMode, setPaymentMode] = useState<"prepaid" | "cod">("prepaid");
  const [coupon, setCoupon] = useState("DIRECT50");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    orderNumber: string;
    totalInr: number;
    nodeName: string;
    paymentMode: string;
    checkoutUrl?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visibleItems = catalog.filter(
    (c) => c.isActive && (!vegOnly || c.vegType === "veg")
  );

  const updateQty = (id: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  const subtotal = Object.entries(cart).reduce((sum, [id, qty]) => {
    const item = catalog.find((c) => c.id === id);
    return sum + (item ? item.priceInr * qty : 0);
  }, 0);

  async function placeOrder() {
    setError(null);
    if (subtotal === 0) {
      setError("Add at least one item to your cart.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          customerName: customerName || "Guest Customer",
          customerPhone,
          channel: "pwa",
          paymentMode,
          deliveryAddress: address,
          // Default demo pin in central Kolkata (within Park Street radius)
          deliveryLat: 22.5512,
          deliveryLng: 88.3531,
          couponCode: coupon || undefined,
          items: Object.entries(cart).map(([catalogItemId, qty]) => ({
            catalogItemId,
            qty,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not place order");
        return;
      }
      setResult({
        orderNumber: data.order.orderNumber,
        totalInr: data.order.totalInr,
        nodeName: data.assignedNode.name,
        paymentMode: data.order.paymentMode,
        checkoutUrl: data.paymentLink?.checkoutUrl,
      });
      setCart({});
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Order Direct — {tenantName}
          </h1>
          <p className="text-sm text-slate-600">
            Zero aggregator commission • Server-side geofencing & pricing (FC-02, FC-03, FC-05)
          </p>
        </div>
        <button
          onClick={() => setVegOnly((v) => !v)}
          className={`rounded-full px-4 py-2 text-xs font-semibold border transition ${
            vegOnly
              ? "border-emerald-600 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          {vegOnly ? "✓ Veg Only" : "Veg Only"}
        </button>
      </div>

      {result && (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            Order {result.orderNumber} placed!
          </div>
          <p className="mt-1 text-sm">
            Assigned outlet: <strong>{result.nodeName}</strong> • Total: ₹{result.totalInr} • Mode:{" "}
            {result.paymentMode.toUpperCase()}
            {result.paymentMode === "cod"
              ? " (WhatsApp tap-to-confirm sent before cooking!)"
              : ""}
          </p>
          {result.checkoutUrl && (
            <p className="mt-2 text-xs font-mono text-emerald-800">
              Payment link (demo): {result.checkoutUrl}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2 space-y-3">
          {visibleItems.map((item) => {
            const qty = cart[item.id] ?? 0;
            return (
              <div key={item.id} className="card p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block h-3 w-3 rounded-sm border ${
                        item.vegType === "veg"
                          ? "border-emerald-600 bg-emerald-500"
                          : "border-red-600 bg-red-500"
                      }`}
                    />
                    <h3 className="font-semibold text-slate-900">{item.name}</h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{item.description}</p>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">₹{item.priceInr}</p>
                </div>
                <div className="flex items-center gap-2">
                  {qty === 0 ? (
                    <button
                      onClick={() => updateQty(item.id, 1)}
                      className="rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600"
                    >
                      Add
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-2 py-1">
                      <button onClick={() => updateQty(item.id, -1)} className="p-1">
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-sm font-bold w-4 text-center">{qty}</span>
                      <button onClick={() => updateQty(item.id, 1)} className="p-1">
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <aside className="card p-5 h-fit sticky top-6">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <ShoppingBag className="h-4 w-4 text-brand-500" /> Your Direct Cart
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <input
              type="text"
              placeholder="Your Name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              placeholder="+919830011223"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
              <MapPin className="h-4 w-4 text-teal-600 shrink-0" />
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full text-sm outline-none"
              />
            </div>
            <input
              type="text"
              placeholder="Coupon (DIRECT50)"
              value={coupon}
              onChange={(e) => setCoupon(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
            />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPaymentMode("prepaid")}
                className={`rounded-xl py-2 font-semibold border ${
                  paymentMode === "prepaid"
                    ? "bg-brand-50 border-brand-500 text-brand-700"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                Razorpay UPI
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode("cod")}
                className={`rounded-xl py-2 font-semibold border ${
                  paymentMode === "cod"
                    ? "bg-brand-50 border-brand-500 text-brand-700"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                COD (WA Guard)
              </button>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 flex justify-between text-sm font-semibold">
            <span>Items Subtotal</span>
            <span>₹{subtotal}</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Delivery fee & DIRECT50 discount verified server-side.
          </p>

          <button
            disabled={submitting}
            onClick={placeOrder}
            className="mt-4 w-full rounded-xl bg-teal-600 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {submitting ? "Placing Order..." : "Place Direct Order"}
          </button>
        </aside>
      </div>
    </div>
  );
}
