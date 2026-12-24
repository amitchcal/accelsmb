import type { DispatchProvider, Fulfillment, Order } from "../../lib/types.ts";

export interface DispatchAssignmentRequest {
  order: Order;
  riderName?: string;
  riderPhone?: string;
  preferredProvider?: DispatchProvider;
}

export interface DispatchAdapter {
  readonly provider: DispatchProvider;
  createTask(req: DispatchAssignmentRequest): Promise<Fulfillment>;
}

/**
 * Fallback chain: In-house Rider PWA first -> Porter -> Borzo -> Shiprocket Quick -> Shadowfax.
 */
export const DISPATCH_FALLBACK_ORDER: DispatchProvider[] = [
  "inhouse",
  "porter",
  "borzo",
  "shiprocket_quick",
  "shadowfax",
  "pidge",
  "ondc",
];
