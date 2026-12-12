import {
  extractAsinFromUrl,
  formatMerchantNameFromDomain,
  normalizeAvailability,
  normalizeCurrencyCode,
  parsePriceString,
  parseProductPageHtml,
  parseShippingCost,
  parseShopifyProductJson,
  type ProductCategory,
  type RawProviderOffer,
  validateRetailerUrl,
} from "./shoppingHelpers";

const DEFAULT_TIMEOUT_MS = 12_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export interface ProviderFetchResult {
  provider: string;
  offers: RawProviderOffer[];
  error?: string;
}

export interface ShoppingProviderEnv {
  SERPAPI_API_KEY?: string;
  SERPER_API_KEY?: string;
  RAINFOREST_API_KEY?: string;
  SHOPPING_CUSTOM_CATALOG_URL?: string;
  SHOPPING_CUSTOM_CATALOG_TOKEN?: string;
  GEMINI_API_KEY?: string;
}

function resolveAmazonDomainForCountry(countryCode: string): string {
  switch (countryCode.toUpperCase()) {
    case "GB":
    case "UK":
      return "amazon.co.uk";
    case "DE":
      return "amazon.de";
    case "FR":
      return "amazon.fr";
    case "JP":
      return "amazon.co.jp";
    case "CA":
      return "amazon.ca";
    case "AU":
      return "amazon.com.au";
    case "SG":
      return "amazon.sg";
    default:
      return "amazon.com";
  }
}

/**
 * Live Google Shopping price & availability lookup via SerpApi.
 * Docs: https://serpapi.com/google-shopping-api
 */
export async function fetchSerpApiOffers(params: {
  apiKey: string;
  query: string;
  countryCode: string;
  languageCode: string;
  currency: string;
  limit?: number;
}): Promise<ProviderFetchResult> {
  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google_shopping");
  url.searchParams.set("q", params.query);
  url.searchParams.set("gl", params.countryCode.toLowerCase());
  url.searchParams.set("hl", params.languageCode.toLowerCase());
  url.searchParams.set("num", String(params.limit ?? 15));
  url.searchParams.set("api_key", params.apiKey);

  try {
    const resp = await fetchWithTimeout(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!resp.ok) {
      return {
        provider: "serpapi_google_shopping",
        offers: [],
        error: `SerpApi returned HTTP ${resp.status}`,
      };
    }

    const json = (await resp.json()) as {
      error?: string;
      shopping_results?: Array<{
        product_id?: string;
        title?: string;
        source?: string;
        link?: string;
        product_link?: string;
        thumbnail?: string;
        price?: string;
        extracted_price?: number;
        delivery?: string;
        rating?: number;
        reviews?: number;
        tag?: string;
        extensions?: string[];
      }>;
    };

    if (json.error) {
      return {
        provider: "serpapi_google_shopping",
        offers: [],
        error: `SerpApi error: ${json.error}`,
      };
    }

    const offers: RawProviderOffer[] = [];
    for (const item of json.shopping_results ?? []) {
      const productUrl = item.link ?? item.product_link;
      if (!productUrl || !item.title) continue;

      const parsedPrice =
        typeof item.extracted_price === "number" &&
        Number.isFinite(item.extracted_price) &&
        item.extracted_price > 0
          ? {
              amount: item.extracted_price,
              currency:
                parsePriceString(item.price, params.currency)?.currency ??
                normalizeCurrencyCode(params.currency),
            }
          : parsePriceString(item.price, params.currency);

      if (!parsedPrice || parsedPrice.amount <= 0) continue;

      const ship = parseShippingCost(item.delivery, parsedPrice.currency);
      const stockHints = [
        item.delivery,
        item.tag,
        ...(item.extensions ?? []),
      ]
        .filter(Boolean)
        .join(" | ");
      const normalizedAvail = normalizeAvailability(stockHints);
      // Google Shopping active listings with a live price & delivery are typically in stock unless tagged otherwise
      const availability =
        normalizedAvail === "unknown" ? "in_stock" : normalizedAvail;

      offers.push({
        provider: "serpapi_google_shopping",
        externalId: item.product_id,
        asin: extractAsinFromUrl(productUrl),
        title: item.title,
        merchantName: item.source ?? "Google Shopping Retailer",
        productUrl,
        imageUrl: item.thumbnail,
        unitPrice: parsedPrice.amount,
        shippingCost: ship.shippingCost,
        shippingKnown: ship.shippingKnown,
        currency: parsedPrice.currency,
        availability,
        stockText: stockHints || "Listed on Google Shopping",
        deliveryEstimate: item.delivery,
        rating:
          typeof item.rating === "number" && Number.isFinite(item.rating)
            ? item.rating
            : undefined,
        reviewCount:
          typeof item.reviews === "number" && Number.isFinite(item.reviews)
            ? item.reviews
            : undefined,
      });
    }

    return { provider: "serpapi_google_shopping", offers };
  } catch (err) {
    return {
      provider: "serpapi_google_shopping",
      offers: [],
      error: err instanceof Error ? err.message : "SerpApi request failed",
    };
  }
}

/**
 * Live Google Shopping price & availability lookup via Serper.dev.
 * Docs: https://serper.dev/
 */
export async function fetchSerperOffers(params: {
  apiKey: string;
  query: string;
  countryCode: string;
  languageCode: string;
  currency: string;
  limit?: number;
}): Promise<ProviderFetchResult> {
  try {
    const resp = await fetchWithTimeout("https://google.serper.dev/shopping", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": params.apiKey,
      },
      body: JSON.stringify({
        q: params.query,
        gl: params.countryCode.toLowerCase(),
        hl: params.languageCode.toLowerCase(),
        num: params.limit ?? 15,
      }),
    });

    if (!resp.ok) {
      return {
        provider: "serper_google_shopping",
        offers: [],
        error: `Serper returned HTTP ${resp.status}`,
      };
    }

    const json = (await resp.json()) as {
      shopping?: Array<{
        productId?: string;
        title?: string;
        source?: string;
        link?: string;
        price?: string;
        delivery?: string;
        imageUrl?: string;
        rating?: number;
        ratingCount?: number;
      }>;
    };

    const offers: RawProviderOffer[] = [];
    for (const item of json.shopping ?? []) {
      if (!item.link || !item.title) continue;
      const parsedPrice = parsePriceString(item.price, params.currency);
      if (!parsedPrice || parsedPrice.amount <= 0) continue;

      const ship = parseShippingCost(item.delivery, parsedPrice.currency);
      const avail = normalizeAvailability(item.delivery);

      offers.push({
        provider: "serper_google_shopping",
        externalId: item.productId,
        asin: extractAsinFromUrl(item.link),
        title: item.title,
        merchantName: item.source ?? "Google Shopping Retailer",
        productUrl: item.link,
        imageUrl: item.imageUrl,
        unitPrice: parsedPrice.amount,
        shippingCost: ship.shippingCost,
        shippingKnown: ship.shippingKnown,
        currency: parsedPrice.currency,
        availability: avail === "unknown" ? "in_stock" : avail,
        stockText: item.delivery || "Listed on Google Shopping",
        deliveryEstimate: item.delivery,
        rating:
          typeof item.rating === "number" && Number.isFinite(item.rating)
            ? item.rating
            : undefined,
        reviewCount:
          typeof item.ratingCount === "number" &&
          Number.isFinite(item.ratingCount)
            ? item.ratingCount
            : undefined,
      });
    }

    return { provider: "serper_google_shopping", offers };
  } catch (err) {
    return {
      provider: "serper_google_shopping",
      offers: [],
      error: err instanceof Error ? err.message : "Serper request failed",
    };
  }
}

/**
 * Live Amazon price & availability lookup via Rainforest API.
 * Docs: https://www.rainforestapi.com/docs/
 */
export async function fetchRainforestAmazonOffers(params: {
  apiKey: string;
  query: string;
  asin?: string;
  countryCode: string;
  currency: string;
}): Promise<ProviderFetchResult> {
  const amazonDomain = resolveAmazonDomainForCountry(params.countryCode);
  const url = new URL("https://api.rainforestapi.com/request");
  url.searchParams.set("api_key", params.apiKey);
  url.searchParams.set("amazon_domain", amazonDomain);

  if (params.asin) {
    url.searchParams.set("type", "product");
    url.searchParams.set("asin", params.asin);
  } else {
    url.searchParams.set("type", "search");
    url.searchParams.set("search_term", params.query);
  }

  try {
    const resp = await fetchWithTimeout(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!resp.ok) {
      return {
        provider: "rainforest_amazon",
        offers: [],
        error: `Rainforest API returned HTTP ${resp.status}`,
      };
    }

    const json = (await resp.json()) as {
      product?: {
        asin?: string;
        title?: string;
        link?: string;
        main_image?: { link?: string };
        rating?: number;
        ratings_total?: number;
        buybox_winner?: {
          price?: { value?: number; currency?: string; raw?: string };
          shipping?: { raw?: string; value?: number };
          availability?: { type?: string; raw?: string };
          fulfillment?: { is_sold_by_amazon?: boolean; third_party_seller?: { name?: string } };
        };
      };
      search_results?: Array<{
        asin?: string;
        title?: string;
        link?: string;
        image?: string;
        rating?: number;
        ratings_total?: number;
        is_prime?: boolean;
        price?: { value?: number; currency?: string; raw?: string };
        delivery?: { tagline?: string };
      }>;
    };

    const offers: RawProviderOffer[] = [];

    if (json.product) {
      const p = json.product;
      const bb = p.buybox_winner;
      const priceVal = bb?.price?.value;
      const priceCurrency = normalizeCurrencyCode(
        bb?.price?.currency,
        params.currency,
      );
      if (
        p.title &&
        p.link &&
        typeof priceVal === "number" &&
        Number.isFinite(priceVal) &&
        priceVal > 0
      ) {
        const merchantName = bb?.fulfillment?.is_sold_by_amazon
          ? `Amazon (${amazonDomain})`
          : bb?.fulfillment?.third_party_seller?.name ??
            `Amazon (${amazonDomain})`;
        const ship =
          typeof bb?.shipping?.value === "number"
            ? { shippingCost: bb.shipping.value, shippingKnown: true }
            : parseShippingCost(bb?.shipping?.raw, priceCurrency);
        offers.push({
          provider: "rainforest_amazon",
          externalId: p.asin,
          asin: p.asin,
          title: p.title,
          merchantName,
          productUrl: p.link,
          imageUrl: p.main_image?.link,
          unitPrice: priceVal,
          shippingCost: ship.shippingCost,
          shippingKnown: ship.shippingKnown,
          currency: priceCurrency,
          availability: normalizeAvailability(
            bb?.availability?.raw ?? bb?.availability?.type ?? "in_stock",
          ),
          stockText: bb?.availability?.raw ?? bb?.availability?.type,
          deliveryEstimate: bb?.shipping?.raw,
          rating: p.rating,
          reviewCount: p.ratings_total,
        });
      }
    }

    for (const item of (json.search_results ?? []).slice(0, 10)) {
      if (!item.title || !item.link) continue;
      const parsedPrice =
        typeof item.price?.value === "number" &&
        Number.isFinite(item.price.value) &&
        item.price.value > 0
          ? {
              amount: item.price.value,
              currency: normalizeCurrencyCode(
                item.price.currency,
                params.currency,
              ),
            }
          : parsePriceString(item.price?.raw, params.currency);
      if (!parsedPrice || parsedPrice.amount <= 0) continue;

      const ship = item.is_prime
        ? { shippingCost: 0, shippingKnown: true }
        : parseShippingCost(item.delivery?.tagline, parsedPrice.currency);

      offers.push({
        provider: "rainforest_amazon",
        externalId: item.asin,
        asin: item.asin,
        title: item.title,
        merchantName: `Amazon (${amazonDomain})`,
        productUrl: item.link,
        imageUrl: item.image,
        unitPrice: parsedPrice.amount,
        shippingCost: ship.shippingCost,
        shippingKnown: ship.shippingKnown,
        currency: parsedPrice.currency,
        availability: "in_stock",
        stockText: item.is_prime ? "In stock (Prime)" : "Listed on Amazon",
        deliveryEstimate: item.delivery?.tagline,
        rating: item.rating,
        reviewCount: item.ratings_total,
      });
    }

    return { provider: "rainforest_amazon", offers };
  } catch (err) {
    return {
      provider: "rainforest_amazon",
      offers: [],
      error:
        err instanceof Error ? err.message : "Rainforest API request failed",
    };
  }
}

/**
 * Queries an optional custom catalog / merchant aggregator HTTP endpoint
 * (for example, a Shopee / Lazada / local pharmacy live pricing bridge).
 */
export async function fetchCustomCatalogOffers(params: {
  catalogUrl: string;
  token?: string;
  query: string;
  category: ProductCategory;
  countryCode: string;
  currency: string;
  asin?: string;
}): Promise<ProviderFetchResult> {
  const valid = validateRetailerUrl(params.catalogUrl);
  if (!valid.ok) {
    return {
      provider: "custom_feed",
      offers: [],
      error: `Invalid SHOPPING_CUSTOM_CATALOG_URL: ${valid.reason}`,
    };
  }

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (params.token?.trim()) {
      headers.Authorization = `Bearer ${params.token.trim()}`;
    }

    const resp = await fetchWithTimeout(valid.normalizedUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        query: params.query,
        category: params.category,
        countryCode: params.countryCode,
        currency: params.currency,
        asin: params.asin,
      }),
    });

    if (!resp.ok) {
      return {
        provider: "custom_feed",
        offers: [],
        error: `Custom catalog endpoint returned HTTP ${resp.status}`,
      };
    }

    const json = (await resp.json()) as {
      offers?: Array<{
        id?: string;
        asin?: string;
        title?: string;
        merchantName?: string;
        productUrl?: string;
        checkoutUrl?: string;
        imageUrl?: string;
        unitPrice?: number;
        shippingCost?: number;
        currency?: string;
        availability?: string | boolean;
        stockText?: string;
        deliveryEstimate?: string;
        rating?: number;
        reviewCount?: number;
      }>;
    };

    const offers: RawProviderOffer[] = [];
    for (const item of json.offers ?? []) {
      if (
        !item.title ||
        !item.productUrl ||
        typeof item.unitPrice !== "number" ||
        !Number.isFinite(item.unitPrice) ||
        item.unitPrice <= 0
      ) {
        continue;
      }
      offers.push({
        provider: "custom_feed",
        externalId: item.id,
        asin: item.asin ?? extractAsinFromUrl(item.productUrl),
        title: item.title,
        merchantName: item.merchantName ?? "Custom Merchant",
        productUrl: item.productUrl,
        checkoutUrl: item.checkoutUrl,
        imageUrl: item.imageUrl,
        unitPrice: item.unitPrice,
        shippingCost: item.shippingCost ?? 0,
        shippingKnown: item.shippingCost !== undefined,
        currency: normalizeCurrencyCode(item.currency, params.currency),
        availability: normalizeAvailability(item.availability),
        stockText: item.stockText,
        deliveryEstimate: item.deliveryEstimate,
        rating: item.rating,
        reviewCount: item.reviewCount,
      });
    }

    return { provider: "custom_feed", offers };
  } catch (err) {
    return {
      provider: "custom_feed",
      offers: [],
      error:
        err instanceof Error ? err.message : "Custom catalog request failed",
    };
  }
}

/**
 * Fetches live price & availability directly from retailer product URLs
 * by parsing Shopify `.json` endpoints, JSON-LD `schema.org/Product` offers,
 * and OpenGraph / product meta tags. Works with zero API keys.
 */
export async function fetchDirectUrlOffers(params: {
  urls: string[];
  fallbackCurrency: string;
}): Promise<ProviderFetchResult> {
  if (params.urls.length === 0) {
    return { provider: "direct_url_jsonld", offers: [] };
  }

  const offers: RawProviderOffer[] = [];
  const errors: string[] = [];

  await Promise.allSettled(
    params.urls.slice(0, 8).map(async (rawUrl) => {
      const validated = validateRetailerUrl(rawUrl);
      if (!validated.ok) {
        errors.push(`${rawUrl}: ${validated.reason}`);
        return;
      }

      const targetUrl = validated.normalizedUrl;

      // 1. If URL looks like a Shopify product page (`/products/<handle>`), try Shopify JSON endpoint first
      try {
        const parsed = new URL(targetUrl);
        if (/\/products\/[^/]+\/?$/i.test(parsed.pathname)) {
          const shopifyJsonUrl = `${parsed.origin}${parsed.pathname.replace(/\/$/, "")}.json`;
          const shopifyResp = await fetchWithTimeout(
            shopifyJsonUrl,
            {
              method: "GET",
              headers: {
                Accept: "application/json",
                "User-Agent": "doolae-air-quality-shopping-agent/1.0",
              },
            },
            8_000,
          );
          if (shopifyResp.ok) {
            const shopifyPayload = await shopifyResp.json();
            const shopifyOffers = parseShopifyProductJson(
              shopifyPayload,
              targetUrl,
              params.fallbackCurrency,
            );
            if (shopifyOffers.length > 0) {
              offers.push(...shopifyOffers);
              return;
            }
          }
        }
      } catch {
        // Not a Shopify JSON endpoint; proceed to HTML JSON-LD / OpenGraph parsing
      }

      // 2. Fetch live HTML and parse JSON-LD / OpenGraph product metadata
      try {
        const resp = await fetchWithTimeout(targetUrl, {
          method: "GET",
          headers: {
            Accept:
              "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "User-Agent":
              "Mozilla/5.0 (compatible; DoolaeShoppingAgent/1.0; +https://doolae.app)",
          },
          redirect: "follow",
        });

        if (!resp.ok) {
          errors.push(
            `${formatMerchantNameFromDomain(validated.domain)} returned HTTP ${resp.status}`,
          );
          return;
        }

        const html = await resp.text();
        // Guard against enormous pages by scanning up to 1.2 MB
        const clipped = html.length > 1_200_000 ? html.slice(0, 1_200_000) : html;
        const parsedOffers = parseProductPageHtml(
          clipped,
          targetUrl,
          params.fallbackCurrency,
        );

        if (parsedOffers.length === 0) {
          errors.push(
            `${validated.domain}: no JSON-LD or OpenGraph product price found`,
          );
          return;
        }

        offers.push(...parsedOffers);
      } catch (err) {
        errors.push(
          `${validated.domain}: ${err instanceof Error ? err.message : "fetch failed"}`,
        );
      }
    }),
  );

  return {
    provider: "direct_url_jsonld",
    offers,
    error: errors.length > 0 ? errors.join("; ") : undefined,
  };
}

/**
 * Queries every configured live shopping provider + product direct URLs in parallel.
 */
export async function fetchAllLiveOffersForProduct(params: {
  env: ShoppingProviderEnv;
  product: {
    searchQuery: string;
    category: ProductCategory;
    directUrls: string[];
    asin?: string;
  };
  countryCode: string;
  languageCode: string;
  currency: string;
}): Promise<{
  offers: RawProviderOffer[];
  providersAttempted: string[];
  providerErrors: string[];
  hadAnySource: boolean;
}> {
  const tasks: Promise<ProviderFetchResult>[] = [];

  if (params.env.SERPAPI_API_KEY?.trim()) {
    tasks.push(
      fetchSerpApiOffers({
        apiKey: params.env.SERPAPI_API_KEY.trim(),
        query: params.product.searchQuery,
        countryCode: params.countryCode,
        languageCode: params.languageCode,
        currency: params.currency,
      }),
    );
  }

  if (params.env.SERPER_API_KEY?.trim()) {
    tasks.push(
      fetchSerperOffers({
        apiKey: params.env.SERPER_API_KEY.trim(),
        query: params.product.searchQuery,
        countryCode: params.countryCode,
        languageCode: params.languageCode,
        currency: params.currency,
      }),
    );
  }

  if (params.env.RAINFOREST_API_KEY?.trim()) {
    tasks.push(
      fetchRainforestAmazonOffers({
        apiKey: params.env.RAINFOREST_API_KEY.trim(),
        query: params.product.searchQuery,
        asin: params.product.asin,
        countryCode: params.countryCode,
        currency: params.currency,
      }),
    );
  }

  if (params.env.SHOPPING_CUSTOM_CATALOG_URL?.trim()) {
    tasks.push(
      fetchCustomCatalogOffers({
        catalogUrl: params.env.SHOPPING_CUSTOM_CATALOG_URL.trim(),
        token: params.env.SHOPPING_CUSTOM_CATALOG_TOKEN?.trim(),
        query: params.product.searchQuery,
        category: params.product.category,
        countryCode: params.countryCode,
        currency: params.currency,
        asin: params.product.asin,
      }),
    );
  }

  if (params.product.directUrls.length > 0) {
    tasks.push(
      fetchDirectUrlOffers({
        urls: params.product.directUrls,
        fallbackCurrency: params.currency,
      }),
    );
  }

  if (tasks.length === 0) {
    return {
      offers: [],
      providersAttempted: [],
      providerErrors: [],
      hadAnySource: false,
    };
  }

  const settled = await Promise.all(tasks);
  const offers: RawProviderOffer[] = [];
  const providersAttempted: string[] = [];
  const providerErrors: string[] = [];

  for (const res of settled) {
    providersAttempted.push(res.provider);
    offers.push(...res.offers);
    if (res.error) {
      providerErrors.push(`${res.provider}: ${res.error}`);
    }
  }

  return {
    offers,
    providersAttempted,
    providerErrors,
    hadAnySource: true,
  };
}

/**
 * Optional Gemini deal & air-quality protection brief generator.
 * Returns null cleanly if GEMINI_API_KEY is unset or request fails.
 */
export async function generateGeminiShoppingSummary(params: {
  geminiApiKey?: string;
  aqi?: number;
  personalThreshold?: number;
  productHighlights: Array<{
    name: string;
    availability: string;
    bestPrice?: number;
    currency: string;
    merchant?: string;
    autoPurchaseAction: string;
  }>;
}): Promise<string | null> {
  const apiKey = params.geminiApiKey?.trim();
  if (!apiKey || params.productHighlights.length === 0) return null;

  try {
    const prompt = [
      "You are doolae's air-quality shopping agent.",
      "Write a concise 2-sentence actionable summary of the live price check results below.",
      `Current AQI: ${params.aqi ?? "unknown"}, personal threshold: ${params.personalThreshold ?? "unknown"}.`,
      `Results JSON: ${JSON.stringify(params.productHighlights)}`,
      "Mention the best verified in-stock deal and any auto-purchase or approval actions taken. Never invent prices.",
    ].join("\n");

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 180 },
        }),
      },
      8_000,
    );
    if (!resp.ok) return null;

    const json = (await resp.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  }
}
