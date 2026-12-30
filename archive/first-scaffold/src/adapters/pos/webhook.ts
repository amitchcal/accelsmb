export interface PosBillPayload {
  tenantId: string;
  nodeCode: string;
  posSystem: "petpooja" | "posist" | "marg" | "csv";
  billNumber: string;
  customerName: string;
  customerPhone: string;
  totalInr: number;
  items: Array<{ name: string; qty: number; priceInr: number }>;
}

export function normalizePosBill(payload: PosBillPayload) {
  return {
    tenantId: payload.tenantId,
    nodeCode: payload.nodeCode,
    externalRef: `${payload.posSystem}:${payload.billNumber}`,
    customerName: payload.customerName || "Walk-in Customer",
    customerPhone: payload.customerPhone.replace(/\s+/g, ""),
    totalInr: Math.max(0, Number(payload.totalInr) || 0),
    items: payload.items,
  };
}
