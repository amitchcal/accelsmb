export type Role = "agency_admin" | "operator" | "delegated_manager";

export type SupportedLocale = "en" | "hi" | "bn" | "hinglish";

export type VerticalId =
  | "food_chain"
  | "sweet_shop"
  | "gym"
  | "salon"
  | "restaurant"
  | "clinic"
  | "edutech"
  | "lab"
  | "grocery_pharmacy";

export type OrderStatus =
  | "PLACED"
  | "ACKNOWLEDGED"
  | "ACCEPTED"
  | "PACKING"
  | "READY"
  | "OUT"
  | "DELIVERED"
  | "CANCELLED"
  | "REJECTED";

export type PaymentMode = "prepaid" | "cod";

export type PaymentStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "REFUNDED"
  | "COD_AWAITING_CONFIRM"
  | "COD_CONFIRMED";

export type ChannelType = "pwa" | "whatsapp" | "voice" | "pos";

export type DispatchProvider =
  | "inhouse"
  | "porter"
  | "shadowfax"
  | "shiprocket_quick"
  | "borzo"
  | "pidge"
  | "ondc";

export type LeadStage = "new" | "contacted" | "booked" | "won" | "lost";

export interface DelegatedFeatureFlags {
  can_edit_catalog: boolean;
  can_send_broadcast: boolean;
  can_view_analytics: boolean;
  can_manage_staff: boolean;
}

export interface TenantFeatureFlags {
  ordering_enabled: boolean;
  voice_ai_enabled: boolean;
  whatsapp_bot_enabled: boolean;
  cod_enabled: boolean;
  cod_wa_confirm_required: boolean;
  reviews_shield_enabled: boolean;
  seo_module_enabled: boolean;
  delegated_permissions: DelegatedFeatureFlags;
}

export interface BrandConfig {
  primaryColor: string;
  accentColor: string;
  logoUrl?: string;
  tagline: string;
  currency: "INR" | "USD";
}

export interface TenantProfile {
  legalName: string;
  phone: string;
  email: string;
  whatsappNumber: string;
  address: string;
  city: string;
  state: string;
  hours: string;
  about: string;
  gbpReviewUrl?: string;
  fssaiOrRegNo?: string;
}

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  vertical: VerticalId;
  status: "active" | "suspended" | "trial";
  customDomain?: string;
  defaultLocale: SupportedLocale;
  supportedLocales: SupportedLocale[];
  profile: TenantProfile;
  brandConfig: BrandConfig;
  featureFlags: TenantFeatureFlags;
  secretRefs: Record<string, string>;
  whatsappPhoneNumberId?: string;
  bolnaAgentId?: string;
  monthlyRetainerInr: number;
  health: {
    waApi: "ok" | "warn" | "down";
    webhooks: "ok" | "warn" | "down";
    quotaPct: number;
    leadsToday: number;
  };
  createdAt: string;
}

export interface NodeOutlet {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  isHq: boolean;
  status: "active" | "paused" | "closed";
  address: string;
  phone: string;
  lat: number;
  lng: number;
  deliveryRadiusKm: number;
  geofenceGeoJson?: {
    type: "Polygon";
    coordinates: number[][][];
  };
  baseDeliveryFeeInr: number;
  perKmFeeInr: number;
  hours: string;
}

export interface CatalogModifier {
  id: string;
  name: string;
  priceDeltaInr: number;
}

export interface CatalogItem {
  id: string;
  tenantId: string;
  sku: string;
  name: string;
  category: string;
  description: string;
  priceInr: number;
  vegType: "veg" | "non_veg" | "egg" | "na";
  imageUrl?: string;
  isActive: boolean;
  modifiers: CatalogModifier[];
  metadata?: Record<string, unknown>;
}

export interface NodeInventory {
  tenantId: string;
  nodeId: string;
  catalogItemId: string;
  mode: "toggle" | "counted";
  inStock: boolean;
  stockQty?: number;
  overridePriceInr?: number;
  updatedAt: string;
}

export interface OrderLineItem {
  catalogItemId: string;
  name: string;
  qty: number;
  unitPriceInr: number;
  modifiers?: CatalogModifier[];
  lineTotalInr: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  tenantId: string;
  nodeId: string;
  customerName: string;
  customerPhone: string;
  channel: ChannelType;
  sourceTag?: string;
  status: OrderStatus;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  codConfirmed: boolean;
  items: OrderLineItem[];
  subtotalInr: number;
  deliveryFeeInr: number;
  discountInr: number;
  totalInr: number;
  couponCode?: string;
  deliveryAddress?: string;
  deliveryLat?: number;
  deliveryLng?: number;
  etaMinutes?: number;
  version: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Fulfillment {
  id: string;
  tenantId: string;
  orderId: string;
  provider: DispatchProvider;
  externalTrackingId?: string;
  riderToken: string;
  riderName: string;
  riderPhone: string;
  status: "ASSIGNED" | "PICKED_UP" | "OUT_FOR_DELIVERY" | "DELIVERED" | "FAILED";
  otpCode: string;
  proofPhotoUrl?: string;
  lastLat?: number;
  lastLng?: number;
  assignedAt: string;
  deliveredAt?: string;
}

export interface LeadRecord {
  id: string;
  tenantId: string;
  nodeId?: string;
  name: string;
  phone: string;
  email?: string;
  source: string;
  sourceTag?: string;
  stage: LeadStage;
  aiSummary: string;
  handoffMode: "ai" | "human";
  tags: string[];
  estimatedValueInr: number;
  dripTouchCount: number;
  dripPaused: boolean;
  optedOut: boolean;
  lastInteractionAt: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  tenantId: string;
  leadId: string;
  channel: ChannelType;
  direction: "inbound" | "outbound";
  senderType: "customer" | "ai" | "operator" | "system";
  body: string;
  detectedLanguage?: SupportedLocale;
  createdAt: string;
}

export interface OrderEvent {
  id: string;
  tenantId: string;
  orderId: string;
  eventType: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorId: string;
  payload: Record<string, unknown>;
  publishedToBus: boolean;
  createdAt: string;
}

export interface UsageLedgerEntry {
  id: string;
  tenantId: string;
  metricType:
    | "llm_in_tok"
    | "llm_out_tok"
    | "wa_mktg"
    | "wa_utility"
    | "wa_auth"
    | "wa_service"
    | "bolna_min"
    | "sms_otp";
  quantity: number;
  unitCostInr: number;
  totalCostInr: number;
  paidBy: "client" | "agency";
  referenceId?: string;
  recordedAt: string;
}

export interface ReviewRecord {
  id: string;
  tenantId: string;
  nodeId?: string;
  orderId?: string;
  customerName: string;
  customerPhone: string;
  rating: number;
  comment: string;
  status: "open" | "gbp_prompted" | "resolved" | "replied";
  aiReplyDraft?: string;
  createdAt: string;
}

export interface ChangeRequestTicket {
  id: string;
  tenantId: string;
  requestedBy: string;
  priority: "low" | "normal" | "urgent";
  message: string;
  audioUrl?: string;
  status: "open" | "in_progress" | "done";
  createdAt: string;
}

export interface CampaignRecord {
  id: string;
  tenantId: string;
  name: string;
  templateName: string;
  category: "utility" | "marketing";
  segmentTag: string;
  audienceCount: number;
  status: "draft" | "awaiting_owner_approval" | "approved" | "sent";
  createdAt: string;
}
