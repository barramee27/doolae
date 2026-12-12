export type ProductCategory =
  | "mask"
  | "air_purifier"
  | "replacement_filter"
  | "aqi_monitor"
  | "nasal_eye_care"
  | "car_cabin_filter"
  | "window_seal";

export type OfferAvailability =
  | "in_stock"
  | "low_stock"
  | "preorder"
  | "out_of_stock"
  | "unknown";

export type OfferProvider =
  | "serpapi_google_shopping"
  | "serper_google_shopping"
  | "rainforest_amazon"
  | "direct_url_jsonld"
  | "custom_feed"
  | "manual_quote";

export type AgentMode = "monitor_only" | "approval_required" | "auto_purchase";

export type OrderExecutor =
  | "purchase_webhook"
  | "zinc_amazon"
  | "direct_checkout_handoff"
  | "dry_run_simulator";

export type OrderStatus =
  | "awaiting_approval"
  | "awaiting_checkout_provider"
  | "processing"
  | "ordered"
  | "shipped"
  | "delivered"
  | "dry_run_completed"
  | "cancelled"
  | "rejected"
  | "failed";

export interface ShippingAddress {
  fullName: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state?: string;
  postalCode: string;
  country: string;
  phone?: string;
  email?: string;
}

export interface GuardrailCheck {
  rule: string;
  passed: boolean;
  detail: string;
}

export interface RawProviderOffer {
  provider: OfferProvider;
  externalId?: string;
  asin?: string;
  title: string;
  merchantName: string;
  productUrl: string;
  checkoutUrl?: string;
  imageUrl?: string;
  unitPrice: number;
  shippingCost?: number;
  shippingKnown?: boolean;
  currency: string;
  availability: OfferAvailability;
  stockText?: string;
  deliveryEstimate?: string;
  rating?: number;
  reviewCount?: number;
}

export interface RankedOffer {
  provider: OfferProvider;
  offerFingerprint: string;
  externalId?: string;
  asin?: string;
  title: string;
  merchantName: string;
  merchantDomain: string;
  productUrl: string;
  checkoutUrl?: string;
  imageUrl?: string;
  unitPrice: number;
  shippingCost: number;
  shippingKnown: boolean;
  totalLandedPrice: number;
  pricePerItemInPack?: number;
  currency: string;
  availability: OfferAvailability;
  stockText?: string;
  deliveryEstimate?: string;
  rating?: number;
  reviewCount?: number;
  relevanceScore: number;
  isBestOffer: boolean;
  rank: number;
}

export interface BestOfferAnalysis {
  rankedOffers: RankedOffer[];
  bestOffer: RankedOffer | null;
  inStockCount: number;
  totalOfferCount: number;
  medianPrice?: number;
  highestPrice?: number;
  savingsVsMedian?: number;
  savingsVsHighest?: number;
  savingsPctVsHighest?: number;
  currencyMismatchCount: number;
}

export interface CatalogTemplate {
  slug: string;
  name: string;
  category: ProductCategory;
  searchQuery: string;
  brand: string;
  model: string;
  specsSummary: string;
  protectionPurpose: string;
  recommendedMinAqi: number;
  priority: "essential" | "recommended" | "optional";
  unitPackCount?: number;
  asin?: string;
}

/**
 * Curated real-world air-quality protection catalog templates.
 * Contains product specs and search queries only — never hardcoded or mock prices.
 * All prices and availability are fetched live from configured providers or retailer URLs.
 */
export const AIR_QUALITY_PRODUCT_CATALOG: CatalogTemplate[] = [
  {
    slug: "3m-aura-9205-n95-20pk",
    name: "3M Aura 9205+ N95 Particulate Respirator (20-Pack)",
    category: "mask",
    searchQuery: "3M Aura 9205+ N95 Particulate Respirator 20 pack",
    brand: "3M",
    model: "Aura 9205+",
    specsSummary: "NIOSH-approved N95 (>=95% PM2.5 filtration), 3-panel flat fold, 20-pack",
    protectionPurpose:
      "Primary outdoor respiratory protection during high PM2.5 / smoke haze episodes",
    recommendedMinAqi: 100,
    priority: "essential",
    unitPackCount: 20,
    asin: "B095FJ36H2",
  },
  {
    slug: "kf94-respirator-mask-50pk",
    name: "KF94 4-Layer PM2.5 Respirator Mask (50-Pack)",
    category: "mask",
    searchQuery: "KF94 face mask PM2.5 50 pack Korea authentic",
    brand: "KF94",
    model: "4-Layer",
    specsSummary: "MFDS KF94 (>=94% fine particle filtration), ear-loop boat fit, 50-pack",
    protectionPurpose:
      "Comfortable daily commute protection for moderate-to-unhealthy AQI days",
    recommendedMinAqi: 75,
    priority: "essential",
    unitPackCount: 50,
  },
  {
    slug: "xiaomi-smart-air-purifier-4",
    name: "Xiaomi Smart Air Purifier 4 (True HEPA)",
    category: "air_purifier",
    searchQuery: "Xiaomi Smart Air Purifier 4 HEPA",
    brand: "Xiaomi",
    model: "Smart Air Purifier 4",
    specsSummary: "400 m3/h PCADR, 99.97% 0.3um filtration, 28-48 m2 coverage, PM2.5 sensor",
    protectionPurpose:
      "Maintains clean indoor air in bedrooms and living rooms during burning season",
    recommendedMinAqi: 80,
    priority: "essential",
  },
  {
    slug: "levoit-core-300s-hepa-purifier",
    name: "Levoit Core 300S Smart True HEPA Air Purifier",
    category: "air_purifier",
    searchQuery: "Levoit Core 300S Smart True HEPA Air Purifier",
    brand: "Levoit",
    model: "Core 300S",
    specsSummary: "True HEPA + Activated Carbon, quiet 22dB sleep mode, smart PM2.5 auto mode",
    protectionPurpose:
      "Bedroom overnight PM2.5 reduction to protect sleep HRV and resting heart rate",
    recommendedMinAqi: 80,
    priority: "essential",
    asin: "B08L73QL1V",
  },
  {
    slug: "xiaomi-purifier-4-hepa-filter",
    name: "Xiaomi Air Purifier 4 Replacement HEPA + Carbon Filter",
    category: "replacement_filter",
    searchQuery: "Xiaomi Smart Air Purifier 4 replacement filter original HEPA",
    brand: "Xiaomi",
    model: "Air Purifier 4 Filter",
    specsSummary: "Original 360-degree True HEPA + activated carbon replacement cartridge",
    protectionPurpose:
      "Keeps indoor purifier filtration efficiency high after heavy smoke-season usage",
    recommendedMinAqi: 100,
    priority: "recommended",
  },
  {
    slug: "levoit-core-300-smoke-filter",
    name: "Levoit Core 300 Smoke Remover / Toxin Absorber Filter",
    category: "replacement_filter",
    searchQuery: "Levoit Core 300 replacement filter smoke remover HEPA",
    brand: "Levoit",
    model: "Core 300-RF-SR",
    specsSummary: "Wildfire smoke & VOC activated carbon + True HEPA replacement filter",
    protectionPurpose:
      "Specialized replacement filter for biomass burning smoke and VOC odor removal",
    recommendedMinAqi: 100,
    priority: "recommended",
    asin: "B08BC5965M",
  },
  {
    slug: "qingping-air-monitor-lite",
    name: "Qingping Air Monitor Lite (PM2.5 / PM10 / CO2)",
    category: "aqi_monitor",
    searchQuery: "Qingping Air Monitor Lite PM2.5 CO2",
    brand: "Qingping",
    model: "Air Monitor Lite",
    specsSummary: "Real-time indoor PM2.5, PM10, CO2, temperature & humidity OLED display",
    protectionPurpose:
      "Verifies whether indoor HEPA filtration is keeping room PM2.5 below WHO 15 ug/m3",
    recommendedMinAqi: 75,
    priority: "recommended",
  },
  {
    slug: "neilmed-sinus-rinse-saline-kit",
    name: "NeilMed Sinus Rinse Isotonic Saline Nasal Wash Kit",
    category: "nasal_eye_care",
    searchQuery: "NeilMed Sinus Rinse Kit saline nasal wash packets",
    brand: "NeilMed",
    model: "Sinus Rinse Kit",
    specsSummary: "Squeeze bottle + premixed USP-grade isotonic saline packets",
    protectionPurpose:
      "Flushes PM2.5 particulates and allergens from nasal passages after outdoor exposure",
    recommendedMinAqi: 100,
    priority: "optional",
    asin: "B000RDZFZ0",
  },
  {
    slug: "hepa-car-cabin-air-filter",
    name: "HEPA + Activated Carbon Automotive Cabin Air Filter",
    category: "car_cabin_filter",
    searchQuery: "HEPA activated carbon car cabin air filter PM2.5",
    brand: "Bosch",
    model: "HEPA Cabin Filter",
    specsSummary: "Multi-layer PM2.5 HEPA + activated carbon vehicle cabin filtration",
    protectionPurpose:
      "Reduces PM2.5 spike inside vehicles during hazy commutes and traffic congestion",
    recommendedMinAqi: 100,
    priority: "optional",
  },
  {
    slug: "silicone-door-window-draft-seal",
    name: "Silicone Window & Door Weatherstripping Draft Seal Strip",
    category: "window_seal",
    searchQuery: "silicone door window weatherstripping seal strip dust smoke",
    brand: "3M",
    model: "Weatherstrip Seal",
    specsSummary: "Self-adhesive gap-sealing silicone strip for sliding doors and windows",
    protectionPurpose:
      "Blocks outdoor smoke infiltration so indoor HEPA purifiers stay effective",
    recommendedMinAqi: 120,
    priority: "optional",
  },
];

export interface ShoppingProviderConfig {
  serpapiConfigured: boolean;
  serperConfigured: boolean;
  rainforestConfigured: boolean;
  customCatalogConfigured: boolean;
  directUrlEnabled: boolean;
  purchaseWebhookConfigured: boolean;
  zincConfigured: boolean;
  purchaseWebhookSecretConfigured: boolean;
  geminiConfigured: boolean;
  activePriceProviders: string[];
  activeCheckoutExecutors: string[];
  hasSearchProvider: boolean;
  hasLiveCheckoutExecutor: boolean;
}

export function resolveShoppingProviderConfig(envObj: {
  SERPAPI_API_KEY?: string;
  SERPER_API_KEY?: string;
  RAINFOREST_API_KEY?: string;
  SHOPPING_CUSTOM_CATALOG_URL?: string;
  PURCHASE_EXECUTOR_WEBHOOK_URL?: string;
  ZINC_API_KEY?: string;
  PURCHASE_WEBHOOK_SECRET?: string;
  GEMINI_API_KEY?: string;
}): ShoppingProviderConfig {
  const serpapiConfigured = Boolean(envObj.SERPAPI_API_KEY?.trim());
  const serperConfigured = Boolean(envObj.SERPER_API_KEY?.trim());
  const rainforestConfigured = Boolean(envObj.RAINFOREST_API_KEY?.trim());
  const customCatalogConfigured = Boolean(
    envObj.SHOPPING_CUSTOM_CATALOG_URL?.trim(),
  );
  const purchaseWebhookConfigured = Boolean(
    envObj.PURCHASE_EXECUTOR_WEBHOOK_URL?.trim(),
  );
  const zincConfigured = Boolean(envObj.ZINC_API_KEY?.trim());
  const purchaseWebhookSecretConfigured = Boolean(
    envObj.PURCHASE_WEBHOOK_SECRET?.trim(),
  );
  const geminiConfigured = Boolean(envObj.GEMINI_API_KEY?.trim());

  const activePriceProviders: string[] = [];
  if (serpapiConfigured) activePriceProviders.push("serpapi_google_shopping");
  if (serperConfigured) activePriceProviders.push("serper_google_shopping");
  if (rainforestConfigured) activePriceProviders.push("rainforest_amazon");
  if (customCatalogConfigured) activePriceProviders.push("custom_feed");
  activePriceProviders.push("direct_url_jsonld");

  const activeCheckoutExecutors: string[] = [];
  if (purchaseWebhookConfigured)
    activeCheckoutExecutors.push("purchase_webhook");
  if (zincConfigured) activeCheckoutExecutors.push("zinc_amazon");

  return {
    serpapiConfigured,
    serperConfigured,
    rainforestConfigured,
    customCatalogConfigured,
    directUrlEnabled: true,
    purchaseWebhookConfigured,
    zincConfigured,
    purchaseWebhookSecretConfigured,
    geminiConfigured,
    activePriceProviders,
    activeCheckoutExecutors,
    hasSearchProvider:
      serpapiConfigured ||
      serperConfigured ||
      rainforestConfigured ||
      customCatalogConfigured,
    hasLiveCheckoutExecutor: purchaseWebhookConfigured || zincConfigured,
  };
}

export function slugifyProductName(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return base || `product-${Date.now()}`;
}

export function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "unknown";
  }
}

export function extractAsinFromUrl(rawUrl: string): string | undefined {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.toLowerCase().includes("amazon.")) {
      return undefined;
    }
    const match = parsed.pathname.match(
      /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN)\/([A-Z0-9]{10})(?:[/?#]|$)/i,
    );
    return match ? match[1].toUpperCase() : undefined;
  } catch {
    return undefined;
  }
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    lower === "localhost" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower === "::" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower.endsWith(".localhost") ||
    lower === "metadata.google.internal"
  ) {
    return true;
  }

  // IPv4 literal checks for loopback, private, link-local, CGNAT
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  // IPv6 private / link-local ranges
  if (
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80:")
  ) {
    return true;
  }

  return false;
}

/**
 * Validates that a retailer product URL is a safe public HTTPS URL (prevents SSRF).
 */
export function validateRetailerUrl(rawUrl: string): {
  ok: true;
  normalizedUrl: string;
  domain: string;
} | {
  ok: false;
  reason: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, reason: "URL cannot be empty." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: `Invalid URL: "${trimmed}".` };
  }
  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      reason: "Only HTTPS retailer URLs are permitted for live price checks.",
    };
  }
  if (parsed.username || parsed.password) {
    return {
      ok: false,
      reason: "URLs containing embedded credentials are not permitted.",
    };
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return {
      ok: false,
      reason: `Blocked private or local hostname "${parsed.hostname}".`,
    };
  }
  return {
    ok: true,
    normalizedUrl: parsed.toString(),
    domain: parsed.hostname.toLowerCase().replace(/^www\./, ""),
  };
}

export function normalizeCurrencyCode(
  raw: string | undefined | null,
  fallback = "USD",
): string {
  if (!raw) return fallback.toUpperCase();
  const s = raw.trim().toUpperCase();
  if (s === "฿" || s === "THB" || s === "BAHT") return "THB";
  if (s === "$" || s === "US$" || s === "USD") return "USD";
  if (s === "€" || s === "EUR") return "EUR";
  if (s === "£" || s === "GBP") return "GBP";
  if (s === "¥" || s === "JPY") return "JPY";
  if (s === "S$" || s === "SGD") return "SGD";
  if (s === "A$" || s === "AUD") return "AUD";
  if (s === "CA$" || s === "CAD") return "CAD";
  if (/^[A-Z]{3}$/.test(s)) return s;
  return fallback.toUpperCase();
}

/**
 * Parses currency and numeric value from price strings like "$24.99", "฿1,290.00",
 * "THB 890", "EUR 45,50", or plain numbers.
 */
export function parsePriceString(
  raw: string | number | undefined | null,
  fallbackCurrency = "USD",
): { amount: number; currency: string } | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return { amount: roundMoney(raw), currency: normalizeCurrencyCode(fallbackCurrency) };
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let currency = normalizeCurrencyCode(fallbackCurrency);
  if (trimmed.includes("฿") || /\bTHB\b/i.test(trimmed)) currency = "THB";
  else if (trimmed.includes("€") || /\bEUR\b/i.test(trimmed)) currency = "EUR";
  else if (trimmed.includes("£") || /\bGBP\b/i.test(trimmed)) currency = "GBP";
  else if (/\bSGD\b|S\$/i.test(trimmed)) currency = "SGD";
  else if (/\bAUD\b|A\$/i.test(trimmed)) currency = "AUD";
  else if (/\bCAD\b|CA\$/i.test(trimmed)) currency = "CAD";
  else if (trimmed.includes("¥") || /\bJPY\b/i.test(trimmed)) currency = "JPY";
  else if (trimmed.includes("$") || /\bUSD\b/i.test(trimmed)) currency = "USD";

  // Extract first numeric price token (handles "1,290.50", "1.290,50", "45,50", or "890")
  const match = trimmed.match(
    /(\d{1,3}(?:[,\s]\d{3})+(?:\.\d{1,2})?|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/,
  );
  if (!match) return null;

  let numStr = match[1].replace(/\s+/g, "");
  // European decimal comma (e.g. "45,50" or "1.290,50")
  if (/,\d{1,2}$/.test(numStr)) {
    numStr = numStr.replace(/\./g, "").replace(",", ".");
  } else {
    numStr = numStr.replace(/,/g, "");
  }

  const parsed = Number(numStr);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return { amount: roundMoney(parsed), currency };
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeAvailability(
  raw: string | boolean | undefined | null,
): OfferAvailability {
  if (typeof raw === "boolean") {
    return raw ? "in_stock" : "out_of_stock";
  }
  if (!raw || typeof raw !== "string") return "unknown";
  const s = raw.trim().toLowerCase();
  if (
    s.includes("outofstock") ||
    s.includes("out of stock") ||
    s.includes("sold out") ||
    s.includes("soldout") ||
    s.includes("unavailable") ||
    s.includes("discontinued")
  ) {
    return "out_of_stock";
  }
  if (
    s.includes("limitedavailability") ||
    s.includes("limited availability") ||
    s.includes("low stock") ||
    s.includes("only ") ||
    s.includes("few left")
  ) {
    return "low_stock";
  }
  if (
    s.includes("preorder") ||
    s.includes("pre-order") ||
    s.includes("backorder") ||
    s.includes("back order")
  ) {
    return "preorder";
  }
  if (
    s.includes("instock") ||
    s.includes("in stock") ||
    s.includes("onlineonly") ||
    s.includes("instoreonly") ||
    s.includes("available") ||
    s.includes("free delivery") ||
    s.includes("free shipping") ||
    s.includes("arrives") ||
    s.includes("delivers")
  ) {
    return "in_stock";
  }
  return "unknown";
}

export function parseShippingCost(
  deliveryText: string | undefined | null,
  fallbackCurrency = "USD",
): { shippingCost: number; shippingKnown: boolean } {
  if (!deliveryText || typeof deliveryText !== "string") {
    return { shippingCost: 0, shippingKnown: false };
  }
  const lower = deliveryText.toLowerCase();
  if (
    lower.includes("free delivery") ||
    lower.includes("free shipping") ||
    lower.includes("free standard") ||
    lower.includes("prime")
  ) {
    return { shippingCost: 0, shippingKnown: true };
  }
  const parsed = parsePriceString(deliveryText, fallbackCurrency);
  if (parsed && parsed.amount >= 0) {
    return { shippingCost: parsed.amount, shippingKnown: true };
  }
  return { shippingCost: 0, shippingKnown: false };
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function flattenJsonLdNodes(root: unknown): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    out.push(obj);
    if (Array.isArray(obj["@graph"])) {
      for (const child of obj["@graph"]) visit(child);
    }
    if (obj.mainEntity && typeof obj.mainEntity === "object") {
      visit(obj.mainEntity);
    }
  };
  visit(root);
  return out;
}

function hasSchemaType(node: Record<string, unknown>, target: string): boolean {
  const rawType = node["@type"];
  const lowerTarget = target.toLowerCase();
  for (const t of asArray(rawType)) {
    if (typeof t === "string" && t.toLowerCase().includes(lowerTarget)) {
      return true;
    }
  }
  return false;
}

function extractMetaTag(html: string, key: string): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name|itemprop)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["']${escaped}["']`,
      "i",
    ),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeHtmlEntities(m[1].trim());
  }
  return undefined;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/**
 * Parses live product price & availability directly from a retailer's HTML page
 * using JSON-LD (`schema.org/Product` + `Offer` / `AggregateOffer`) and OpenGraph/meta product tags.
 */
export function parseProductPageHtml(
  html: string,
  sourceUrl: string,
  fallbackCurrency = "USD",
): RawProviderOffer[] {
  const domain = extractDomain(sourceUrl);
  const asin = extractAsinFromUrl(sourceUrl);
  const offers: RawProviderOffer[] = [];

  // 1. Parse all JSON-LD blocks
  const jsonLdRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = jsonLdRegex.exec(html)) !== null) {
    const rawJson = match[1]?.trim();
    if (!rawJson) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      continue;
    }

    const nodes = flattenJsonLdNodes(parsed);
    for (const node of nodes) {
      if (!hasSchemaType(node, "product")) continue;

      const productTitle =
        typeof node.name === "string" && node.name.trim()
          ? decodeHtmlEntities(node.name.trim())
          : undefined;
      const imageVal = asArray(node.image)[0];
      const imageUrl =
        typeof imageVal === "string"
          ? imageVal
          : imageVal &&
              typeof imageVal === "object" &&
              typeof (imageVal as Record<string, unknown>).url === "string"
            ? ((imageVal as Record<string, unknown>).url as string)
            : undefined;

      const aggRating =
        node.aggregateRating && typeof node.aggregateRating === "object"
          ? (node.aggregateRating as Record<string, unknown>)
          : undefined;
      const rating =
        aggRating && Number.isFinite(Number(aggRating.ratingValue))
          ? Number(aggRating.ratingValue)
          : undefined;
      const reviewCount =
        aggRating &&
        Number.isFinite(
          Number(aggRating.reviewCount ?? aggRating.ratingCount),
        )
          ? Number(aggRating.reviewCount ?? aggRating.ratingCount)
          : undefined;

      const rawOffers = asArray(node.offers);
      for (const rawOffer of rawOffers) {
        if (!rawOffer || typeof rawOffer !== "object") continue;
        const offerObj = rawOffer as Record<string, unknown>;

        // AggregateOffer may contain nested offers array OR lowPrice
        const nestedOffers = asArray(offerObj.offers);
        const candidates =
          nestedOffers.length > 0 ? nestedOffers : [offerObj];

        for (const cand of candidates) {
          if (!cand || typeof cand !== "object") continue;
          const c = cand as Record<string, unknown>;
          const currency = normalizeCurrencyCode(
            typeof c.priceCurrency === "string"
              ? c.priceCurrency
              : typeof offerObj.priceCurrency === "string"
                ? offerObj.priceCurrency
                : fallbackCurrency,
            fallbackCurrency,
          );

          const rawPrice =
            c.price ??
            c.lowPrice ??
            (c.priceSpecification &&
            typeof c.priceSpecification === "object"
              ? (c.priceSpecification as Record<string, unknown>).price
              : undefined);

          const parsedPrice = parsePriceString(
            rawPrice as string | number | undefined,
            currency,
          );
          if (!parsedPrice || parsedPrice.amount <= 0) continue;

          const sellerObj =
            c.seller && typeof c.seller === "object"
              ? (c.seller as Record<string, unknown>)
              : undefined;
          const merchantName =
            typeof sellerObj?.name === "string" && sellerObj.name.trim()
              ? decodeHtmlEntities(sellerObj.name.trim())
              : formatMerchantNameFromDomain(domain);

          const rawAvail =
            typeof c.availability === "string"
              ? c.availability
              : typeof offerObj.availability === "string"
                ? offerObj.availability
                : undefined;

          let shippingCost = 0;
          let shippingKnown = false;
          const shippingDetails = asArray(c.shippingDetails)[0];
          if (shippingDetails && typeof shippingDetails === "object") {
            const rate = (shippingDetails as Record<string, unknown>)
              .shippingRate;
            if (rate && typeof rate === "object") {
              const rateVal = (rate as Record<string, unknown>).value;
              const parsedShip = parsePriceString(
                rateVal as string | number | undefined,
                parsedPrice.currency,
              );
              if (parsedShip) {
                shippingCost = parsedShip.amount;
                shippingKnown = true;
              }
            }
          }

          const offerUrl =
            typeof c.url === "string" && c.url.startsWith("http")
              ? c.url
              : sourceUrl;

          offers.push({
            provider: "direct_url_jsonld",
            externalId:
              typeof c.sku === "string"
                ? c.sku
                : typeof node.sku === "string"
                  ? node.sku
                  : undefined,
            asin,
            title: productTitle ?? formatMerchantNameFromDomain(domain),
            merchantName,
            productUrl: offerUrl,
            imageUrl,
            unitPrice: parsedPrice.amount,
            shippingCost,
            shippingKnown,
            currency: parsedPrice.currency,
            availability: normalizeAvailability(rawAvail),
            stockText: rawAvail,
            rating,
            reviewCount,
          });
        }
      }
    }
  }

  // 2. Fallback to OpenGraph / product meta tags if JSON-LD didn't yield an offer
  if (offers.length === 0) {
    const metaPrice =
      extractMetaTag(html, "product:price:amount") ??
      extractMetaTag(html, "og:price:amount") ??
      extractMetaTag(html, "price");
    const metaCurrency =
      extractMetaTag(html, "product:price:currency") ??
      extractMetaTag(html, "og:price:currency") ??
      extractMetaTag(html, "priceCurrency") ??
      fallbackCurrency;

    const parsedMetaPrice = parsePriceString(metaPrice, metaCurrency);
    if (parsedMetaPrice && parsedMetaPrice.amount > 0) {
      const metaTitle =
        extractMetaTag(html, "og:title") ??
        extractMetaTag(html, "twitter:title") ??
        html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ??
        formatMerchantNameFromDomain(domain);
      const metaAvail =
        extractMetaTag(html, "product:availability") ??
        extractMetaTag(html, "og:availability") ??
        extractMetaTag(html, "availability");
      const metaImage = extractMetaTag(html, "og:image");
      const metaSite =
        extractMetaTag(html, "og:site_name") ??
        formatMerchantNameFromDomain(domain);

      offers.push({
        provider: "direct_url_jsonld",
        asin,
        title: decodeHtmlEntities(metaTitle),
        merchantName: decodeHtmlEntities(metaSite),
        productUrl: sourceUrl,
        imageUrl: metaImage,
        unitPrice: parsedMetaPrice.amount,
        shippingCost: 0,
        shippingKnown: false,
        currency: parsedMetaPrice.currency,
        availability: normalizeAvailability(metaAvail),
        stockText: metaAvail,
      });
    }
  }

  return offers;
}

/**
 * Parses Shopify storefront product JSON (`/products/<handle>.json`) for live variant price & stock.
 */
export function parseShopifyProductJson(
  payload: unknown,
  sourceUrl: string,
  fallbackCurrency = "USD",
): RawProviderOffer[] {
  if (!payload || typeof payload !== "object") return [];
  const product = (payload as Record<string, unknown>).product;
  if (!product || typeof product !== "object") return [];
  const p = product as Record<string, unknown>;
  const variants = asArray(p.variants);
  if (variants.length === 0) return [];

  const domain = extractDomain(sourceUrl);
  const merchantName = formatMerchantNameFromDomain(domain);
  const baseTitle =
    typeof p.title === "string" && p.title.trim() ? p.title.trim() : merchantName;
  const imageObj = asArray(p.images)[0] as Record<string, unknown> | undefined;
  const imageUrl =
    typeof imageObj?.src === "string" ? imageObj.src : undefined;

  const parsedUrl = (() => {
    try {
      return new URL(sourceUrl);
    } catch {
      return null;
    }
  })();

  const offers: RawProviderOffer[] = [];
  for (const rawVariant of variants) {
    if (!rawVariant || typeof rawVariant !== "object") continue;
    const vObj = rawVariant as Record<string, unknown>;
    const parsedPrice = parsePriceString(
      vObj.price as string | number | undefined,
      fallbackCurrency,
    );
    if (!parsedPrice || parsedPrice.amount <= 0) continue;

    const variantId =
      vObj.id !== undefined && vObj.id !== null ? String(vObj.id) : undefined;
    const variantTitle =
      typeof vObj.title === "string" &&
      vObj.title !== "Default Title" &&
      vObj.title.trim()
        ? `${baseTitle} (${vObj.title.trim()})`
        : baseTitle;

    const available =
      typeof vObj.available === "boolean"
        ? vObj.available
        : typeof vObj.inventory_quantity === "number"
          ? vObj.inventory_quantity > 0
          : undefined;

    const checkoutUrl =
      parsedUrl && variantId
        ? `${parsedUrl.origin}/cart/${variantId}:1`
        : undefined;

    offers.push({
      provider: "direct_url_jsonld",
      externalId: variantId,
      title: variantTitle,
      merchantName,
      productUrl: sourceUrl,
      checkoutUrl,
      imageUrl,
      unitPrice: parsedPrice.amount,
      shippingCost: 0,
      shippingKnown: false,
      currency: parsedPrice.currency,
      availability:
        available === undefined
          ? "unknown"
          : available
            ? "in_stock"
            : "out_of_stock",
      stockText:
        available === true
          ? "In stock (Shopify)"
          : available === false
            ? "Out of stock (Shopify)"
            : undefined,
    });
  }

  return offers;
}

export function formatMerchantNameFromDomain(domain: string): string {
  const root = domain.split(".")[0] ?? domain;
  if (!root) return "Retailer";
  return root.charAt(0).toUpperCase() + root.slice(1);
}

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "pack",
  "pcs",
  "piece",
  "pieces",
  "air",
  "new",
  "original",
  "authentic",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/**
 * Scores how well an offer title matches the watched air-quality product.
 * Applies strong mismatch penalties (e.g. prevents matching a replacement filter or power cable
 * when the user is tracking a full air purifier).
 */
export function computeOfferRelevanceScore(
  product: {
    name: string;
    searchQuery: string;
    category: ProductCategory;
    brand?: string;
    model?: string;
  },
  offerTitle: string,
): number {
  const offerLower = offerTitle.toLowerCase();
  const targetTokens = Array.from(
    new Set([
      ...tokenize(product.name),
      ...tokenize(product.searchQuery),
      ...(product.brand ? tokenize(product.brand) : []),
      ...(product.model ? tokenize(product.model) : []),
    ]),
  );

  if (targetTokens.length === 0) return 0.7;

  let matched = 0;
  for (const tok of targetTokens) {
    if (offerLower.includes(tok)) {
      matched += 1;
    }
  }
  let score = matched / Math.min(targetTokens.length, 6);

  // Bonus for matching brand or model explicitly
  if (product.brand && offerLower.includes(product.brand.toLowerCase())) {
    score += 0.15;
  }
  if (product.model && offerLower.includes(product.model.toLowerCase())) {
    score += 0.2;
  }

  // Category-specific mismatch protection
  if (product.category === "air_purifier") {
    const looksLikeAccessory =
      /\b(replacement filter|filter only|filter pack|power cord|adapter|remote control|pre-filter only)\b/i.test(
        offerLower,
      ) && !/\bair purifier\b/i.test(offerLower);
    if (looksLikeAccessory) {
      score *= 0.25;
    }
  } else if (product.category === "mask") {
    const looksLikeAccessory =
      /\b(ear saver|lanyard|mask strap|mask case|storage box|extender)\b/i.test(
        offerLower,
      ) && !/\b(n95|kn95|kf94|respirator|mask)\b/i.test(offerLower);
    if (looksLikeAccessory) {
      score *= 0.25;
    }
  } else if (product.category === "aqi_monitor") {
    const looksLikeAccessory =
      /\b(screen protector|silicone case|carrying case|charging cable)\b/i.test(
        offerLower,
      );
    if (looksLikeAccessory) {
      score *= 0.25;
    }
  }

  return Math.max(0, Math.min(1, Number(score.toFixed(3))));
}

export function buildOfferFingerprint(offer: {
  provider: OfferProvider;
  merchantDomain: string;
  externalId?: string;
  productUrl: string;
  title: string;
}): string {
  const keyPart = offer.externalId?.trim()
    ? offer.externalId.trim()
    : offer.productUrl.split("?")[0] ?? offer.title;
  return `${offer.provider}:${offer.merchantDomain}:${keyPart}`
    .toLowerCase()
    .slice(0, 180);
}

function isPurchasableAvailability(avail: OfferAvailability): boolean {
  return avail === "in_stock" || avail === "low_stock";
}

function availabilitySortPriority(avail: OfferAvailability): number {
  switch (avail) {
    case "in_stock":
      return 0;
    case "low_stock":
      return 1;
    case "preorder":
      return 2;
    case "unknown":
      return 3;
    case "out_of_stock":
      return 4;
  }
}

export function merchantMatchesList(
  merchantName: string,
  merchantDomain: string,
  list: string[],
): boolean {
  if (list.length === 0) return false;
  const nameLower = merchantName.toLowerCase();
  const domainLower = merchantDomain.toLowerCase();
  return list.some((entry) => {
    const clean = entry.trim().toLowerCase();
    if (!clean) return false;
    return nameLower.includes(clean) || domainLower.includes(clean);
  });
}

/**
 * Normalizes, deduplicates, scores, ranks offers, and picks the true best purchasable price.
 */
export function rankAndSelectBestOffer(params: {
  product: {
    name: string;
    searchQuery: string;
    category: ProductCategory;
    brand?: string;
    model?: string;
    desiredQuantity: number;
    unitPackCount?: number;
    currency: string;
  };
  rawOffers: RawProviderOffer[];
  preferredCurrency: string;
  minRelevanceScore: number;
  requireInStock: boolean;
  allowedMerchants: string[];
  blockedMerchants: string[];
}): BestOfferAnalysis {
  const quantity = Math.max(1, Math.round(params.product.desiredQuantity || 1));
  const targetCurrency = normalizeCurrencyCode(
    params.preferredCurrency || params.product.currency,
  );

  // Deduplicate by fingerprint keeping the lowest landed price per unique listing
  const deduped = new Map<string, RankedOffer>();
  let currencyMismatchCount = 0;

  for (const raw of params.rawOffers) {
    if (!Number.isFinite(raw.unitPrice) || raw.unitPrice <= 0) continue;
    const merchantDomain = extractDomain(raw.productUrl);
    const currency = normalizeCurrencyCode(raw.currency, targetCurrency);
    if (currency !== targetCurrency) {
      currencyMismatchCount += 1;
    }

    const shippingCost = roundMoney(Math.max(0, raw.shippingCost ?? 0));
    const unitPrice = roundMoney(raw.unitPrice);
    const totalLandedPrice = roundMoney(unitPrice * quantity + shippingCost);
    const packCount =
      params.product.unitPackCount && params.product.unitPackCount > 0
        ? params.product.unitPackCount * quantity
        : undefined;
    const pricePerItemInPack = packCount
      ? roundMoney(totalLandedPrice / packCount)
      : undefined;

    const relevanceScore =
      raw.provider === "direct_url_jsonld" || raw.provider === "manual_quote"
        ? Math.max(
            0.85,
            computeOfferRelevanceScore(params.product, raw.title),
          )
        : computeOfferRelevanceScore(params.product, raw.title);

    const fingerprint = buildOfferFingerprint({
      provider: raw.provider,
      merchantDomain,
      externalId: raw.externalId,
      productUrl: raw.productUrl,
      title: raw.title,
    });

    const candidate: RankedOffer = {
      provider: raw.provider,
      offerFingerprint: fingerprint,
      externalId: raw.externalId,
      asin: raw.asin ?? extractAsinFromUrl(raw.productUrl),
      title: raw.title.trim().slice(0, 220),
      merchantName:
        raw.merchantName.trim() || formatMerchantNameFromDomain(merchantDomain),
      merchantDomain,
      productUrl: raw.productUrl,
      checkoutUrl: raw.checkoutUrl,
      imageUrl: raw.imageUrl,
      unitPrice,
      shippingCost,
      shippingKnown: Boolean(raw.shippingKnown),
      totalLandedPrice,
      pricePerItemInPack,
      currency,
      availability: raw.availability,
      stockText: raw.stockText,
      deliveryEstimate: raw.deliveryEstimate,
      rating: raw.rating,
      reviewCount: raw.reviewCount,
      relevanceScore,
      isBestOffer: false,
      rank: 0,
    };

    const existing = deduped.get(fingerprint);
    if (!existing || candidate.totalLandedPrice < existing.totalLandedPrice) {
      deduped.set(fingerprint, candidate);
    }
  }

  const allOffers = Array.from(deduped.values());

  // Determine eligibility for "best offer"
  const isOfferEligibleForBest = (offer: RankedOffer): boolean => {
    if (offer.currency !== targetCurrency) return false;
    if (offer.relevanceScore < params.minRelevanceScore) return false;
    if (
      merchantMatchesList(
        offer.merchantName,
        offer.merchantDomain,
        params.blockedMerchants,
      )
    ) {
      return false;
    }
    if (
      params.allowedMerchants.length > 0 &&
      !merchantMatchesList(
        offer.merchantName,
        offer.merchantDomain,
        params.allowedMerchants,
      )
    ) {
      return false;
    }
    if (params.requireInStock) {
      return isPurchasableAvailability(offer.availability);
    }
    return offer.availability !== "out_of_stock";
  };

  // Sort: eligible first -> availability priority -> currency match -> lowest landed price -> higher rating
  allOffers.sort((a, b) => {
    const aElig = isOfferEligibleForBest(a) ? 0 : 1;
    const bElig = isOfferEligibleForBest(b) ? 0 : 1;
    if (aElig !== bElig) return aElig - bElig;

    const aAvail = availabilitySortPriority(a.availability);
    const bAvail = availabilitySortPriority(b.availability);
    if (aAvail !== bAvail) return aAvail - bAvail;

    const aCurr = a.currency === targetCurrency ? 0 : 1;
    const bCurr = b.currency === targetCurrency ? 0 : 1;
    if (aCurr !== bCurr) return aCurr - bCurr;

    if (a.totalLandedPrice !== b.totalLandedPrice) {
      return a.totalLandedPrice - b.totalLandedPrice;
    }
    return (b.rating ?? 0) - (a.rating ?? 0);
  });

  let bestOffer: RankedOffer | null = null;
  for (let i = 0; i < allOffers.length; i += 1) {
    allOffers[i].rank = i + 1;
    if (!bestOffer && isOfferEligibleForBest(allOffers[i])) {
      allOffers[i].isBestOffer = true;
      bestOffer = allOffers[i];
    }
  }

  // Price statistics across same-currency relevant in-stock offers
  const comparablePrices = allOffers
    .filter(
      (o) =>
        o.currency === targetCurrency &&
        o.relevanceScore >= params.minRelevanceScore &&
        o.availability !== "out_of_stock",
    )
    .map((o) => o.totalLandedPrice)
    .sort((a, b) => a - b);

  let medianPrice: number | undefined;
  let highestPrice: number | undefined;
  if (comparablePrices.length > 0) {
    const mid = Math.floor(comparablePrices.length / 2);
    medianPrice =
      comparablePrices.length % 2 === 0
        ? roundMoney((comparablePrices[mid - 1] + comparablePrices[mid]) / 2)
        : comparablePrices[mid];
    highestPrice = comparablePrices[comparablePrices.length - 1];
  }

  const savingsVsMedian =
    bestOffer && medianPrice !== undefined && medianPrice > bestOffer.totalLandedPrice
      ? roundMoney(medianPrice - bestOffer.totalLandedPrice)
      : undefined;
  const savingsVsHighest =
    bestOffer && highestPrice !== undefined && highestPrice > bestOffer.totalLandedPrice
      ? roundMoney(highestPrice - bestOffer.totalLandedPrice)
      : undefined;
  const savingsPctVsHighest =
    bestOffer &&
    highestPrice !== undefined &&
    highestPrice > 0 &&
    highestPrice > bestOffer.totalLandedPrice
      ? Math.round(
          ((highestPrice - bestOffer.totalLandedPrice) / highestPrice) * 100,
        )
      : undefined;

  const inStockCount = allOffers.filter((o) =>
    isPurchasableAvailability(o.availability),
  ).length;

  return {
    rankedOffers: allOffers,
    bestOffer,
    inStockCount,
    totalOfferCount: allOffers.length,
    medianPrice,
    highestPrice,
    savingsVsMedian,
    savingsVsHighest,
    savingsPctVsHighest,
    currencyMismatchCount,
  };
}

export interface AutoPurchaseEvaluation {
  eligible: boolean;
  action: "none" | "stage_approval" | "execute_auto_purchase" | "execute_dry_run";
  triggerReason: string;
  checks: GuardrailCheck[];
  idempotencyKey: string;
}

/**
 * Deterministically evaluates all safety guardrails and trigger rules before
 * staging or executing an autonomous product purchase.
 */
export function evaluateAutoPurchaseEligibility(params: {
  now: number;
  settings: {
    autoPurchaseEnabled: boolean;
    mode: AgentMode;
    currency: string;
    maxPerOrderAmount: number;
    maxMonthlyBudget: number;
    cooldownHoursPerProduct: number;
    triggerOnPriceDrop: boolean;
    triggerOnHighAqi: boolean;
    triggerOnRestock: boolean;
    aqiTriggerThreshold?: number;
    requireInStock: boolean;
    minRelevanceScore: number;
    allowedMerchants: string[];
    blockedMerchants: string[];
    dryRunOnly: boolean;
  };
  product: {
    id: string;
    name: string;
    autoBuyEnabled: boolean;
    recommendedMinAqi: number;
    targetMaxPrice?: number;
    previousAvailability?: OfferAvailability;
    lastAutoPurchasedAt?: number;
  };
  bestOffer: RankedOffer | null;
  currentAqi?: number;
  personalAqiThreshold?: number;
  monthlySpendUsed: number;
}): AutoPurchaseEvaluation {
  const checks: GuardrailCheck[] = [];
  const { settings, product, bestOffer } = params;

  const dayBucket = new Date(params.now).toISOString().slice(0, 10);
  const idempotencyKey = bestOffer
    ? `auto:${product.id}:${dayBucket}:${bestOffer.offerFingerprint.slice(0, 48)}`
    : `auto:${product.id}:${dayBucket}:none`;

  const modeAllowsPurchase =
    settings.autoPurchaseEnabled && settings.mode !== "monitor_only";
  checks.push({
    rule: "agent_mode",
    passed: modeAllowsPurchase,
    detail: !settings.autoPurchaseEnabled
      ? "Auto-purchase mode is switched off."
      : settings.mode === "monitor_only"
        ? "Agent mode is set to monitor_only."
        : `Agent active in ${settings.mode} mode${settings.dryRunOnly ? " (dry-run)" : ""}.`,
  });

  checks.push({
    rule: "product_opt_in",
    passed: product.autoBuyEnabled,
    detail: product.autoBuyEnabled
      ? `"${product.name}" is enabled for automatic purchasing.`
      : `"${product.name}" has auto-buy disabled.`,
  });

  if (!bestOffer) {
    checks.push({
      rule: "best_offer_available",
      passed: false,
      detail: "No eligible in-stock best offer found in this check.",
    });
    return {
      eligible: false,
      action: "none",
      triggerReason: "No eligible best offer available.",
      checks,
      idempotencyKey,
    };
  }

  const stockOk = settings.requireInStock
    ? isPurchasableAvailability(bestOffer.availability)
    : bestOffer.availability !== "out_of_stock";
  checks.push({
    rule: "availability",
    passed: stockOk,
    detail: stockOk
      ? `Merchant ${bestOffer.merchantName} reports ${bestOffer.availability}.`
      : `Offer availability "${bestOffer.availability}" does not satisfy requireInStock.`,
  });

  const currencyOk =
    normalizeCurrencyCode(bestOffer.currency) ===
    normalizeCurrencyCode(settings.currency);
  checks.push({
    rule: "currency_match",
    passed: currencyOk,
    detail: currencyOk
      ? `Offer currency ${bestOffer.currency} matches settings (${settings.currency}).`
      : `Offer currency ${bestOffer.currency} does not match configured budget currency ${settings.currency}.`,
  });

  const relevanceOk = bestOffer.relevanceScore >= settings.minRelevanceScore;
  checks.push({
    rule: "relevance_score",
    passed: relevanceOk,
    detail: `Relevance score ${bestOffer.relevanceScore.toFixed(2)} (min ${settings.minRelevanceScore.toFixed(2)}).`,
  });

  const blocked = merchantMatchesList(
    bestOffer.merchantName,
    bestOffer.merchantDomain,
    settings.blockedMerchants,
  );
  const allowedOk =
    !blocked &&
    (settings.allowedMerchants.length === 0 ||
      merchantMatchesList(
        bestOffer.merchantName,
        bestOffer.merchantDomain,
        settings.allowedMerchants,
      ));
  checks.push({
    rule: "merchant_policy",
    passed: allowedOk,
    detail: blocked
      ? `Merchant ${bestOffer.merchantName} is on the blocklist.`
      : allowedOk
        ? `Merchant ${bestOffer.merchantName} (${bestOffer.merchantDomain}) is permitted.`
        : `Merchant ${bestOffer.merchantName} is not in the merchant allowlist.`,
  });

  const perOrderOk = bestOffer.totalLandedPrice <= settings.maxPerOrderAmount;
  checks.push({
    rule: "per_order_cap",
    passed: perOrderOk,
    detail: `Landed price ${bestOffer.totalLandedPrice} ${bestOffer.currency} vs per-order cap ${settings.maxPerOrderAmount} ${settings.currency}.`,
  });

  const projectedMonthlySpend = roundMoney(
    params.monthlySpendUsed + bestOffer.totalLandedPrice,
  );
  const monthlyOk = projectedMonthlySpend <= settings.maxMonthlyBudget;
  checks.push({
    rule: "monthly_budget_cap",
    passed: monthlyOk,
    detail: `Projected 30-day spend ${projectedMonthlySpend} ${settings.currency} vs monthly budget ${settings.maxMonthlyBudget} ${settings.currency}.`,
  });

  const cooldownMs = Math.max(1, settings.cooldownHoursPerProduct) * 3600 * 1000;
  const elapsedMs = product.lastAutoPurchasedAt
    ? params.now - product.lastAutoPurchasedAt
    : Infinity;
  const cooldownOk = elapsedMs >= cooldownMs;
  checks.push({
    rule: "product_cooldown",
    passed: cooldownOk,
    detail: cooldownOk
      ? "Product cooldown satisfied."
      : `Cooldown active (${Math.ceil((cooldownMs - elapsedMs) / 3600_000)}h remaining).`,
  });

  // Trigger conditions (at least one enabled trigger must fire)
  const triggerReasons: string[] = [];
  const withinTargetPrice =
    product.targetMaxPrice !== undefined
      ? bestOffer.totalLandedPrice <= product.targetMaxPrice
      : true;

  if (
    settings.triggerOnPriceDrop &&
    product.targetMaxPrice !== undefined &&
    bestOffer.totalLandedPrice <= product.targetMaxPrice
  ) {
    triggerReasons.push(
      `Best price ${bestOffer.totalLandedPrice} ${bestOffer.currency} at ${bestOffer.merchantName} met target ceiling ${product.targetMaxPrice} ${settings.currency}`,
    );
  }

  const effectiveAqiThreshold =
    settings.aqiTriggerThreshold ?? params.personalAqiThreshold ?? 120;
  if (
    settings.triggerOnHighAqi &&
    params.currentAqi !== undefined &&
    params.currentAqi >= effectiveAqiThreshold &&
    params.currentAqi >= product.recommendedMinAqi &&
    withinTargetPrice
  ) {
    triggerReasons.push(
      `Live AQI ${params.currentAqi} exceeded trigger threshold ${effectiveAqiThreshold} for ${product.name}`,
    );
  }

  if (
    settings.triggerOnRestock &&
    product.previousAvailability === "out_of_stock" &&
    isPurchasableAvailability(bestOffer.availability) &&
    withinTargetPrice
  ) {
    triggerReasons.push(
      `${product.name} restocked at ${bestOffer.merchantName} for ${bestOffer.totalLandedPrice} ${bestOffer.currency}`,
    );
  }

  const triggerMatched = triggerReasons.length > 0;
  checks.push({
    rule: "purchase_trigger",
    passed: triggerMatched,
    detail: triggerMatched
      ? triggerReasons.join("; ")
      : product.targetMaxPrice !== undefined &&
          bestOffer.totalLandedPrice > product.targetMaxPrice
        ? `Best price ${bestOffer.totalLandedPrice} ${bestOffer.currency} is above target ${product.targetMaxPrice} ${settings.currency}.`
        : "No configured trigger condition (price drop, high AQI, or restock) fired.",
  });

  const allPassed = checks.every((c) => c.passed);
  if (!allPassed) {
    const failed = checks
      .filter((c) => !c.passed)
      .map((c) => `${c.rule}: ${c.detail}`)
      .join(" | ");
    return {
      eligible: false,
      action: "none",
      triggerReason: failed,
      checks,
      idempotencyKey,
    };
  }

  const triggerReason = triggerReasons.join("; ");
  if (settings.mode === "approval_required") {
    return {
      eligible: true,
      action: "stage_approval",
      triggerReason,
      checks,
      idempotencyKey,
    };
  }

  if (settings.dryRunOnly) {
    return {
      eligible: true,
      action: "execute_dry_run",
      triggerReason: `[DRY RUN] ${triggerReason}`,
      checks,
      idempotencyKey,
    };
  }

  return {
    eligible: true,
    action: "execute_auto_purchase",
    triggerReason,
    checks,
    idempotencyKey,
  };
}

export interface ProductRecommendation {
  template: CatalogTemplate;
  urgency: "critical" | "recommended" | "preventive";
  reason: string;
  alreadyTracked: boolean;
}

/**
 * Recommends air-quality protection products based on current live AQI, PM2.5,
 * and Garmin cardiopulmonary sensitivity context.
 */
export function recommendProductsForAirQuality(params: {
  aqi?: number | null;
  pm25?: number | null;
  personalThreshold?: number | null;
  sensitivity?: "standard" | "elevated" | "high" | null;
  trackedSlugs: string[];
}): ProductRecommendation[] {
  const trackedSet = new Set(params.trackedSlugs);
  const aqi = params.aqi ?? 0;
  const threshold = params.personalThreshold ?? 100;
  const sensitivity = params.sensitivity ?? "standard";

  const results: ProductRecommendation[] = AIR_QUALITY_PRODUCT_CATALOG.map(
    (template) => {
      const effectiveMinAqi =
        sensitivity === "high"
          ? Math.max(50, template.recommendedMinAqi - 25)
          : sensitivity === "elevated"
            ? Math.max(60, template.recommendedMinAqi - 15)
            : template.recommendedMinAqi;

      let urgency: "critical" | "recommended" | "preventive" = "preventive";
      let reason = template.protectionPurpose;

      if (aqi >= Math.max(150, effectiveMinAqi + 30)) {
        urgency = template.priority === "essential" ? "critical" : "recommended";
        reason = `AQI ${aqi} is well above your ${threshold} limit — ${template.protectionPurpose.toLowerCase()}.`;
      } else if (aqi >= effectiveMinAqi || aqi > threshold) {
        urgency =
          template.priority === "essential" && sensitivity === "high"
            ? "critical"
            : "recommended";
        reason = `AQI ${aqi} meets the ${effectiveMinAqi} trigger (${sensitivity} sensitivity) — ${template.protectionPurpose.toLowerCase()}.`;
      } else if (aqi > 0) {
        urgency = "preventive";
        reason = `Good time to stock up ahead of haze spikes (current AQI ${aqi}).`;
      }

      return {
        template,
        urgency,
        reason,
        alreadyTracked: trackedSet.has(template.slug),
      };
    },
  );

  const urgencyOrder = { critical: 0, recommended: 1, preventive: 2 };
  const priorityOrder = { essential: 0, recommended: 1, optional: 2 };
  results.sort((a, b) => {
    if (urgencyOrder[a.urgency] !== urgencyOrder[b.urgency]) {
      return urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
    }
    return (
      priorityOrder[a.template.priority] - priorityOrder[b.template.priority]
    );
  });

  return results;
}

/**
 * Computes an HMAC-SHA256 hex digest using Web Crypto (supported in Convex runtime & Node 22).
 */
export async function computeHmacSha256Hex(
  secret: string,
  payload: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Constant-time string equality check for webhook token/HMAC verification.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function buildDirectCheckoutUrl(offer: {
  productUrl: string;
  checkoutUrl?: string;
  asin?: string;
  merchantDomain: string;
  quantity: number;
}): string {
  if (offer.checkoutUrl) return offer.checkoutUrl;
  const qty = Math.max(1, Math.round(offer.quantity || 1));
  if (offer.asin && offer.merchantDomain.includes("amazon.")) {
    return `https://www.${offer.merchantDomain}/gp/aws/cart/add.html?ASIN.1=${encodeURIComponent(offer.asin)}&Quantity.1=${qty}`;
  }
  return offer.productUrl;
}
