import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDirectCheckoutUrl,
  computeHmacSha256Hex,
  computeOfferRelevanceScore,
  constantTimeEqual,
  evaluateAutoPurchaseEligibility,
  extractAsinFromUrl,
  parsePriceString,
  parseProductPageHtml,
  parseShopifyProductJson,
  rankAndSelectBestOffer,
  recommendProductsForAirQuality,
  validateRetailerUrl,
} from "../convex/shoppingHelpers.ts";

test("validateRetailerUrl enforces HTTPS and blocks SSRF private/local hosts", () => {
  assert.equal(validateRetailerUrl("https://www.amazon.com/dp/B095FJ36H2").ok, true);
  assert.equal(validateRetailerUrl("http://example.com/item").ok, false);
  assert.equal(validateRetailerUrl("https://localhost:3000/secret").ok, false);
  assert.equal(validateRetailerUrl("https://127.0.0.1/admin").ok, false);
  assert.equal(validateRetailerUrl("https://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(validateRetailerUrl("https://10.0.0.1/internal").ok, false);
  assert.equal(validateRetailerUrl("https://192.168.1.5/router").ok, false);
  assert.equal(validateRetailerUrl("https://user:pass@shop.example.com/p").ok, false);
});

test("parsePriceString parses multi-currency strings accurately", () => {
  assert.deepEqual(parsePriceString("$24.99"), { amount: 24.99, currency: "USD" });
  assert.deepEqual(parsePriceString("฿1,290.00"), { amount: 1290, currency: "THB" });
  assert.deepEqual(parsePriceString("THB 890"), { amount: 890, currency: "THB" });
  assert.deepEqual(parsePriceString("€45,50"), { amount: 45.5, currency: "EUR" });
  assert.deepEqual(parsePriceString("€1.290,50"), { amount: 1290.5, currency: "EUR" });
  assert.deepEqual(parsePriceString("£19.50"), { amount: 19.5, currency: "GBP" });
  assert.equal(parsePriceString("free"), null);
});

test("extractAsinFromUrl extracts Amazon ASIN", () => {
  assert.equal(
    extractAsinFromUrl("https://www.amazon.com/3M-Aura-9205/dp/B095FJ36H2/ref=sr_1_1"),
    "B095FJ36H2",
  );
  assert.equal(extractAsinFromUrl("https://shop.example.com/dp/B095FJ36H2"), undefined);
});

test("parseProductPageHtml extracts JSON-LD Product offers and availability", () => {
  const html = `
    <html>
      <head>
        <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "Product",
          "name": "3M Aura 9205+ N95 Respirator 20-Pack",
          "sku": "3M-9205-20",
          "aggregateRating": { "@type": "AggregateRating", "ratingValue": "4.8", "reviewCount": "1420" },
          "offers": [
            {
              "@type": "Offer",
              "price": "21.50",
              "priceCurrency": "USD",
              "availability": "https://schema.org/InStock",
              "seller": { "@type": "Organization", "name": "CleanAir Direct" },
              "shippingDetails": {
                "@type": "OfferShippingDetails",
                "shippingRate": { "@type": "MonetaryAmount", "value": "3.50", "currency": "USD" }
              }
            },
            {
              "@type": "Offer",
              "price": "18.00",
              "priceCurrency": "USD",
              "availability": "https://schema.org/OutOfStock",
              "seller": { "@type": "Organization", "name": "SoldOut Depot" }
            }
          ]
        }
        </script>
      </head>
    </html>
  `;

  const offers = parseProductPageHtml(
    html,
    "https://cleanair.example.com/p/3m-aura",
    "USD",
  );
  assert.equal(offers.length, 2);
  assert.equal(offers[0].merchantName, "CleanAir Direct");
  assert.equal(offers[0].unitPrice, 21.5);
  assert.equal(offers[0].shippingCost, 3.5);
  assert.equal(offers[0].availability, "in_stock");
  assert.equal(offers[0].rating, 4.8);
  assert.equal(offers[1].availability, "out_of_stock");
});

test("parseProductPageHtml falls back to OpenGraph product meta tags", () => {
  const html = `
    <html>
      <head>
        <meta property="og:title" content="Levoit Core 300S HEPA Purifier" />
        <meta property="og:site_name" content="AirStore" />
        <meta property="product:price:amount" content="149.99" />
        <meta property="product:price:currency" content="USD" />
        <meta property="product:availability" content="in stock" />
      </head>
    </html>
  `;
  const offers = parseProductPageHtml(
    html,
    "https://airstore.example.com/levoit-300s",
    "USD",
  );
  assert.equal(offers.length, 1);
  assert.equal(offers[0].title, "Levoit Core 300S HEPA Purifier");
  assert.equal(offers[0].unitPrice, 149.99);
  assert.equal(offers[0].availability, "in_stock");
});

test("parseShopifyProductJson extracts variants and cart checkout URLs", () => {
  const payload = {
    product: {
      title: "KF94 PM2.5 Mask 50-Pack",
      images: [{ src: "https://cdn.example.com/mask.jpg" }],
      variants: [
        { id: 1001, title: "White", price: "29.00", available: true },
        { id: 1002, title: "Black", price: "27.00", available: false },
      ],
    },
  };
  const offers = parseShopifyProductJson(
    payload,
    "https://masks.example.com/products/kf94-50",
    "USD",
  );
  assert.equal(offers.length, 2);
  assert.equal(offers[0].availability, "in_stock");
  assert.equal(offers[0].checkoutUrl, "https://masks.example.com/cart/1001:1");
  assert.equal(offers[1].availability, "out_of_stock");
});

test("computeOfferRelevanceScore penalizes accessories for air purifiers", () => {
  const product = {
    name: "Xiaomi Smart Air Purifier 4",
    searchQuery: "Xiaomi Smart Air Purifier 4 HEPA",
    category: "air_purifier" as const,
    brand: "Xiaomi",
    model: "Smart Air Purifier 4",
  };
  const purifierScore = computeOfferRelevanceScore(
    product,
    "Xiaomi Smart Air Purifier 4 True HEPA Indoor Cleaner",
  );
  const filterAccessoryScore = computeOfferRelevanceScore(
    product,
    "Xiaomi 4 Replacement Filter Only Pack",
  );
  assert.ok(purifierScore >= 0.7, `Expected high purifier score, got ${purifierScore}`);
  assert.ok(
    filterAccessoryScore < 0.45,
    `Expected accessory penalty < 0.45, got ${filterAccessoryScore}`,
  );
});

test("rankAndSelectBestOffer ignores out-of-stock, blocked merchants, and wrong currency", () => {
  const analysis = rankAndSelectBestOffer({
    product: {
      name: "3M Aura 9205+ N95 Respirator 20-Pack",
      searchQuery: "3M Aura 9205+ N95 20 pack",
      category: "mask",
      brand: "3M",
      model: "Aura 9205+",
      desiredQuantity: 2,
      unitPackCount: 20,
      currency: "USD",
    },
    preferredCurrency: "USD",
    minRelevanceScore: 0.45,
    requireInStock: true,
    allowedMerchants: [],
    blockedMerchants: ["shady-reseller"],
    rawOffers: [
      {
        provider: "serpapi_google_shopping",
        title: "3M Aura 9205+ N95 Respirator 20-Pack",
        merchantName: "SoldOutStore",
        productUrl: "https://soldout.example.com/1",
        unitPrice: 12,
        shippingCost: 0,
        shippingKnown: true,
        currency: "USD",
        availability: "out_of_stock",
      },
      {
        provider: "serpapi_google_shopping",
        title: "3M Aura 9205+ N95 Respirator 20-Pack",
        merchantName: "Shady-Reseller",
        productUrl: "https://shady-reseller.example.com/1",
        unitPrice: 14,
        shippingCost: 0,
        shippingKnown: true,
        currency: "USD",
        availability: "in_stock",
      },
      {
        provider: "serpapi_google_shopping",
        title: "3M Aura 9205+ N95 Respirator 20-Pack",
        merchantName: "EuroShop",
        productUrl: "https://euro.example.eu/1",
        unitPrice: 15,
        shippingCost: 0,
        shippingKnown: true,
        currency: "EUR",
        availability: "in_stock",
      },
      {
        provider: "serpapi_google_shopping",
        title: "3M Aura 9205+ N95 Respirator 20-Pack",
        merchantName: "HomeDepot",
        productUrl: "https://homedepot.com/p/3m",
        unitPrice: 22,
        shippingCost: 0,
        shippingKnown: true,
        currency: "USD",
        availability: "in_stock",
      },
      {
        provider: "serper_google_shopping",
        title: "3M Aura 9205+ N95 Respirator 20-Pack",
        merchantName: "Amazon",
        productUrl: "https://www.amazon.com/dp/B095FJ36H2",
        unitPrice: 18,
        shippingCost: 4,
        shippingKnown: true,
        currency: "USD",
        availability: "in_stock",
      },
    ],
  });

  // Qty 2: Amazon = 18*2 + 4 = 40; HomeDepot = 22*2 + 0 = 44
  assert.ok(analysis.bestOffer);
  assert.equal(analysis.bestOffer.merchantName, "Amazon");
  assert.equal(analysis.bestOffer.totalLandedPrice, 40);
  assert.equal(analysis.bestOffer.pricePerItemInPack, 1); // $40 / (2 * 20 masks)
  assert.equal(analysis.savingsVsHighest, 4);
  assert.equal(analysis.currencyMismatchCount, 1);
});

test("evaluateAutoPurchaseEligibility enforces all financial, cooldown, and trigger guardrails", () => {
  const now = Date.UTC(2026, 11, 12, 8, 0, 0);
  const baseSettings = {
    autoPurchaseEnabled: true,
    mode: "auto_purchase" as const,
    currency: "USD",
    maxPerOrderAmount: 50,
    maxMonthlyBudget: 120,
    cooldownHoursPerProduct: 72,
    triggerOnPriceDrop: true,
    triggerOnHighAqi: true,
    triggerOnRestock: true,
    aqiTriggerThreshold: 120,
    requireInStock: true,
    minRelevanceScore: 0.45,
    allowedMerchants: [],
    blockedMerchants: [],
    dryRunOnly: false,
  };
  const baseProduct = {
    id: "prod_1",
    name: "3M Aura 9205+ N95",
    autoBuyEnabled: true,
    recommendedMinAqi: 100,
    targetMaxPrice: 30,
  };
  const bestOffer = {
    provider: "serpapi_google_shopping" as const,
    offerFingerprint: "fp_1",
    title: "3M Aura 9205+ N95 20-Pack",
    merchantName: "Amazon",
    merchantDomain: "amazon.com",
    productUrl: "https://www.amazon.com/dp/B095FJ36H2",
    unitPrice: 24,
    shippingCost: 0,
    shippingKnown: true,
    totalLandedPrice: 24,
    currency: "USD",
    availability: "in_stock" as const,
    relevanceScore: 0.92,
    isBestOffer: true,
    rank: 1,
  };

  // 1. Happy path -> execute_auto_purchase
  const passEval = evaluateAutoPurchaseEligibility({
    now,
    settings: baseSettings,
    product: baseProduct,
    bestOffer,
    currentAqi: 165,
    monthlySpendUsed: 40,
  });
  assert.equal(passEval.eligible, true);
  assert.equal(passEval.action, "execute_auto_purchase");

  // 2. Dry-run safety -> execute_dry_run
  const dryEval = evaluateAutoPurchaseEligibility({
    now,
    settings: { ...baseSettings, dryRunOnly: true },
    product: baseProduct,
    bestOffer,
    currentAqi: 165,
    monthlySpendUsed: 40,
  });
  assert.equal(dryEval.eligible, true);
  assert.equal(dryEval.action, "execute_dry_run");

  // 3. Approval mode -> stage_approval
  const approvalEval = evaluateAutoPurchaseEligibility({
    now,
    settings: { ...baseSettings, mode: "approval_required" },
    product: baseProduct,
    bestOffer,
    currentAqi: 165,
    monthlySpendUsed: 40,
  });
  assert.equal(approvalEval.eligible, true);
  assert.equal(approvalEval.action, "stage_approval");

  // 4. Exceeds monthly budget -> blocked
  const overBudget = evaluateAutoPurchaseEligibility({
    now,
    settings: baseSettings,
    product: baseProduct,
    bestOffer,
    currentAqi: 165,
    monthlySpendUsed: 105, // 105 + 24 = 129 > 120
  });
  assert.equal(overBudget.eligible, false);
  assert.equal(overBudget.action, "none");
  assert.equal(
    overBudget.checks.find((c) => c.rule === "monthly_budget_cap")?.passed,
    false,
  );

  // 5. Cooldown active -> blocked
  const cooldownBlocked = evaluateAutoPurchaseEligibility({
    now,
    settings: baseSettings,
    product: { ...baseProduct, lastAutoPurchasedAt: now - 12 * 3600_000 },
    bestOffer,
    currentAqi: 165,
    monthlySpendUsed: 0,
  });
  assert.equal(cooldownBlocked.eligible, false);
  assert.equal(
    cooldownBlocked.checks.find((c) => c.rule === "product_cooldown")?.passed,
    false,
  );

  // 6. High AQI trigger fires even without targetMaxPrice set
  const aqiOnly = evaluateAutoPurchaseEligibility({
    now,
    settings: { ...baseSettings, triggerOnPriceDrop: false },
    product: { ...baseProduct, targetMaxPrice: undefined },
    bestOffer,
    currentAqi: 155,
    monthlySpendUsed: 0,
  });
  assert.equal(aqiOnly.eligible, true);
  assert.equal(aqiOnly.action, "execute_auto_purchase");
});

test("recommendProductsForAirQuality elevates urgency on high AQI and high sensitivity", () => {
  const highAqiRecs = recommendProductsForAirQuality({
    aqi: 185,
    pm25: 120,
    personalThreshold: 90,
    sensitivity: "high",
    trackedSlugs: ["3m-aura-9205-n95-20pk"],
  });
  assert.ok(highAqiRecs.length >= 8);
  assert.equal(highAqiRecs[0].urgency, "critical");
  assert.equal(
    highAqiRecs.find((r) => r.template.slug === "3m-aura-9205-n95-20pk")
      ?.alreadyTracked,
    true,
  );
});

test("HMAC-SHA256 signing & Amazon direct checkout URL builder", async () => {
  const sig1 = await computeHmacSha256Hex("secret-key", '{"orderId":"123"}');
  const sig2 = await computeHmacSha256Hex("secret-key", '{"orderId":"123"}');
  const sig3 = await computeHmacSha256Hex("other-key", '{"orderId":"123"}');
  assert.equal(sig1.length, 64);
  assert.equal(constantTimeEqual(sig1, sig2), true);
  assert.equal(constantTimeEqual(sig1, sig3), false);

  const amazonUrl = buildDirectCheckoutUrl({
    productUrl: "https://www.amazon.com/dp/B095FJ36H2",
    asin: "B095FJ36H2",
    merchantDomain: "amazon.com",
    quantity: 2,
  });
  assert.equal(
    amazonUrl,
    "https://www.amazon.com/gp/aws/cart/add.html?ASIN.1=B095FJ36H2&Quantity.1=2",
  );
});
