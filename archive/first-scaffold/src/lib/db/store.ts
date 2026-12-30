import crypto from "node:crypto";
import { createUsageEntry } from "../../core/metering.ts";
import type {
  CampaignRecord,
  CatalogItem,
  ChangeRequestTicket,
  ChatMessage,
  Fulfillment,
  LeadRecord,
  NodeInventory,
  NodeOutlet,
  Order,
  OrderEvent,
  ReviewRecord,
  Tenant,
  UsageLedgerEntry,
} from "../types.ts";

export interface MemoryState {
  tenants: Tenant[];
  nodes: NodeOutlet[];
  catalog: CatalogItem[];
  inventory: NodeInventory[];
  orders: Order[];
  fulfillments: Fulfillment[];
  leads: LeadRecord[];
  messages: ChatMessage[];
  orderEvents: OrderEvent[];
  usageLedger: UsageLedgerEntry[];
  reviews: ReviewRecord[];
  changeRequests: ChangeRequestTicket[];
  campaigns: CampaignRecord[];
  idempotencyKeys: Set<string>;
}

const now = () => new Date().toISOString();

function createInitialState(): MemoryState {
  const spiceId = "tenant-spicecraft";
  const salonId = "tenant-glowgrace";

  const tenants: Tenant[] = [
    {
      id: spiceId,
      slug: "spicecraft",
      name: "SpiceCraft Kitchen",
      vertical: "food_chain",
      status: "active",
      customDomain: "order.spicecraft.in",
      defaultLocale: "en",
      supportedLocales: ["en", "hi", "bn", "hinglish"],
      profile: {
        legalName: "SpiceCraft Hospitality Pvt. Ltd.",
        phone: "+91 98300 11223",
        email: "care@spicecraft.in",
        whatsappNumber: "+91 98300 11223",
        address: "18 Park Street, Kolkata 700016",
        city: "Kolkata",
        state: "West Bengal",
        hours: "Daily 11:00 AM – 11:30 PM IST",
        about:
          "3-outlet Kolkata biryani, kebab, and North Indian Q-commerce kitchen delivering direct with zero aggregator commission.",
        gbpReviewUrl: "https://g.page/r/spicecraft-kolkata/review",
        fssaiOrRegNo: "12824019001234",
      },
      brandConfig: {
        primaryColor: "#4e5b92",
        accentColor: "#0d9488",
        tagline: "Royal Kolkata Biryani, Direct to Your Door in 35 Mins",
        currency: "INR",
      },
      featureFlags: {
        ordering_enabled: true,
        voice_ai_enabled: true,
        whatsapp_bot_enabled: true,
        cod_enabled: true,
        cod_wa_confirm_required: true,
        reviews_shield_enabled: true,
        seo_module_enabled: true,
        delegated_permissions: {
          can_edit_catalog: true,
          can_send_broadcast: false,
          can_view_analytics: true,
          can_manage_staff: false,
        },
      },
      secretRefs: {
        razorpay: "projects/accelsmb/secrets/spicecraft-rzp",
        whatsapp: "projects/accelsmb/secrets/spicecraft-wa",
      },
      whatsappPhoneNumberId: "1000012345",
      bolnaAgentId: "bolna-spicecraft-01",
      monthlyRetainerInr: 18000,
      health: { waApi: "ok", webhooks: "ok", quotaPct: 42, leadsToday: 19 },
      createdAt: "2026-12-01T08:00:00Z",
    },
    {
      id: salonId,
      slug: "glowgrace",
      name: "Glow & Grace Salon",
      vertical: "salon",
      status: "trial",
      customDomain: "book.glowgrace.in",
      defaultLocale: "en",
      supportedLocales: ["en", "hi", "bn"],
      profile: {
        legalName: "Glow & Grace Studio",
        phone: "+91 98300 44556",
        email: "hello@glowgrace.in",
        whatsappNumber: "+91 98300 44556",
        address: "Salt Lake Sector V, Kolkata 700091",
        city: "Kolkata",
        state: "West Bengal",
        hours: "Tue–Sun 10:30 AM – 8:30 PM IST",
        about:
          "Unisex hair, skin, and bridal studio offering instant WhatsApp appointment booking and stylist slot reminders.",
        gbpReviewUrl: "https://g.page/r/glowgrace-salon/review",
      },
      brandConfig: {
        primaryColor: "#7c3aed",
        accentColor: "#ec4899",
        tagline: "Effortless Salon Booking & Bridal Consultations",
        currency: "INR",
      },
      featureFlags: {
        ordering_enabled: false,
        voice_ai_enabled: true,
        whatsapp_bot_enabled: true,
        cod_enabled: false,
        cod_wa_confirm_required: false,
        reviews_shield_enabled: true,
        seo_module_enabled: true,
        delegated_permissions: {
          can_edit_catalog: true,
          can_send_broadcast: false,
          can_view_analytics: true,
          can_manage_staff: false,
        },
      },
      secretRefs: {},
      whatsappPhoneNumberId: "1000099988",
      bolnaAgentId: "bolna-glowgrace-01",
      monthlyRetainerInr: 9500,
      health: { waApi: "warn", webhooks: "ok", quotaPct: 84, leadsToday: 7 },
      createdAt: "2026-12-15T08:00:00Z",
    },
  ];

  const nodes: NodeOutlet[] = [
    {
      id: "node-park",
      tenantId: spiceId,
      code: "PKST",
      name: "Park Street Flagship (HQ)",
      isHq: true,
      status: "active",
      address: "18 Park Street, Kolkata 700016",
      phone: "+91 98300 11223",
      lat: 22.5535,
      lng: 88.3522,
      deliveryRadiusKm: 6,
      baseDeliveryFeeInr: 30,
      perKmFeeInr: 10,
      hours: "11:00 AM – 11:30 PM",
    },
    {
      id: "node-saltlake",
      tenantId: spiceId,
      code: "SLK5",
      name: "Salt Lake Sector V",
      isHq: false,
      status: "active",
      address: "EP Block, Sector V, Salt Lake, Kolkata 700091",
      phone: "+91 98300 11224",
      lat: 22.5736,
      lng: 88.4331,
      deliveryRadiusKm: 5.5,
      baseDeliveryFeeInr: 35,
      perKmFeeInr: 10,
      hours: "11:00 AM – 11:00 PM",
    },
    {
      id: "node-ballygunge",
      tenantId: spiceId,
      code: "BLYG",
      name: "Ballygunge Phari",
      isHq: false,
      status: "active",
      address: "42 Gariahat Road, Kolkata 700019",
      phone: "+91 98300 11225",
      lat: 22.5251,
      lng: 88.3652,
      deliveryRadiusKm: 5,
      baseDeliveryFeeInr: 30,
      perKmFeeInr: 10,
      hours: "11:30 AM – 11:30 PM",
    },
    {
      id: "node-gg-hq",
      tenantId: salonId,
      code: "GG01",
      name: "Salt Lake Studio (HQ)",
      isHq: true,
      status: "active",
      address: "Salt Lake Sector V, Kolkata 700091",
      phone: "+91 98300 44556",
      lat: 22.573,
      lng: 88.431,
      deliveryRadiusKm: 4,
      baseDeliveryFeeInr: 0,
      perKmFeeInr: 0,
      hours: "10:30 AM – 8:30 PM",
    },
  ];

  const catalog: CatalogItem[] = [
    {
      id: "item-biryani-mutton",
      tenantId: spiceId,
      sku: "SC-BM-01",
      name: "Royal Mutton Biryani",
      category: "Biryani",
      description: "Slow-cooked Kolkata mutton biryani with saffron rice, tender potato & egg.",
      priceInr: 340,
      vegType: "non_veg",
      isActive: true,
      modifiers: [
        { id: "mod-extra-alu", name: "Extra Potato", priceDeltaInr: 25 },
        { id: "mod-raita", name: "Burhani Raita", priceDeltaInr: 45 },
      ],
    },
    {
      id: "item-biryani-chicken",
      tenantId: spiceId,
      sku: "SC-BC-01",
      name: "Classic Chicken Biryani",
      category: "Biryani",
      description: "Aromatic basmati rice layered with juicy chicken, potato & house masala.",
      priceInr: 260,
      vegType: "non_veg",
      isActive: true,
      modifiers: [
        { id: "mod-extra-egg", name: "Extra Egg", priceDeltaInr: 20 },
        { id: "mod-raita", name: "Burhani Raita", priceDeltaInr: 45 },
      ],
    },
    {
      id: "item-biryani-veg",
      tenantId: spiceId,
      sku: "SC-BV-01",
      name: "Subz Dum Biryani",
      category: "Biryani",
      description: "Seasonal vegetables, paneer cubes & saffron basmati cooked on dum.",
      priceInr: 210,
      vegType: "veg",
      isActive: true,
      modifiers: [{ id: "mod-raita", name: "Burhani Raita", priceDeltaInr: 45 }],
    },
    {
      id: "item-paneer-tikka",
      tenantId: spiceId,
      sku: "SC-PT-01",
      name: "Smoky Paneer Tikka",
      category: "Kebabs",
      description: "Char-grilled cottage cheese skewers marinated in Kashmiri chili & curd.",
      priceInr: 240,
      vegType: "veg",
      isActive: true,
      modifiers: [{ id: "mod-mint", name: "Extra Mint Chutney", priceDeltaInr: 20 }],
    },
    {
      id: "item-chicken-chaap",
      tenantId: spiceId,
      sku: "SC-CC-01",
      name: "Awadhi Chicken Chaap",
      category: "Curries",
      description: "Rich cashew & poppy-seed slow-braised chicken leg quarter.",
      priceInr: 230,
      vegType: "non_veg",
      isActive: true,
      modifiers: [],
    },
    {
      id: "item-firni",
      tenantId: spiceId,
      sku: "SC-DS-01",
      name: "Saffron Shahi Firni",
      category: "Desserts",
      description: "Chilled clay-pot rice pudding topped with pistachios & rose petals.",
      priceInr: 110,
      vegType: "veg",
      isActive: true,
      modifiers: [],
    },
  ];

  const inventory: NodeInventory[] = nodes
    .filter((n) => n.tenantId === spiceId)
    .flatMap((n) =>
      catalog.map((item) => ({
        tenantId: spiceId,
        nodeId: n.id,
        catalogItemId: item.id,
        mode: "toggle" as const,
        inStock: !(n.id === "node-saltlake" && item.id === "item-firni"),
        updatedAt: now(),
      }))
    );

  const orders: Order[] = [
    {
      id: "ord-1001",
      orderNumber: "SC-1001",
      tenantId: spiceId,
      nodeId: "node-park",
      customerName: "Ananya Sen",
      customerPhone: "+919831100001",
      channel: "pwa",
      sourceTag: "qr_box",
      status: "PLACED",
      paymentMode: "prepaid",
      paymentStatus: "PAID",
      codConfirmed: false,
      items: [
        { catalogItemId: "item-biryani-mutton", name: "Royal Mutton Biryani", qty: 2, unitPriceInr: 340, lineTotalInr: 680 },
        { catalogItemId: "item-firni", name: "Saffron Shahi Firni", qty: 1, unitPriceInr: 110, lineTotalInr: 110 },
      ],
      subtotalInr: 790,
      deliveryFeeInr: 30,
      discountInr: 0,
      totalInr: 820,
      deliveryAddress: "14 Camac Street, Kolkata",
      deliveryLat: 22.5498,
      deliveryLng: 88.3526,
      etaMinutes: 35,
      version: 1,
      createdAt: "2026-12-24T08:10:00Z",
      updatedAt: "2026-12-24T08:10:00Z",
    },
    {
      id: "ord-1002",
      orderNumber: "SC-1002",
      tenantId: spiceId,
      nodeId: "node-saltlake",
      customerName: "Rahul Banerjee",
      customerPhone: "+919831100002",
      channel: "whatsapp",
      sourceTag: "wa_reorder",
      status: "OUT",
      paymentMode: "cod",
      paymentStatus: "COD_CONFIRMED",
      codConfirmed: true,
      items: [
        { catalogItemId: "item-biryani-chicken", name: "Classic Chicken Biryani", qty: 2, unitPriceInr: 260, lineTotalInr: 520 },
      ],
      subtotalInr: 520,
      deliveryFeeInr: 45,
      discountInr: 50,
      totalInr: 515,
      couponCode: "DIRECT50",
      deliveryAddress: "DLF IT Park, Sector V, Kolkata",
      deliveryLat: 22.5785,
      deliveryLng: 88.436,
      etaMinutes: 18,
      version: 5,
      createdAt: "2026-12-24T07:40:00Z",
      updatedAt: "2026-12-24T08:02:00Z",
    },
    {
      id: "ord-1003",
      orderNumber: "SC-1003",
      tenantId: spiceId,
      nodeId: "node-ballygunge",
      customerName: "Priya Mukherjee",
      customerPhone: "+919831100003",
      channel: "voice",
      sourceTag: "bolna_inbound",
      status: "DELIVERED",
      paymentMode: "prepaid",
      paymentStatus: "PAID",
      codConfirmed: false,
      items: [
        { catalogItemId: "item-biryani-veg", name: "Subz Dum Biryani", qty: 1, unitPriceInr: 210, lineTotalInr: 210 },
        { catalogItemId: "item-paneer-tikka", name: "Smoky Paneer Tikka", qty: 1, unitPriceInr: 240, lineTotalInr: 240 },
      ],
      subtotalInr: 450,
      deliveryFeeInr: 30,
      discountInr: 0,
      totalInr: 480,
      deliveryAddress: "Ballygunge Circular Rd, Kolkata",
      deliveryLat: 22.527,
      deliveryLng: 88.361,
      etaMinutes: 30,
      version: 6,
      createdAt: "2026-12-24T06:20:00Z",
      updatedAt: "2026-12-24T06:58:00Z",
    },
  ];

  const fulfillments: Fulfillment[] = [
    {
      id: "ful-demo-1002",
      tenantId: spiceId,
      orderId: "ord-1002",
      provider: "inhouse",
      riderToken: "rider-demo-token",
      riderName: "Subhankar Das",
      riderPhone: "+91 98300 77889",
      status: "OUT_FOR_DELIVERY",
      otpCode: "4821",
      lastLat: 22.5758,
      lastLng: 88.4342,
      assignedAt: "2026-12-24T07:55:00Z",
    },
  ];

  const leads: LeadRecord[] = [
    {
      id: "lead-1",
      tenantId: spiceId,
      nodeId: "node-park",
      name: "Ritwik Ghosh",
      phone: "+919831122334",
      source: "whatsapp",
      sourceTag: "qr_flyer",
      stage: "new",
      aiSummary: "Asked about 40-pax corporate catering quote for New Year Eve; wants Veg + Mutton biryani trays.",
      handoffMode: "human",
      tags: ["catering", "high_ticket"],
      estimatedValueInr: 18500,
      dripTouchCount: 0,
      dripPaused: true,
      optedOut: false,
      lastInteractionAt: "2026-12-24T08:15:00Z",
      createdAt: "2026-12-24T08:12:00Z",
    },
    {
      id: "lead-2",
      tenantId: spiceId,
      nodeId: "node-saltlake",
      name: "Sneha Roy",
      phone: "+919831122335",
      source: "voice",
      sourceTag: "missed_call",
      stage: "contacted",
      aiSummary: "Missed call recovered in 4s via WA template; enquired about Sector V delivery radius.",
      handoffMode: "ai",
      tags: ["missed_call"],
      estimatedValueInr: 650,
      dripTouchCount: 1,
      dripPaused: false,
      optedOut: false,
      lastInteractionAt: "2026-12-24T07:50:00Z",
      createdAt: "2026-12-24T07:45:00Z",
    },
    {
      id: "lead-3",
      tenantId: spiceId,
      nodeId: "node-ballygunge",
      name: "Sourav Das",
      phone: "+919831122336",
      source: "meta_ads",
      sourceTag: "christmas_reel",
      stage: "booked",
      aiSummary: "Redeemed DIRECT50 box QR coupon; scheduled family dinner order for 8 PM.",
      handoffMode: "ai",
      tags: ["qr_club", "repeat"],
      estimatedValueInr: 1450,
      dripTouchCount: 0,
      dripPaused: false,
      optedOut: false,
      lastInteractionAt: "2026-12-24T06:40:00Z",
      createdAt: "2026-12-24T06:10:00Z",
    },
  ];

  const messages: ChatMessage[] = [
    {
      id: "msg-1",
      tenantId: spiceId,
      leadId: "lead-1",
      channel: "whatsapp",
      direction: "inbound",
      senderType: "customer",
      body: "Hi bhai, 40 log ke liye New Year office catering rate kya hai?",
      detectedLanguage: "hinglish",
      createdAt: "2026-12-24T08:12:00Z",
    },
    {
      id: "msg-2",
      tenantId: spiceId,
      leadId: "lead-1",
      channel: "whatsapp",
      direction: "outbound",
      senderType: "ai",
      body: "Namaste! 40 pax corporate biryani + kebab combo ₹380–₹460/plate se start hota hai. Veg/non-veg split bata dein to main instant PDF estimate bhej deta hoon!",
      detectedLanguage: "hinglish",
      createdAt: "2026-12-24T08:12:04Z",
    },
  ];

  const reviews: ReviewRecord[] = [
    {
      id: "rev-1",
      tenantId: spiceId,
      nodeId: "node-park",
      orderId: "ord-1003",
      customerName: "Priya Mukherjee",
      customerPhone: "+919831100003",
      rating: 5,
      comment: "Best Kolkata biryani delivered piping hot in 28 minutes!",
      status: "gbp_prompted",
      aiReplyDraft:
        "Thank you Priya! We're thrilled you loved our piping-hot biryani from SpiceCraft Kitchen. See you soon!",
      createdAt: "2026-12-24T07:30:00Z",
    },
    {
      id: "rev-2",
      tenantId: spiceId,
      nodeId: "node-saltlake",
      customerName: "Arjun Bose",
      customerPhone: "+919831199881",
      rating: 2,
      comment: "Raita was missing from the combo pack.",
      status: "open",
      createdAt: "2026-12-24T07:55:00Z",
    },
  ];

  const usageLedger: UsageLedgerEntry[] = [
    createUsageEntry({ id: "u-1", tenantId: spiceId, metricType: "wa_utility", quantity: 1420 }),
    createUsageEntry({ id: "u-2", tenantId: spiceId, metricType: "wa_mktg", quantity: 900 }),
    createUsageEntry({ id: "u-3", tenantId: spiceId, metricType: "wa_auth", quantity: 310 }),
    createUsageEntry({ id: "u-4", tenantId: spiceId, metricType: "bolna_min", quantity: 185 }),
    createUsageEntry({ id: "u-5", tenantId: spiceId, metricType: "llm_in_tok", quantity: 2_100_000 }),
    createUsageEntry({ id: "u-6", tenantId: spiceId, metricType: "llm_out_tok", quantity: 520_000 }),
    createUsageEntry({ id: "u-7", tenantId: salonId, metricType: "wa_mktg", quantity: 3200 }),
    createUsageEntry({ id: "u-8", tenantId: salonId, metricType: "bolna_min", quantity: 210 }),
  ];

  const campaigns: CampaignRecord[] = [
    {
      id: "cmp-1",
      tenantId: spiceId,
      name: "New Year Biryani Pre-Order Club",
      templateName: "nye_biryani_direct_offer",
      category: "marketing",
      segmentTag: "qr_club",
      audienceCount: 1240,
      status: "awaiting_owner_approval",
      createdAt: "2026-12-24T07:00:00Z",
    },
  ];

  const changeRequests: ChangeRequestTicket[] = [
    {
      id: "chg-1",
      tenantId: spiceId,
      requestedBy: "Park Street Outlet Manager",
      priority: "normal",
      message: "Add Family Bucket (4 pax) combo @ ₹1,099 for Dec 31 evening.",
      status: "open",
      createdAt: "2026-12-24T06:45:00Z",
    },
  ];

  return {
    tenants,
    nodes,
    catalog,
    inventory,
    orders,
    fulfillments,
    leads,
    messages,
    orderEvents: [],
    usageLedger,
    reviews,
    changeRequests,
    campaigns,
    idempotencyKeys: new Set<string>(),
  };
}

const globalForStore = globalThis as unknown as { __accelsmbState?: MemoryState };

export function getStore(): MemoryState {
  if (!globalForStore.__accelsmbState) {
    globalForStore.__accelsmbState = createInitialState();
  }
  return globalForStore.__accelsmbState;
}

export function findTenantByIdOrSlug(idOrSlug: string): Tenant | undefined {
  const store = getStore();
  const decoded = decodeURIComponent(idOrSlug).toLowerCase();
  return store.tenants.find(
    (t) =>
      t.id === idOrSlug ||
      t.slug.toLowerCase() === decoded ||
      (t.customDomain && t.customDomain.toLowerCase() === decoded)
  );
}

export function createOrderNumber(): string {
  return `SC-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function markIdempotencyKey(key: string): boolean {
  const store = getStore();
  if (store.idempotencyKeys.has(key)) return false;
  store.idempotencyKeys.add(key);
  return true;
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}
