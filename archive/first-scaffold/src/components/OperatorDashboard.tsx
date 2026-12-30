"use client";

import { useState } from "react";
import {
  Bell,
  Check,
  MessageSquare,
  PackageCheck,
  Star,
  ToggleLeft,
  ToggleRight,
  UserCheck,
  Bot,
} from "lucide-react";
import { t } from "@/i18n";
import type {
  CatalogItem,
  LeadRecord,
  NodeInventory,
  NodeOutlet,
  Order,
  OrderStatus,
  ReviewRecord,
  SupportedLocale,
} from "@/lib/types";
import type { DailyBriefReport } from "@/core/reporting/roi";

interface Props {
  tenantId: string;
  tenantName: string;
  initialOrders: Order[];
  initialLeads: LeadRecord[];
  initialInventory: NodeInventory[];
  catalog: CatalogItem[];
  nodes: NodeOutlet[];
  reviews: ReviewRecord[];
  dailyBrief: DailyBriefReport;
}

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: "ACCEPTED",
  ACKNOWLEDGED: "ACCEPTED",
  ACCEPTED: "PACKING",
  PACKING: "READY",
  READY: "OUT",
};

export function OperatorDashboard({
  tenantId,
  tenantName,
  initialOrders,
  initialLeads,
  initialInventory,
  catalog,
  nodes,
  reviews,
  dailyBrief,
}: Props) {
  const [tab, setTab] = useState<"orders" | "inbox" | "stock" | "reviews" | "brief">("orders");
  const [locale, setLocale] = useState<SupportedLocale>("en");
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [leads, setLeads] = useState<LeadRecord[]>(initialLeads);
  const [inventory, setInventory] = useState<NodeInventory[]>(initialInventory);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(nodes[0]?.id ?? "");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  async function advanceOrder(order: Order, toStatus: OrderStatus) {
    const res = await fetch(`/api/orders/${order.id}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toStatus,
        expectedVersion: order.version,
        etaMinutes: order.etaMinutes ?? 30,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(`Blocked: ${data.error}`);
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === order.id ? data.order : o)));
    showToast(
      data.fulfillment
        ? `${order.orderNumber} -> ${toStatus} (Rider link: /dispatch/${data.fulfillment.riderToken})`
        : `${order.orderNumber} -> ${toStatus}`
    );
  }

  async function toggleTakeover(lead: LeadRecord) {
    const nextMode = lead.handoffMode === "ai" ? "human" : "ai";
    const res = await fetch("/api/crm", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: lead.id,
        tenantId,
        handoffMode: nextMode,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? data.lead : l)));
      showToast(
        nextMode === "human"
          ? `AI paused for ${lead.name} (Human Takeover active)`
          : `AI resumed for ${lead.name}`
      );
    }
  }

  async function toggleStock(item: CatalogItem) {
    const existing = inventory.find(
      (i) => i.nodeId === selectedNodeId && i.catalogItemId === item.id
    );
    const nextInStock = !(existing?.inStock ?? true);
    const res = await fetch("/api/stock", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tenantId,
        nodeId: selectedNodeId,
        catalogItemId: item.id,
        inStock: nextInStock,
      }),
    });
    if (res.ok) {
      setInventory((prev) =>
        prev.map((i) =>
          i.nodeId === selectedNodeId && i.catalogItemId === item.id
            ? { ...i, inStock: nextInStock }
            : i
        )
      );
      showToast(`${item.name}: ${nextInStock ? "In Stock" : "Out of Stock"}`);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
            Operator & Outlet PWA
          </p>
          <h1 className="text-2xl font-bold text-slate-900">{tenantName}</h1>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={locale}
            onChange={(e) => setLocale(e.target.value as SupportedLocale)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="en">EN</option>
            <option value="hi">HI</option>
            <option value="bn">BN</option>
            <option value="hinglish">Hinglish</option>
          </select>
          <a
            href="/admin/dashboard"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium hover:bg-slate-50"
          >
            Admin
          </a>
        </div>
      </header>

      {toast && (
        <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-900">
          {toast}
        </div>
      )}

      <nav className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {[
          { id: "orders", label: `Orders (${orders.length})`, icon: PackageCheck },
          { id: "inbox", label: `Inbox & CRM (${leads.length})`, icon: MessageSquare },
          { id: "stock", label: t(locale, "inStock"), icon: ToggleRight },
          { id: "reviews", label: `Reviews (${reviews.length})`, icon: Star },
          { id: "brief", label: "9 PM Brief", icon: Bell },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-brand-500 text-white shadow-sm"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {tab === "orders" && (
        <section className="mt-6 space-y-4">
          {orders.map((order) => {
            const nextStatus = NEXT_STATUS[order.status];
            const nodeName = nodes.find((n) => n.id === order.nodeId)?.name ?? order.nodeId;
            return (
              <div key={order.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {order.orderNumber}
                      </span>
                      <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                        {order.status}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        {order.channel}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">
                      {order.customerName} • {order.customerPhone} • {nodeName}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {order.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-slate-900">
                      ₹{order.totalInr.toLocaleString("en-IN")}
                    </div>
                    <div className="text-xs text-slate-500">
                      {order.paymentMode.toUpperCase()} • {order.paymentStatus}
                    </div>
                  </div>
                </div>

                {nextStatus && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      onClick={() => advanceOrder(order, nextStatus)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <Check className="h-3.5 w-3.5" /> Move to {nextStatus}
                    </button>
                    {order.status === "PLACED" && (
                      <button
                        onClick={() => advanceOrder(order, "REJECTED")}
                        className="rounded-xl border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {tab === "inbox" && (
        <section className="mt-6 space-y-4">
          {leads.map((lead) => (
            <div key={lead.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-slate-900">{lead.name}</h3>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {lead.stage}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        lead.handoffMode === "human"
                          ? "bg-amber-50 text-amber-800"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {lead.handoffMode === "human" ? (
                        <UserCheck className="h-3 w-3" />
                      ) : (
                        <Bot className="h-3 w-3" />
                      )}
                      {lead.handoffMode === "human"
                        ? t(locale, "humanTakeover")
                        : t(locale, "aiActive")}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {lead.phone} • Source: {lead.source} • Est. ₹{lead.estimatedValueInr}
                  </p>
                  <p className="mt-2 text-sm text-slate-700">{lead.aiSummary}</p>
                </div>
                <button
                  onClick={() => toggleTakeover(lead)}
                  className="rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600"
                >
                  {lead.handoffMode === "ai" ? t(locale, "takeOverChat") : "Resume AI"}
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {tab === "stock" && (
        <section className="mt-6">
          <div className="mb-4 flex items-center gap-3">
            <label className="text-sm font-medium text-slate-700">Outlet:</label>
            <select
              value={selectedNodeId}
              onChange={(e) => setSelectedNodeId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.code})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-3">
            {catalog.map((item) => {
              const inv = inventory.find(
                (i) => i.nodeId === selectedNodeId && i.catalogItemId === item.id
              );
              const inStock = inv?.inStock ?? true;
              return (
                <div
                  key={item.id}
                  className="card flex items-center justify-between px-5 py-4"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{item.name}</div>
                    <div className="text-xs text-slate-500">
                      {item.category} • ₹{item.priceInr} • {item.vegType}
                    </div>
                  </div>
                  <button
                    onClick={() => toggleStock(item)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                      inStock
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-red-50 text-red-700 border border-red-200"
                    }`}
                  >
                    {inStock ? (
                      <ToggleRight className="h-4 w-4" />
                    ) : (
                      <ToggleLeft className="h-4 w-4" />
                    )}
                    {inStock ? t(locale, "inStock") : t(locale, "outOfStock")}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === "reviews" && (
        <section className="mt-6 space-y-4">
          {reviews.map((r) => (
            <div key={r.id} className="card p-5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{r.customerName}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    r.rating >= 4
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  {r.rating}★ • {r.rating >= 4 ? "Routed to GBP" : "Private Shield Alert"}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-700">{r.comment}</p>
              {r.aiReplyDraft && (
                <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  <strong>AI GBP Reply Draft:</strong> {r.aiReplyDraft}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {tab === "brief" && (
        <section className="mt-6 card p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            {t(locale, "dailyBriefTitle")}
          </h2>
          <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-900 p-5 text-sm text-slate-100 font-mono leading-relaxed">
            {dailyBrief.whatsappText}
          </pre>
        </section>
      )}
    </div>
  );
}
