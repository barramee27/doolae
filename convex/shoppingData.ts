import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  env,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { computeUserContext, getSiteUrl } from "./garminHelpers";
import {
  AIR_QUALITY_PRODUCT_CATALOG,
  type AgentMode,
  buildDirectCheckoutUrl,
  extractAsinFromUrl,
  extractDomain,
  normalizeCurrencyCode,
  type OfferAvailability,
  type OrderStatus,
  rankAndSelectBestOffer,
  recommendProductsForAirQuality,
  resolveShoppingProviderConfig,
  roundMoney,
  slugifyProductName,
  validateRetailerUrl,
} from "./shoppingHelpers";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const SPEND_COUNTING_STATUSES = new Set<OrderStatus>([
  "processing",
  "ordered",
  "shipped",
  "delivered",
]);

const categoryValidator = v.union(
  v.literal("mask"),
  v.literal("air_purifier"),
  v.literal("replacement_filter"),
  v.literal("aqi_monitor"),
  v.literal("nasal_eye_care"),
  v.literal("car_cabin_filter"),
  v.literal("window_seal"),
);

const availabilityValidator = v.union(
  v.literal("in_stock"),
  v.literal("low_stock"),
  v.literal("preorder"),
  v.literal("out_of_stock"),
  v.literal("unknown"),
);

const providerValidator = v.union(
  v.literal("serpapi_google_shopping"),
  v.literal("serper_google_shopping"),
  v.literal("rainforest_amazon"),
  v.literal("direct_url_jsonld"),
  v.literal("custom_feed"),
  v.literal("manual_quote"),
);

const modeValidator = v.union(
  v.literal("monitor_only"),
  v.literal("approval_required"),
  v.literal("auto_purchase"),
);

const orderStatusValidator = v.union(
  v.literal("awaiting_approval"),
  v.literal("awaiting_checkout_provider"),
  v.literal("processing"),
  v.literal("ordered"),
  v.literal("shipped"),
  v.literal("delivered"),
  v.literal("dry_run_completed"),
  v.literal("cancelled"),
  v.literal("rejected"),
  v.literal("failed"),
);

const executorValidator = v.union(
  v.literal("purchase_webhook"),
  v.literal("zinc_amazon"),
  v.literal("direct_checkout_handoff"),
  v.literal("dry_run_simulator"),
);

const shippingAddressValidator = v.object({
  fullName: v.string(),
  addressLine1: v.string(),
  addressLine2: v.optional(v.string()),
  city: v.string(),
  state: v.optional(v.string()),
  postalCode: v.string(),
  country: v.string(),
  phone: v.optional(v.string()),
  email: v.optional(v.string()),
});

const guardrailCheckValidator = v.object({
  rule: v.string(),
  passed: v.boolean(),
  detail: v.string(),
});

export function buildDefaultAgentSettings(userId: string) {
  return {
    userId,
    autoPurchaseEnabled: false,
    mode: "monitor_only" as AgentMode,
    scheduledMonitoringEnabled: false,
    checkIntervalMinutes: 180,
    currency: "USD",
    countryCode: "US",
    languageCode: "en",
    maxPerOrderAmount: 100,
    maxMonthlyBudget: 300,
    cooldownHoursPerProduct: 72,
    triggerOnPriceDrop: true,
    triggerOnHighAqi: true,
    triggerOnRestock: false,
    aqiTriggerThreshold: undefined as number | undefined,
    requireInStock: true,
    minRelevanceScore: 0.45,
    allowedMerchants: [] as string[],
    blockedMerchants: [] as string[],
    dryRunOnly: true,
    shippingAddress: undefined,
    lastCheckAt: undefined as number | undefined,
    updatedAt: 0,
  };
}

function calculateRollingMonthlySpend(
  orders: Doc<"shoppingOrders">[],
  now: number,
  currency: string,
): { monthlySpendUsed: number; pendingApprovalSpend: number } {
  const cutoff = now - THIRTY_DAYS_MS;
  const targetCurrency = normalizeCurrencyCode(currency);
  let monthlySpendUsed = 0;
  let pendingApprovalSpend = 0;

  for (const order of orders) {
    if (order.createdAt < cutoff) continue;
    if (normalizeCurrencyCode(order.currency) !== targetCurrency) continue;
    if (SPEND_COUNTING_STATUSES.has(order.status)) {
      monthlySpendUsed += order.totalAmount;
    } else if (order.status === "awaiting_approval") {
      pendingApprovalSpend += order.totalAmount;
    }
  }

  return {
    monthlySpendUsed: roundMoney(monthlySpendUsed),
    pendingApprovalSpend: roundMoney(pendingApprovalSpend),
  };
}

export const getShoppingConfig = query({
  args: {},
  handler: async () => {
    const providerConfig = resolveShoppingProviderConfig(env);
    const siteUrl = getSiteUrl();
    return {
      providerConfig,
      orderWebhookUrl: `${siteUrl}/api/shopping/orders/webhook`,
      healthUrl: `${siteUrl}/api/shopping/health`,
      catalogTemplates: AIR_QUALITY_PRODUCT_CATALOG,
    };
  },
});

export const getShoppingDashboard = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const now = Date.now();
    const providerConfig = resolveShoppingProviderConfig(env);

    const [
      settingsDoc,
      activeProducts,
      pausedProducts,
      recentOrders,
      recentRuns,
      latestAqi,
      connection,
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
    ] = await Promise.all([
      ctx.db
        .query("shoppingAgentSettings")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("shoppingProducts")
        .withIndex("by_user_status", (q) =>
          q.eq("userId", userId).eq("status", "active"),
        )
        .take(50),
      ctx.db
        .query("shoppingProducts")
        .withIndex("by_user_status", (q) =>
          q.eq("userId", userId).eq("status", "paused"),
        )
        .take(25),
      ctx.db
        .query("shoppingOrders")
        .withIndex("by_user_created", (q) => q.eq("userId", userId))
        .order("desc")
        .take(50),
      ctx.db
        .query("shoppingAgentRuns")
        .withIndex("by_user_started", (q) => q.eq("userId", userId))
        .order("desc")
        .take(15),
      ctx.db
        .query("airQualityReadings")
        .withIndex("by_user_fetched", (q) => q.eq("userId", userId))
        .order("desc")
        .first(),
      ctx.db
        .query("garminConnections")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("garminDailies")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminHrv")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminStress")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminPulseOx")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminRespiration")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminSleeps")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
    ]);

    const settings = settingsDoc ?? buildDefaultAgentSettings(userId);
    const userContext = computeUserContext({
      connected: connection?.status === "connected",
      mode: connection?.mode ?? null,
      lastUpdatedAt: connection?.lastSyncAt ?? connection?.updatedAt ?? null,
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
    });

    const allProducts = [...activeProducts, ...pausedProducts].sort(
      (a, b) => b.updatedAt - a.updatedAt,
    );

    const enrichedProducts = await Promise.all(
      allProducts.map(async (product) => {
        const [offers, history] = await Promise.all([
          ctx.db
            .query("shoppingOffers")
            .withIndex("by_product_latest", (q) =>
              q.eq("productId", product._id).eq("isLatestBatch", true),
            )
            .take(20),
          ctx.db
            .query("shoppingPriceHistory")
            .withIndex("by_product_checked", (q) =>
              q.eq("productId", product._id),
            )
            .order("desc")
            .take(10),
        ]);

        offers.sort((a, b) => a.rank - b.rank);
        const bestOffer = offers.find((o) => o.isBestOffer) ?? null;
        const comparableInStock = offers.filter(
          (o) =>
            o.currency === settings.currency &&
            (o.availability === "in_stock" || o.availability === "low_stock"),
        );
        const highestComparable =
          comparableInStock.length > 0
            ? Math.max(...comparableInStock.map((o) => o.totalLandedPrice))
            : undefined;
        const savingsVsHighest =
          bestOffer &&
          highestComparable !== undefined &&
          highestComparable > bestOffer.totalLandedPrice
            ? roundMoney(highestComparable - bestOffer.totalLandedPrice)
            : undefined;
        const meetsTargetPrice =
          bestOffer !== null &&
          product.targetMaxPrice !== undefined &&
          bestOffer.totalLandedPrice <= product.targetMaxPrice;

        return {
          ...product,
          offers,
          bestOffer,
          history: history.reverse(),
          savingsVsHighest,
          meetsTargetPrice,
        };
      }),
    );

    const spend = calculateRollingMonthlySpend(
      recentOrders,
      now,
      settings.currency,
    );
    const remainingBudget = roundMoney(
      Math.max(0, settings.maxMonthlyBudget - spend.monthlySpendUsed),
    );

    const recommendations = recommendProductsForAirQuality({
      aqi: latestAqi?.aqi ?? null,
      pm25: latestAqi?.pm25 ?? null,
      personalThreshold: userContext.recommendedAqiAlertThreshold,
      sensitivity: userContext.cardiopulmonarySensitivity,
      trackedSlugs: allProducts.map((p) => p.slug),
    });

    return {
      providerConfig,
      settings,
      airQualityContext: {
        aqi: latestAqi?.aqi ?? null,
        pm25: latestAqi?.pm25 ?? null,
        stationName: latestAqi?.stationName ?? null,
        personalAqiThreshold: userContext.recommendedAqiAlertThreshold,
        cardiopulmonarySensitivity: userContext.cardiopulmonarySensitivity,
        effectiveAutoBuyAqiThreshold:
          settings.aqiTriggerThreshold ??
          userContext.recommendedAqiAlertThreshold,
      },
      budgetSummary: {
        currency: settings.currency,
        maxPerOrderAmount: settings.maxPerOrderAmount,
        maxMonthlyBudget: settings.maxMonthlyBudget,
        monthlySpendUsed: spend.monthlySpendUsed,
        pendingApprovalSpend: spend.pendingApprovalSpend,
        remainingBudget,
      },
      recommendations,
      products: enrichedProducts,
      orders: recentOrders.slice(0, 25),
      runs: recentRuns,
    };
  },
});

export const getProductOffers = query({
  args: {
    userId: v.string(),
    productId: v.id("shoppingProducts"),
  },
  handler: async (ctx, { userId, productId }) => {
    const product = await ctx.db.get(productId);
    if (!product || product.userId !== userId) {
      return null;
    }

    const [offers, history] = await Promise.all([
      ctx.db
        .query("shoppingOffers")
        .withIndex("by_product_latest", (q) =>
          q.eq("productId", productId).eq("isLatestBatch", true),
        )
        .take(30),
      ctx.db
        .query("shoppingPriceHistory")
        .withIndex("by_product_checked", (q) => q.eq("productId", productId))
        .order("desc")
        .take(30),
    ]);

    offers.sort((a, b) => a.rank - b.rank);
    return {
      product,
      bestOffer: offers.find((o) => o.isBestOffer) ?? null,
      offers,
      history: history.reverse(),
    };
  },
});

export const getShoppingOrders = query({
  args: {
    userId: v.string(),
    status: v.optional(orderStatusValidator),
  },
  handler: async (ctx, { userId, status }) => {
    if (status) {
      return await ctx.db
        .query("shoppingOrders")
        .withIndex("by_user_status", (q) =>
          q.eq("userId", userId).eq("status", status),
        )
        .order("desc")
        .take(50);
    }
    return await ctx.db
      .query("shoppingOrders")
      .withIndex("by_user_created", (q) => q.eq("userId", userId))
      .order("desc")
      .take(50);
  },
});

export const updateAgentSettings = mutation({
  args: {
    userId: v.string(),
    autoPurchaseEnabled: v.optional(v.boolean()),
    mode: v.optional(modeValidator),
    scheduledMonitoringEnabled: v.optional(v.boolean()),
    checkIntervalMinutes: v.optional(v.number()),
    currency: v.optional(v.string()),
    countryCode: v.optional(v.string()),
    languageCode: v.optional(v.string()),
    maxPerOrderAmount: v.optional(v.number()),
    maxMonthlyBudget: v.optional(v.number()),
    cooldownHoursPerProduct: v.optional(v.number()),
    triggerOnPriceDrop: v.optional(v.boolean()),
    triggerOnHighAqi: v.optional(v.boolean()),
    triggerOnRestock: v.optional(v.boolean()),
    aqiTriggerThreshold: v.optional(v.union(v.number(), v.null())),
    requireInStock: v.optional(v.boolean()),
    minRelevanceScore: v.optional(v.number()),
    allowedMerchants: v.optional(v.array(v.string())),
    blockedMerchants: v.optional(v.array(v.string())),
    dryRunOnly: v.optional(v.boolean()),
    shippingAddress: v.optional(v.union(shippingAddressValidator, v.null())),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("shoppingAgentSettings")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();

    const base = existing ?? buildDefaultAgentSettings(args.userId);

    const maxPerOrderAmount =
      args.maxPerOrderAmount !== undefined
        ? roundMoney(args.maxPerOrderAmount)
        : base.maxPerOrderAmount;
    const maxMonthlyBudget =
      args.maxMonthlyBudget !== undefined
        ? roundMoney(args.maxMonthlyBudget)
        : base.maxMonthlyBudget;
    const checkIntervalMinutes =
      args.checkIntervalMinutes !== undefined
        ? Math.round(args.checkIntervalMinutes)
        : base.checkIntervalMinutes;
    const cooldownHoursPerProduct =
      args.cooldownHoursPerProduct !== undefined
        ? Math.round(args.cooldownHoursPerProduct)
        : base.cooldownHoursPerProduct;
    const minRelevanceScore =
      args.minRelevanceScore !== undefined
        ? Number(args.minRelevanceScore)
        : base.minRelevanceScore;

    if (maxPerOrderAmount <= 0 || maxMonthlyBudget <= 0) {
      throw new ConvexError(
        "Per-order cap and monthly budget must be greater than 0.",
      );
    }
    if (maxPerOrderAmount > maxMonthlyBudget) {
      throw new ConvexError(
        "Per-order spending cap cannot exceed the monthly budget cap.",
      );
    }
    if (checkIntervalMinutes < 15 || checkIntervalMinutes > 10_080) {
      throw new ConvexError(
        "Check interval must be between 15 minutes and 7 days (10080 minutes).",
      );
    }
    if (cooldownHoursPerProduct < 1 || cooldownHoursPerProduct > 720) {
      throw new ConvexError(
        "Product cooldown must be between 1 and 720 hours.",
      );
    }
    if (minRelevanceScore < 0 || minRelevanceScore > 1) {
      throw new ConvexError("Minimum relevance score must be between 0 and 1.");
    }

    const nextMode = args.mode ?? base.mode;
    const nextAutoPurchaseEnabled =
      args.autoPurchaseEnabled ??
      (args.mode !== undefined
        ? args.mode !== "monitor_only"
        : base.autoPurchaseEnabled);

    const aqiTriggerThreshold =
      args.aqiTriggerThreshold === null
        ? undefined
        : args.aqiTriggerThreshold !== undefined
          ? Math.max(25, Math.min(500, Math.round(args.aqiTriggerThreshold)))
          : base.aqiTriggerThreshold;

    const shippingAddress =
      args.shippingAddress === null
        ? undefined
        : args.shippingAddress ?? base.shippingAddress;

    const nextDoc = {
      userId: args.userId,
      autoPurchaseEnabled: nextAutoPurchaseEnabled,
      mode: nextMode,
      scheduledMonitoringEnabled:
        args.scheduledMonitoringEnabled ?? base.scheduledMonitoringEnabled,
      checkIntervalMinutes,
      currency: normalizeCurrencyCode(args.currency ?? base.currency),
      countryCode: (args.countryCode ?? base.countryCode).trim().toUpperCase().slice(0, 2) || "US",
      languageCode: (args.languageCode ?? base.languageCode).trim().toLowerCase().slice(0, 5) || "en",
      maxPerOrderAmount,
      maxMonthlyBudget,
      cooldownHoursPerProduct,
      triggerOnPriceDrop: args.triggerOnPriceDrop ?? base.triggerOnPriceDrop,
      triggerOnHighAqi: args.triggerOnHighAqi ?? base.triggerOnHighAqi,
      triggerOnRestock: args.triggerOnRestock ?? base.triggerOnRestock,
      aqiTriggerThreshold,
      requireInStock: args.requireInStock ?? base.requireInStock,
      minRelevanceScore,
      allowedMerchants: (args.allowedMerchants ?? base.allowedMerchants)
        .map((m) => m.trim())
        .filter(Boolean),
      blockedMerchants: (args.blockedMerchants ?? base.blockedMerchants)
        .map((m) => m.trim())
        .filter(Boolean),
      dryRunOnly: args.dryRunOnly ?? base.dryRunOnly,
      shippingAddress,
      lastCheckAt: existing?.lastCheckAt,
      updatedAt: Date.now(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, nextDoc);
      return existing._id;
    }
    return await ctx.db.insert("shoppingAgentSettings", nextDoc);
  },
});

export const toggleAutoPurchaseMode = mutation({
  args: {
    userId: v.string(),
    enabled: v.boolean(),
    mode: v.optional(modeValidator),
    dryRunOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("shoppingAgentSettings")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();

    const base = existing ?? buildDefaultAgentSettings(args.userId);
    const resolvedMode: AgentMode = args.enabled
      ? args.mode && args.mode !== "monitor_only"
        ? args.mode
        : base.mode === "monitor_only"
          ? "auto_purchase"
          : base.mode
      : "monitor_only";

    const nextDoc = {
      ...base,
      autoPurchaseEnabled: args.enabled,
      mode: resolvedMode,
      scheduledMonitoringEnabled: args.enabled
        ? true
        : base.scheduledMonitoringEnabled,
      dryRunOnly: args.dryRunOnly ?? base.dryRunOnly,
      updatedAt: Date.now(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, {
        autoPurchaseEnabled: nextDoc.autoPurchaseEnabled,
        mode: nextDoc.mode,
        scheduledMonitoringEnabled: nextDoc.scheduledMonitoringEnabled,
        dryRunOnly: nextDoc.dryRunOnly,
        updatedAt: nextDoc.updatedAt,
      });
      return {
        id: existing._id,
        autoPurchaseEnabled: nextDoc.autoPurchaseEnabled,
        mode: nextDoc.mode,
        dryRunOnly: nextDoc.dryRunOnly,
      };
    }

    const id = await ctx.db.insert("shoppingAgentSettings", nextDoc);
    return {
      id,
      autoPurchaseEnabled: nextDoc.autoPurchaseEnabled,
      mode: nextDoc.mode,
      dryRunOnly: nextDoc.dryRunOnly,
    };
  },
});

export const seedRecommendedProducts = mutation({
  args: {
    userId: v.string(),
    slugs: v.optional(v.array(v.string())),
    currency: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.db
      .query("shoppingAgentSettings")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();

    const currency = normalizeCurrencyCode(
      args.currency ?? settings?.currency ?? "USD",
    );

    const templates = args.slugs?.length
      ? AIR_QUALITY_PRODUCT_CATALOG.filter((t) => args.slugs!.includes(t.slug))
      : AIR_QUALITY_PRODUCT_CATALOG.filter(
          (t) => t.priority === "essential" || t.priority === "recommended",
        );

    const now = Date.now();
    let inserted = 0;
    const productIds: Id<"shoppingProducts">[] = [];

    for (const tpl of templates) {
      const existing = await ctx.db
        .query("shoppingProducts")
        .withIndex("by_user_slug", (q) =>
          q.eq("userId", args.userId).eq("slug", tpl.slug),
        )
        .unique();

      if (existing) {
        if (existing.status === "archived") {
          await ctx.db.patch(existing._id, {
            status: "active",
            updatedAt: now,
          });
        }
        productIds.push(existing._id);
        continue;
      }

      const id = await ctx.db.insert("shoppingProducts", {
        userId: args.userId,
        slug: tpl.slug,
        name: tpl.name,
        category: tpl.category,
        searchQuery: tpl.searchQuery,
        brand: tpl.brand,
        model: tpl.model,
        specsSummary: tpl.specsSummary,
        protectionPurpose: tpl.protectionPurpose,
        recommendedMinAqi: tpl.recommendedMinAqi,
        priority: tpl.priority,
        directUrls: [],
        asin: tpl.asin,
        targetMaxPrice: undefined,
        currency,
        desiredQuantity: 1,
        unitPackCount: tpl.unitPackCount,
        autoBuyEnabled: false,
        status: "active",
        createdAt: now,
        updatedAt: now,
      });
      inserted += 1;
      productIds.push(id);
    }

    return { inserted, totalRequested: templates.length, productIds };
  },
});

export const upsertProduct = mutation({
  args: {
    userId: v.string(),
    productId: v.optional(v.id("shoppingProducts")),
    name: v.string(),
    category: categoryValidator,
    searchQuery: v.string(),
    brand: v.optional(v.string()),
    model: v.optional(v.string()),
    specsSummary: v.optional(v.string()),
    protectionPurpose: v.optional(v.string()),
    recommendedMinAqi: v.optional(v.number()),
    priority: v.optional(
      v.union(
        v.literal("essential"),
        v.literal("recommended"),
        v.literal("optional"),
      ),
    ),
    directUrls: v.optional(v.array(v.string())),
    asin: v.optional(v.string()),
    targetMaxPrice: v.optional(v.union(v.number(), v.null())),
    currency: v.optional(v.string()),
    desiredQuantity: v.optional(v.number()),
    unitPackCount: v.optional(v.union(v.number(), v.null())),
    autoBuyEnabled: v.optional(v.boolean()),
    status: v.optional(
      v.union(v.literal("active"), v.literal("paused"), v.literal("archived")),
    ),
  },
  handler: async (ctx, args) => {
    const cleanName = args.name.trim();
    const cleanQuery = args.searchQuery.trim();
    if (!cleanName || !cleanQuery) {
      throw new ConvexError("Product name and search query are required.");
    }

    const validatedUrls: string[] = [];
    for (const rawUrl of args.directUrls ?? []) {
      const trimmed = rawUrl.trim();
      if (!trimmed) continue;
      const check = validateRetailerUrl(trimmed);
      if (!check.ok) {
        throw new ConvexError(check.reason);
      }
      if (!validatedUrls.includes(check.normalizedUrl)) {
        validatedUrls.push(check.normalizedUrl);
      }
    }

    const derivedAsin =
      args.asin?.trim().toUpperCase() ||
      validatedUrls.map((u) => extractAsinFromUrl(u)).find(Boolean);

    const desiredQuantity = Math.max(
      1,
      Math.min(20, Math.round(args.desiredQuantity ?? 1)),
    );
    const targetMaxPrice =
      args.targetMaxPrice === null
        ? undefined
        : args.targetMaxPrice !== undefined
          ? roundMoney(args.targetMaxPrice)
          : undefined;
    if (targetMaxPrice !== undefined && targetMaxPrice <= 0) {
      throw new ConvexError("Target max price must be greater than 0.");
    }

    const unitPackCount =
      args.unitPackCount === null
        ? undefined
        : args.unitPackCount !== undefined
          ? Math.max(1, Math.round(args.unitPackCount))
          : undefined;

    const now = Date.now();

    if (args.productId) {
      const existing = await ctx.db.get(args.productId);
      if (!existing || existing.userId !== args.userId) {
        throw new ConvexError("Watched product not found.");
      }

      await ctx.db.patch(existing._id, {
        name: cleanName,
        category: args.category,
        searchQuery: cleanQuery,
        brand: args.brand?.trim() || existing.brand,
        model: args.model?.trim() || existing.model,
        specsSummary: args.specsSummary?.trim() || existing.specsSummary,
        protectionPurpose:
          args.protectionPurpose?.trim() || existing.protectionPurpose,
        recommendedMinAqi:
          args.recommendedMinAqi !== undefined
            ? Math.max(0, Math.min(500, Math.round(args.recommendedMinAqi)))
            : existing.recommendedMinAqi,
        priority: args.priority ?? existing.priority,
        directUrls:
          args.directUrls !== undefined ? validatedUrls : existing.directUrls,
        asin: derivedAsin ?? existing.asin,
        targetMaxPrice:
          args.targetMaxPrice !== undefined
            ? targetMaxPrice
            : existing.targetMaxPrice,
        currency: normalizeCurrencyCode(args.currency ?? existing.currency),
        desiredQuantity,
        unitPackCount:
          args.unitPackCount !== undefined
            ? unitPackCount
            : existing.unitPackCount,
        autoBuyEnabled: args.autoBuyEnabled ?? existing.autoBuyEnabled,
        status: args.status ?? existing.status,
        updatedAt: now,
      });
      return existing._id;
    }

    const settings = await ctx.db
      .query("shoppingAgentSettings")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();
    const baseSlug = slugifyProductName(cleanName);
    const slugCollision = await ctx.db
      .query("shoppingProducts")
      .withIndex("by_user_slug", (q) =>
        q.eq("userId", args.userId).eq("slug", baseSlug),
      )
      .unique();
    const slug = slugCollision
      ? `${baseSlug}-${now.toString(36).slice(-4)}`
      : baseSlug;

    return await ctx.db.insert("shoppingProducts", {
      userId: args.userId,
      slug,
      name: cleanName,
      category: args.category,
      searchQuery: cleanQuery,
      brand: args.brand?.trim() || undefined,
      model: args.model?.trim() || undefined,
      specsSummary: args.specsSummary?.trim() || undefined,
      protectionPurpose: args.protectionPurpose?.trim() || undefined,
      recommendedMinAqi: Math.max(
        0,
        Math.min(500, Math.round(args.recommendedMinAqi ?? 100)),
      ),
      priority: args.priority ?? "recommended",
      directUrls: validatedUrls,
      asin: derivedAsin,
      targetMaxPrice,
      currency: normalizeCurrencyCode(
        args.currency ?? settings?.currency ?? "USD",
      ),
      desiredQuantity,
      unitPackCount,
      autoBuyEnabled: args.autoBuyEnabled ?? false,
      status: args.status ?? "active",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateProductQuickConfig = mutation({
  args: {
    userId: v.string(),
    productId: v.id("shoppingProducts"),
    targetMaxPrice: v.optional(v.union(v.number(), v.null())),
    autoBuyEnabled: v.optional(v.boolean()),
    desiredQuantity: v.optional(v.number()),
    status: v.optional(
      v.union(v.literal("active"), v.literal("paused"), v.literal("archived")),
    ),
    addDirectUrl: v.optional(v.string()),
    removeDirectUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (!product || product.userId !== args.userId) {
      throw new ConvexError("Watched product not found.");
    }

    let directUrls = [...product.directUrls];
    let asin = product.asin;

    if (args.addDirectUrl) {
      const check = validateRetailerUrl(args.addDirectUrl);
      if (!check.ok) {
        throw new ConvexError(check.reason);
      }
      if (!directUrls.includes(check.normalizedUrl)) {
        directUrls.push(check.normalizedUrl);
      }
      asin = asin ?? extractAsinFromUrl(check.normalizedUrl);
    }

    if (args.removeDirectUrl) {
      directUrls = directUrls.filter((u) => u !== args.removeDirectUrl);
    }

    const nextTarget =
      args.targetMaxPrice === null
        ? undefined
        : args.targetMaxPrice !== undefined
          ? roundMoney(args.targetMaxPrice)
          : product.targetMaxPrice;

    if (nextTarget !== undefined && nextTarget <= 0) {
      throw new ConvexError("Target max price must be greater than 0.");
    }

    await ctx.db.patch(product._id, {
      targetMaxPrice: nextTarget,
      autoBuyEnabled: args.autoBuyEnabled ?? product.autoBuyEnabled,
      desiredQuantity:
        args.desiredQuantity !== undefined
          ? Math.max(1, Math.min(20, Math.round(args.desiredQuantity)))
          : product.desiredQuantity,
      status: args.status ?? product.status,
      directUrls,
      asin,
      updatedAt: Date.now(),
    });
  },
});

export const deleteProduct = mutation({
  args: {
    userId: v.string(),
    productId: v.id("shoppingProducts"),
  },
  handler: async (ctx, { userId, productId }) => {
    const product = await ctx.db.get(productId);
    if (!product || product.userId !== userId) {
      throw new ConvexError("Watched product not found.");
    }
    await ctx.db.patch(productId, {
      status: "archived",
      autoBuyEnabled: false,
      updatedAt: Date.now(),
    });
  },
});

export const recordManualQuote = mutation({
  args: {
    userId: v.string(),
    productId: v.id("shoppingProducts"),
    merchantName: v.string(),
    productUrl: v.string(),
    unitPrice: v.number(),
    shippingCost: v.optional(v.number()),
    currency: v.optional(v.string()),
    availability: availabilityValidator,
    stockText: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (!product || product.userId !== args.userId) {
      throw new ConvexError("Watched product not found.");
    }
    const urlCheck = validateRetailerUrl(args.productUrl);
    if (!urlCheck.ok) {
      throw new ConvexError(urlCheck.reason);
    }
    if (!Number.isFinite(args.unitPrice) || args.unitPrice <= 0) {
      throw new ConvexError("Unit price must be a positive number.");
    }

    const settingsDoc = await ctx.db
      .query("shoppingAgentSettings")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();
    const settings = settingsDoc ?? buildDefaultAgentSettings(args.userId);

    const existingOffers = await ctx.db
      .query("shoppingOffers")
      .withIndex("by_product_latest", (q) =>
        q.eq("productId", args.productId).eq("isLatestBatch", true),
      )
      .take(30);

    const rawOffers = [
      ...existingOffers.map((o) => ({
        provider: o.provider,
        externalId: o.externalId,
        asin: o.asin,
        title: o.title,
        merchantName: o.merchantName,
        productUrl: o.productUrl,
        checkoutUrl: o.checkoutUrl,
        imageUrl: o.imageUrl,
        unitPrice: o.unitPrice,
        shippingCost: o.shippingCost,
        shippingKnown: o.shippingKnown,
        currency: o.currency,
        availability: o.availability,
        stockText: o.stockText,
        deliveryEstimate: o.deliveryEstimate,
        rating: o.rating,
        reviewCount: o.reviewCount,
      })),
      {
        provider: "manual_quote" as const,
        asin: extractAsinFromUrl(urlCheck.normalizedUrl),
        title: product.name,
        merchantName: args.merchantName.trim() || urlCheck.domain,
        productUrl: urlCheck.normalizedUrl,
        unitPrice: roundMoney(args.unitPrice),
        shippingCost: roundMoney(Math.max(0, args.shippingCost ?? 0)),
        shippingKnown: args.shippingCost !== undefined,
        currency: normalizeCurrencyCode(args.currency ?? settings.currency),
        availability: args.availability,
        stockText: args.stockText?.trim() || "Verified manually",
      },
    ];

    const analysis = rankAndSelectBestOffer({
      product,
      rawOffers,
      preferredCurrency: settings.currency,
      minRelevanceScore: settings.minRelevanceScore,
      requireInStock: settings.requireInStock,
      allowedMerchants: settings.allowedMerchants,
      blockedMerchants: settings.blockedMerchants,
    });

    const now = Date.now();
    for (const old of existingOffers) {
      await ctx.db.patch(old._id, { isLatestBatch: false });
    }

    let bestOfferId: Id<"shoppingOffers"> | undefined;
    for (const ranked of analysis.rankedOffers) {
      const insertedId = await ctx.db.insert("shoppingOffers", {
        userId: args.userId,
        productId: args.productId,
        ...ranked,
        checkedAt: now,
        isLatestBatch: true,
      });
      if (ranked.isBestOffer) {
        bestOfferId = insertedId;
      }
    }

    const best = analysis.bestOffer;
    const lowestHistoricalPrice =
      best !== null
        ? product.lowestHistoricalPrice !== undefined
          ? Math.min(product.lowestHistoricalPrice, best.totalLandedPrice)
          : best.totalLandedPrice
        : product.lowestHistoricalPrice;

    await ctx.db.patch(args.productId, {
      lastCheckedAt: now,
      lastCheckStatus: "ok",
      lastCheckError: undefined,
      lastBestOfferId: bestOfferId,
      lastBestPrice: best?.totalLandedPrice,
      lastBestMerchant: best?.merchantName,
      lastAvailability:
        best?.availability ??
        (analysis.rankedOffers[0]?.availability ?? "unknown"),
      lastInStockCount: analysis.inStockCount,
      previousBestPrice: product.lastBestPrice,
      lowestHistoricalPrice,
      updatedAt: now,
    });

    return {
      bestOffer: best,
      inStockCount: analysis.inStockCount,
      totalOfferCount: analysis.totalOfferCount,
    };
  },
});

export const cancelOrRejectOrder = mutation({
  args: {
    userId: v.string(),
    orderId: v.id("shoppingOrders"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { userId, orderId, reason }) => {
    const order = await ctx.db.get(orderId);
    if (!order || order.userId !== userId) {
      throw new ConvexError("Order not found.");
    }
    if (
      order.status !== "awaiting_approval" &&
      order.status !== "awaiting_checkout_provider"
    ) {
      throw new ConvexError(
        `Cannot cancel order in "${order.status}" status.`,
      );
    }

    const nextStatus: OrderStatus =
      order.status === "awaiting_approval" ? "rejected" : "cancelled";
    await ctx.db.patch(orderId, {
      status: nextStatus,
      failureReason: reason?.trim() || "Cancelled by user.",
      updatedAt: Date.now(),
    });
  },
});

// ======================== INTERNAL QUERIES & MUTATIONS ========================

export const getAgentRunContext = internalQuery({
  args: {
    userId: v.string(),
    productId: v.optional(v.id("shoppingProducts")),
  },
  handler: async (ctx, { userId, productId }) => {
    const now = Date.now();
    const [
      settingsDoc,
      latestAqi,
      recentOrders,
      connection,
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
    ] = await Promise.all([
      ctx.db
        .query("shoppingAgentSettings")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("airQualityReadings")
        .withIndex("by_user_fetched", (q) => q.eq("userId", userId))
        .order("desc")
        .first(),
      ctx.db
        .query("shoppingOrders")
        .withIndex("by_user_created", (q) => q.eq("userId", userId))
        .order("desc")
        .take(100),
      ctx.db
        .query("garminConnections")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("garminDailies")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminHrv")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminStress")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminPulseOx")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminRespiration")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminSleeps")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
    ]);

    const settings = settingsDoc ?? buildDefaultAgentSettings(userId);
    const userContext = computeUserContext({
      connected: connection?.status === "connected",
      mode: connection?.mode ?? null,
      lastUpdatedAt: connection?.lastSyncAt ?? connection?.updatedAt ?? null,
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
    });

    let products: Doc<"shoppingProducts">[];
    if (productId) {
      const single = await ctx.db.get(productId);
      products = single && single.userId === userId ? [single] : [];
    } else {
      products = await ctx.db
        .query("shoppingProducts")
        .withIndex("by_user_status", (q) =>
          q.eq("userId", userId).eq("status", "active"),
        )
        .take(25);
    }

    const spend = calculateRollingMonthlySpend(
      recentOrders,
      now,
      settings.currency,
    );

    return {
      settings,
      products,
      latestAqi: latestAqi
        ? {
            aqi: latestAqi.aqi,
            pm25: latestAqi.pm25,
            stationName: latestAqi.stationName,
          }
        : null,
      personalAqiThreshold: userContext.recommendedAqiAlertThreshold,
      cardiopulmonarySensitivity: userContext.cardiopulmonarySensitivity,
      monthlySpendUsed: spend.monthlySpendUsed,
    };
  },
});

export const listScheduledUsers = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const candidates = await ctx.db
      .query("shoppingAgentSettings")
      .withIndex("by_scheduled", (q) =>
        q.eq("scheduledMonitoringEnabled", true),
      )
      .take(50);

    return candidates
      .filter((s) => {
        if (!s.lastCheckAt) return true;
        const intervalMs = Math.max(15, s.checkIntervalMinutes) * 60_000;
        return now - s.lastCheckAt >= intervalMs;
      })
      .map((s) => s.userId);
  },
});

export const saveProductCheckResult = internalMutation({
  args: {
    userId: v.string(),
    productId: v.id("shoppingProducts"),
    checkStatus: v.union(
      v.literal("ok"),
      v.literal("no_offers"),
      v.literal("provider_unconfigured"),
      v.literal("error"),
    ),
    checkError: v.optional(v.string()),
    aqiAtCheck: v.optional(v.number()),
    currency: v.string(),
    medianPrice: v.optional(v.number()),
    highestPrice: v.optional(v.number()),
    inStockCount: v.number(),
    offers: v.array(
      v.object({
        provider: providerValidator,
        offerFingerprint: v.string(),
        externalId: v.optional(v.string()),
        asin: v.optional(v.string()),
        title: v.string(),
        merchantName: v.string(),
        merchantDomain: v.string(),
        productUrl: v.string(),
        checkoutUrl: v.optional(v.string()),
        imageUrl: v.optional(v.string()),
        unitPrice: v.number(),
        shippingCost: v.number(),
        shippingKnown: v.boolean(),
        totalLandedPrice: v.number(),
        pricePerItemInPack: v.optional(v.number()),
        currency: v.string(),
        availability: availabilityValidator,
        stockText: v.optional(v.string()),
        deliveryEstimate: v.optional(v.string()),
        rating: v.optional(v.number()),
        reviewCount: v.optional(v.number()),
        relevanceScore: v.number(),
        isBestOffer: v.boolean(),
        rank: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (!product || product.userId !== args.userId) {
      return { bestOfferId: undefined as Id<"shoppingOffers"> | undefined };
    }

    const now = Date.now();

    // Mark previous latest-batch offers inactive before saving new batch
    if (args.checkStatus === "ok" || args.checkStatus === "no_offers") {
      const prevOffers = await ctx.db
        .query("shoppingOffers")
        .withIndex("by_product_latest", (q) =>
          q.eq("productId", args.productId).eq("isLatestBatch", true),
        )
        .take(50);
      for (const prev of prevOffers) {
        await ctx.db.patch(prev._id, { isLatestBatch: false });
      }
    }

    let bestOfferId: Id<"shoppingOffers"> | undefined;
    let bestPrice: number | undefined;
    let bestMerchant: string | undefined;
    let bestAvailability: OfferAvailability =
      args.offers[0]?.availability ?? "unknown";

    for (const offer of args.offers) {
      const id = await ctx.db.insert("shoppingOffers", {
        userId: args.userId,
        productId: args.productId,
        ...offer,
        checkedAt: now,
        isLatestBatch: true,
      });
      if (offer.isBestOffer) {
        bestOfferId = id;
        bestPrice = offer.totalLandedPrice;
        bestMerchant = offer.merchantName;
        bestAvailability = offer.availability;
      }
    }

    const lowestHistoricalPrice =
      bestPrice !== undefined
        ? product.lowestHistoricalPrice !== undefined
          ? Math.min(product.lowestHistoricalPrice, bestPrice)
          : bestPrice
        : product.lowestHistoricalPrice;

    await ctx.db.patch(args.productId, {
      lastCheckedAt: now,
      lastCheckStatus: args.checkStatus,
      lastCheckError: args.checkError,
      lastBestOfferId:
        args.checkStatus === "ok" ? bestOfferId : product.lastBestOfferId,
      lastBestPrice:
        args.checkStatus === "ok" ? bestPrice : product.lastBestPrice,
      lastBestMerchant:
        args.checkStatus === "ok" ? bestMerchant : product.lastBestMerchant,
      lastAvailability:
        args.checkStatus === "ok" || args.checkStatus === "no_offers"
          ? bestAvailability
          : product.lastAvailability,
      lastInStockCount: args.inStockCount,
      previousBestPrice: product.lastBestPrice,
      lowestHistoricalPrice,
      updatedAt: now,
    });

    if (args.checkStatus === "ok") {
      await ctx.db.insert("shoppingPriceHistory", {
        userId: args.userId,
        productId: args.productId,
        bestPrice,
        medianPrice: args.medianPrice,
        highestPrice: args.highestPrice,
        currency: args.currency,
        bestMerchant,
        bestAvailability,
        inStockOfferCount: args.inStockCount,
        totalOfferCount: args.offers.length,
        aqiAtCheck: args.aqiAtCheck,
        checkedAt: now,
      });
    }

    return { bestOfferId };
  },
});

/**
 * Atomically enforces idempotency, cooldown, per-order cap, and 30-day monthly budget
 * inside a Convex OCC transaction BEFORE any external checkout API is called.
 */
export const reservePurchaseOrder = internalMutation({
  args: {
    userId: v.string(),
    productId: v.id("shoppingProducts"),
    offerId: v.optional(v.id("shoppingOffers")),
    idempotencyKey: v.string(),
    executionMode: v.union(
      v.literal("auto_purchase"),
      v.literal("approval_required"),
      v.literal("manual"),
      v.literal("dry_run"),
    ),
    initialStatus: orderStatusValidator,
    initialExecutor: executorValidator,
    productName: v.string(),
    merchantName: v.string(),
    merchantDomain: v.string(),
    productUrl: v.string(),
    checkoutUrl: v.optional(v.string()),
    quantity: v.number(),
    unitPrice: v.number(),
    shippingCost: v.number(),
    totalAmount: v.number(),
    currency: v.string(),
    triggerReason: v.string(),
    guardrailChecks: v.array(guardrailCheckValidator),
    aqiAtOrder: v.optional(v.number()),
    bypassAutoGuardrails: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // 1. Idempotency check
    const existingByKey = await ctx.db
      .query("shoppingOrders")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .first();

    if (existingByKey) {
      return {
        reserved: false as const,
        reason: `Duplicate order prevented by idempotency key (${existingByKey.status}).`,
        existingOrderId: existingByKey._id,
      };
    }

    const product = await ctx.db.get(args.productId);
    if (!product || product.userId !== args.userId) {
      return {
        reserved: false as const,
        reason: "Product no longer exists.",
      };
    }

    const settingsDoc = await ctx.db
      .query("shoppingAgentSettings")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();
    const settings = settingsDoc ?? buildDefaultAgentSettings(args.userId);

    // 2. Re-verify budget and cooldown atomically inside the transaction
    if (!args.bypassAutoGuardrails) {
      if (
        args.executionMode !== "manual" &&
        (!settings.autoPurchaseEnabled || !product.autoBuyEnabled)
      ) {
        return {
          reserved: false as const,
          reason: "Auto-purchase mode or product auto-buy was disabled before reservation.",
        };
      }

      if (args.totalAmount > settings.maxPerOrderAmount) {
        return {
          reserved: false as const,
          reason: `Order total ${args.totalAmount} exceeds per-order cap ${settings.maxPerOrderAmount}.`,
        };
      }

      const recentOrders = await ctx.db
        .query("shoppingOrders")
        .withIndex("by_user_created", (q) => q.eq("userId", args.userId))
        .order("desc")
        .take(100);

      const spend = calculateRollingMonthlySpend(
        recentOrders,
        now,
        settings.currency,
      );
      if (
        args.executionMode !== "dry_run" &&
        roundMoney(spend.monthlySpendUsed + args.totalAmount) >
          settings.maxMonthlyBudget
      ) {
        return {
          reserved: false as const,
          reason: `Order would exceed monthly budget (${spend.monthlySpendUsed} + ${args.totalAmount} > ${settings.maxMonthlyBudget}).`,
        };
      }

      if (
        args.executionMode !== "manual" &&
        product.lastAutoPurchasedAt &&
        now - product.lastAutoPurchasedAt <
          Math.max(1, settings.cooldownHoursPerProduct) * 3600_000
      ) {
        return {
          reserved: false as const,
          reason: "Product cooldown active inside transaction lock.",
        };
      }
    }

    const orderId = await ctx.db.insert("shoppingOrders", {
      userId: args.userId,
      productId: args.productId,
      offerId: args.offerId,
      idempotencyKey: args.idempotencyKey,
      executionMode: args.executionMode,
      executor: args.initialExecutor,
      status: args.initialStatus,
      productName: args.productName,
      merchantName: args.merchantName,
      merchantDomain: args.merchantDomain,
      productUrl: args.productUrl,
      checkoutUrl: args.checkoutUrl,
      quantity: args.quantity,
      unitPrice: args.unitPrice,
      shippingCost: args.shippingCost,
      totalAmount: args.totalAmount,
      currency: args.currency,
      triggerReason: args.triggerReason,
      guardrailChecks: args.guardrailChecks,
      aqiAtOrder: args.aqiAtOrder,
      createdAt: now,
      updatedAt: now,
    });

    if (
      args.executionMode === "auto_purchase" ||
      args.executionMode === "dry_run"
    ) {
      await ctx.db.patch(args.productId, {
        lastAutoPurchasedAt: now,
        updatedAt: now,
      });
    }

    return {
      reserved: true as const,
      orderId,
      shippingAddress: settings.shippingAddress,
    };
  },
});

export const finalizePurchaseOrder = internalMutation({
  args: {
    orderId: v.id("shoppingOrders"),
    executor: executorValidator,
    status: orderStatusValidator,
    checkoutUrl: v.optional(v.string()),
    externalOrderId: v.optional(v.string()),
    trackingNumber: v.optional(v.string()),
    trackingUrl: v.optional(v.string()),
    failureReason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (!order) return;

    await ctx.db.patch(args.orderId, {
      executor: args.executor,
      status: args.status,
      checkoutUrl: args.checkoutUrl ?? order.checkoutUrl,
      externalOrderId: args.externalOrderId ?? order.externalOrderId,
      trackingNumber: args.trackingNumber ?? order.trackingNumber,
      trackingUrl: args.trackingUrl ?? order.trackingUrl,
      failureReason: args.failureReason,
      updatedAt: Date.now(),
    });
  },
});

export const getOrderForExecution = internalQuery({
  args: {
    userId: v.string(),
    orderId: v.id("shoppingOrders"),
  },
  handler: async (ctx, { userId, orderId }) => {
    const order = await ctx.db.get(orderId);
    if (!order || order.userId !== userId) {
      return null;
    }
    const [settingsDoc, product, offer] = await Promise.all([
      ctx.db
        .query("shoppingAgentSettings")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db.get(order.productId),
      order.offerId ? ctx.db.get(order.offerId) : Promise.resolve(null),
    ]);
    return {
      order,
      settings: settingsDoc ?? buildDefaultAgentSettings(userId),
      asin: offer?.asin ?? product?.asin ?? extractAsinFromUrl(order.productUrl),
    };
  },
});

export const getOfferForManualPurchase = internalQuery({
  args: {
    userId: v.string(),
    productId: v.id("shoppingProducts"),
    offerId: v.optional(v.id("shoppingOffers")),
  },
  handler: async (ctx, { userId, productId, offerId }) => {
    const product = await ctx.db.get(productId);
    if (!product || product.userId !== userId) {
      return null;
    }
    const settingsDoc = await ctx.db
      .query("shoppingAgentSettings")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    const settings = settingsDoc ?? buildDefaultAgentSettings(userId);

    let offer: Doc<"shoppingOffers"> | null = null;
    if (offerId) {
      const fetched = await ctx.db.get(offerId);
      if (fetched && fetched.productId === productId) {
        offer = fetched;
      }
    } else if (product.lastBestOfferId) {
      offer = await ctx.db.get(product.lastBestOfferId);
    }

    if (!offer) {
      const latestOffers = await ctx.db
        .query("shoppingOffers")
        .withIndex("by_product_latest", (q) =>
          q.eq("productId", productId).eq("isLatestBatch", true),
        )
        .take(20);
      latestOffers.sort((a, b) => a.rank - b.rank);
      offer = latestOffers.find((o) => o.isBestOffer) ?? latestOffers[0] ?? null;
    }

    const latestAqi = await ctx.db
      .query("airQualityReadings")
      .withIndex("by_user_fetched", (q) => q.eq("userId", userId))
      .order("desc")
      .first();

    return {
      product,
      offer,
      settings,
      latestAqi: latestAqi?.aqi,
    };
  },
});

export const applyOrderWebhookUpdate = internalMutation({
  args: {
    orderId: v.optional(v.string()),
    externalOrderId: v.optional(v.string()),
    idempotencyKey: v.optional(v.string()),
    status: orderStatusValidator,
    trackingNumber: v.optional(v.string()),
    trackingUrl: v.optional(v.string()),
    failureReason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let target: Doc<"shoppingOrders"> | null = null;

    if (args.externalOrderId) {
      target = await ctx.db
        .query("shoppingOrders")
        .withIndex("by_external_order_id", (q) =>
          q.eq("externalOrderId", args.externalOrderId),
        )
        .first();
    }

    if (!target && args.idempotencyKey) {
      target = await ctx.db
        .query("shoppingOrders")
        .withIndex("by_idempotency_key", (q) =>
          q.eq("idempotencyKey", args.idempotencyKey!),
        )
        .first();
    }

    if (!target && args.orderId) {
      try {
        const candidate = await ctx.db.get(
          args.orderId as Id<"shoppingOrders">,
        );
        if (candidate) target = candidate;
      } catch {
        // Not a valid Convex Id
      }
    }

    if (!target) {
      return { updated: false, reason: "Order not found" };
    }

    await ctx.db.patch(target._id, {
      status: args.status,
      externalOrderId: args.externalOrderId ?? target.externalOrderId,
      trackingNumber: args.trackingNumber ?? target.trackingNumber,
      trackingUrl: args.trackingUrl ?? target.trackingUrl,
      failureReason: args.failureReason ?? target.failureReason,
      updatedAt: Date.now(),
    });

    return { updated: true, orderId: target._id, status: args.status };
  },
});

export const recordAgentRun = internalMutation({
  args: {
    userId: v.string(),
    trigger: v.union(
      v.literal("manual"),
      v.literal("cron"),
      v.literal("single_product"),
      v.literal("aqi_alert"),
    ),
    status: v.union(
      v.literal("completed"),
      v.literal("partial"),
      v.literal("failed"),
    ),
    aqiAtRun: v.optional(v.number()),
    personalAqiThreshold: v.optional(v.number()),
    productsChecked: v.number(),
    offersFound: v.number(),
    inStockProducts: v.number(),
    bestDealsFound: v.number(),
    ordersTriggered: v.number(),
    ordersAwaitingApproval: v.number(),
    providersUsed: v.array(v.string()),
    summary: v.string(),
    steps: v.array(
      v.object({
        step: v.string(),
        status: v.union(
          v.literal("ok"),
          v.literal("skipped"),
          v.literal("warn"),
          v.literal("error"),
        ),
        detail: v.string(),
        timestamp: v.number(),
      }),
    ),
    startedAt: v.number(),
    completedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const runId = await ctx.db.insert("shoppingAgentRuns", args);

    const existingSettings = await ctx.db
      .query("shoppingAgentSettings")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();
    if (existingSettings) {
      await ctx.db.patch(existingSettings._id, {
        lastCheckAt: args.completedAt,
      });
    }

    return runId;
  },
});

export { buildDirectCheckoutUrl, extractDomain };
