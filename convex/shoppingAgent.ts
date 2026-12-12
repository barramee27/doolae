import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  type ActionCtx,
  action,
  env,
  internalAction,
} from "./_generated/server";
import { getSiteUrl } from "./garminHelpers";
import {
  type CheckoutExecutionResult,
  executePurchaseOrder,
} from "./shoppingCheckout";
import {
  type BestOfferAnalysis,
  buildDirectCheckoutUrl,
  evaluateAutoPurchaseEligibility,
  type ProductCategory,
  rankAndSelectBestOffer,
  resolveShoppingProviderConfig,
  roundMoney,
  validateRetailerUrl,
} from "./shoppingHelpers";
import {
  fetchAllLiveOffersForProduct,
  generateGeminiShoppingSummary,
} from "./shoppingProviders";

interface AgentStepLog {
  step: string;
  status: "ok" | "skipped" | "warn" | "error";
  detail: string;
  timestamp: number;
}

export interface AgentRunResult {
  runId: Id<"shoppingAgentRuns">;
  status: "completed" | "partial" | "failed";
  productsChecked: number;
  offersFound: number;
  inStockProducts: number;
  bestDealsFound: number;
  ordersTriggered: number;
  ordersAwaitingApproval: number;
  providersUsed: string[];
  summary: string;
}

async function runShoppingAgentForUser(
  ctx: ActionCtx,
  params: {
    userId: string;
    productId?: Id<"shoppingProducts">;
    trigger: "manual" | "cron" | "single_product" | "aqi_alert";
  },
): Promise<AgentRunResult> {
  const startedAt = Date.now();
  const steps: AgentStepLog[] = [];
  const logStep = (
    step: string,
    status: "ok" | "skipped" | "warn" | "error",
    detail: string,
  ) => {
    steps.push({ step, status, detail, timestamp: Date.now() });
  };

  const runCtx = await ctx.runQuery(internal.shoppingData.getAgentRunContext, {
    userId: params.userId,
    productId: params.productId,
  });

  if (runCtx.products.length === 0) {
    throw new ConvexError(
      "No active air-quality products are in your watchlist yet. Add recommended air filters or masks first.",
    );
  }

  const providerCfg = resolveShoppingProviderConfig(env);
  logStep(
    "context_loaded",
    "ok",
    `Loaded ${runCtx.products.length} product(s), AQI=${runCtx.latestAqi?.aqi ?? "none"}, personal threshold=${runCtx.personalAqiThreshold}, mode=${runCtx.settings.mode}, autoPurchase=${runCtx.settings.autoPurchaseEnabled}, providers=[${providerCfg.activePriceProviders.join(", ")}].`,
  );

  let productsChecked = 0;
  let offersFound = 0;
  let inStockProducts = 0;
  let bestDealsFound = 0;
  let ordersTriggered = 0;
  let ordersAwaitingApproval = 0;
  let runningMonthlySpend = runCtx.monthlySpendUsed;
  const providersUsedSet = new Set<string>();
  let anyError = false;
  let anyUnconfigured = false;

  const geminiHighlights: Array<{
    name: string;
    availability: string;
    bestPrice?: number;
    currency: string;
    merchant?: string;
    autoPurchaseAction: string;
  }> = [];

  for (const product of runCtx.products) {
    productsChecked += 1;
    const fetchResult = await fetchAllLiveOffersForProduct({
      env,
      product: {
        searchQuery: product.searchQuery,
        category: product.category,
        directUrls: product.directUrls,
        asin: product.asin,
      },
      countryCode: runCtx.settings.countryCode,
      languageCode: runCtx.settings.languageCode,
      currency: runCtx.settings.currency,
    });

    for (const p of fetchResult.providersAttempted) {
      providersUsedSet.add(p);
    }

    if (!fetchResult.hadAnySource) {
      anyUnconfigured = true;
      const msg =
        "No shopping search provider configured (set SERPAPI_API_KEY, SERPER_API_KEY, RAINFOREST_API_KEY, or SHOPPING_CUSTOM_CATALOG_URL) and no direct retailer URLs attached to this product.";
      logStep(`check:${product.slug}`, "warn", msg);
      await ctx.runMutation(internal.shoppingData.saveProductCheckResult, {
        userId: params.userId,
        productId: product._id,
        checkStatus: "provider_unconfigured",
        checkError: msg,
        aqiAtCheck: runCtx.latestAqi?.aqi,
        currency: runCtx.settings.currency,
        inStockCount: 0,
        offers: [],
      });
      continue;
    }

    const analysis = rankAndSelectBestOffer({
      product: {
        name: product.name,
        searchQuery: product.searchQuery,
        category: product.category,
        brand: product.brand,
        model: product.model,
        desiredQuantity: product.desiredQuantity,
        unitPackCount: product.unitPackCount,
        currency: product.currency,
      },
      rawOffers: fetchResult.offers,
      preferredCurrency: runCtx.settings.currency,
      minRelevanceScore: runCtx.settings.minRelevanceScore,
      requireInStock: runCtx.settings.requireInStock,
      allowedMerchants: runCtx.settings.allowedMerchants,
      blockedMerchants: runCtx.settings.blockedMerchants,
    });

    const checkStatus =
      analysis.totalOfferCount > 0
        ? "ok"
        : fetchResult.providerErrors.length > 0
          ? "error"
          : "no_offers";
    if (checkStatus === "error") {
      anyError = true;
    }

    const saved = await ctx.runMutation(
      internal.shoppingData.saveProductCheckResult,
      {
        userId: params.userId,
        productId: product._id,
        checkStatus,
        checkError:
          fetchResult.providerErrors.length > 0
            ? fetchResult.providerErrors.join(" | ")
            : undefined,
        aqiAtCheck: runCtx.latestAqi?.aqi,
        currency: runCtx.settings.currency,
        medianPrice: analysis.medianPrice,
        highestPrice: analysis.highestPrice,
        inStockCount: analysis.inStockCount,
        offers: analysis.rankedOffers,
      },
    );

    offersFound += analysis.totalOfferCount;
    if (analysis.inStockCount > 0) inStockProducts += 1;

    const best = analysis.bestOffer;
    if (best) {
      bestDealsFound += 1;
      const savingsNote =
        analysis.savingsVsHighest && analysis.savingsPctVsHighest
          ? ` (saves ${analysis.savingsVsHighest} ${best.currency} / ${analysis.savingsPctVsHighest}% vs highest in-stock)`
          : "";
      logStep(
        `price:${product.slug}`,
        "ok",
        `Checked ${analysis.totalOfferCount} offer(s) (${analysis.inStockCount} in stock). Best price: ${best.totalLandedPrice} ${best.currency} at ${best.merchantName}${savingsNote}.`,
      );
    } else {
      logStep(
        `price:${product.slug}`,
        fetchResult.providerErrors.length > 0 ? "error" : "warn",
        fetchResult.providerErrors.length > 0
          ? `No eligible offer found (${fetchResult.providerErrors.join("; ")}).`
          : `Checked ${analysis.totalOfferCount} offer(s), but none matched in-stock/currency/relevance criteria.`,
      );
    }

    // Evaluate Auto-Purchase Policy
    const evalResult = evaluateAutoPurchaseEligibility({
      now: Date.now(),
      settings: runCtx.settings,
      product: {
        id: String(product._id),
        name: product.name,
        autoBuyEnabled: product.autoBuyEnabled,
        recommendedMinAqi: product.recommendedMinAqi,
        targetMaxPrice: product.targetMaxPrice,
        previousAvailability: product.lastAvailability,
        lastAutoPurchasedAt: product.lastAutoPurchasedAt,
      },
      bestOffer: best,
      currentAqi: runCtx.latestAqi?.aqi,
      personalAqiThreshold: runCtx.personalAqiThreshold,
      monthlySpendUsed: runningMonthlySpend,
    });

    let actionTaken = evalResult.action;

    if (best && evalResult.eligible && evalResult.action !== "none") {
      const checkoutUrl = buildDirectCheckoutUrl({
        productUrl: best.productUrl,
        checkoutUrl: best.checkoutUrl,
        asin: best.asin ?? product.asin,
        merchantDomain: best.merchantDomain,
        quantity: product.desiredQuantity,
      });

      const executionMode =
        evalResult.action === "stage_approval"
          ? "approval_required"
          : evalResult.action === "execute_dry_run"
            ? "dry_run"
            : "auto_purchase";

      const initialStatus =
        evalResult.action === "stage_approval"
          ? "awaiting_approval"
          : evalResult.action === "execute_dry_run"
            ? "dry_run_completed"
            : "processing";

      const initialExecutor =
        evalResult.action === "execute_dry_run"
          ? "dry_run_simulator"
          : providerCfg.purchaseWebhookConfigured
            ? "purchase_webhook"
            : providerCfg.zincConfigured &&
                (best.asin ?? product.asin) &&
                best.merchantDomain.includes("amazon.")
              ? "zinc_amazon"
              : "direct_checkout_handoff";

      const reservation = await ctx.runMutation(
        internal.shoppingData.reservePurchaseOrder,
        {
          userId: params.userId,
          productId: product._id,
          offerId: saved.bestOfferId,
          idempotencyKey: evalResult.idempotencyKey,
          executionMode,
          initialStatus,
          initialExecutor,
          productName: product.name,
          merchantName: best.merchantName,
          merchantDomain: best.merchantDomain,
          productUrl: best.productUrl,
          checkoutUrl,
          quantity: product.desiredQuantity,
          unitPrice: best.unitPrice,
          shippingCost: best.shippingCost,
          totalAmount: best.totalLandedPrice,
          currency: best.currency,
          triggerReason: evalResult.triggerReason,
          guardrailChecks: evalResult.checks,
          aqiAtOrder: runCtx.latestAqi?.aqi,
        },
      );

      if (!reservation.reserved) {
        actionTaken = "none";
        logStep(`buy:${product.slug}`, "skipped", reservation.reason);
      } else if (evalResult.action === "stage_approval") {
        ordersAwaitingApproval += 1;
        logStep(
          `buy:${product.slug}`,
          "ok",
          `Staged order ${reservation.orderId} awaiting your approval (${best.totalLandedPrice} ${best.currency} at ${best.merchantName}).`,
        );
      } else {
        const execOutcome = await executePurchaseOrder(
          {
            PURCHASE_EXECUTOR_WEBHOOK_URL: env.PURCHASE_EXECUTOR_WEBHOOK_URL,
            PURCHASE_EXECUTOR_API_KEY: env.PURCHASE_EXECUTOR_API_KEY,
            ZINC_API_KEY: env.ZINC_API_KEY,
            ZINC_RETAILER_CREDENTIALS_JSON: env.ZINC_RETAILER_CREDENTIALS_JSON,
            SITE_URL: getSiteUrl(),
          },
          {
            orderId: String(reservation.orderId),
            idempotencyKey: evalResult.idempotencyKey,
            userId: params.userId,
            productName: product.name,
            merchantName: best.merchantName,
            merchantDomain: best.merchantDomain,
            productUrl: best.productUrl,
            checkoutUrl,
            asin: best.asin ?? product.asin,
            quantity: product.desiredQuantity,
            unitPrice: best.unitPrice,
            shippingCost: best.shippingCost,
            totalAmount: best.totalLandedPrice,
            currency: best.currency,
            triggerReason: evalResult.triggerReason,
            shippingAddress: reservation.shippingAddress,
            dryRun: evalResult.action === "execute_dry_run",
          },
        );

        await ctx.runMutation(internal.shoppingData.finalizePurchaseOrder, {
          orderId: reservation.orderId,
          executor: execOutcome.executor,
          status: execOutcome.status,
          checkoutUrl: execOutcome.checkoutUrl,
          externalOrderId: execOutcome.externalOrderId,
          trackingNumber: execOutcome.trackingNumber,
          trackingUrl: execOutcome.trackingUrl,
          failureReason: execOutcome.failureReason,
        });

        if (
          execOutcome.status === "ordered" ||
          execOutcome.status === "processing" ||
          execOutcome.status === "dry_run_completed"
        ) {
          ordersTriggered += 1;
          if (execOutcome.status !== "dry_run_completed") {
            runningMonthlySpend = roundMoney(
              runningMonthlySpend + best.totalLandedPrice,
            );
          }
          logStep(
            `buy:${product.slug}`,
            "ok",
            `Auto-purchase ${execOutcome.status} via ${execOutcome.executor} (${best.totalLandedPrice} ${best.currency} at ${best.merchantName}).`,
          );
        } else {
          logStep(
            `buy:${product.slug}`,
            "warn",
            execOutcome.failureReason ??
              `Order recorded with status ${execOutcome.status}.`,
          );
        }
      }
    } else if (runCtx.settings.autoPurchaseEnabled && product.autoBuyEnabled) {
      logStep(`buy:${product.slug}`, "skipped", evalResult.triggerReason);
    }

    geminiHighlights.push({
      name: product.name,
      availability: best?.availability ?? "unknown",
      bestPrice: best?.totalLandedPrice,
      currency: best?.currency ?? runCtx.settings.currency,
      merchant: best?.merchantName,
      autoPurchaseAction: actionTaken,
    });
  }

  const providersUsed = Array.from(providersUsedSet);
  const runStatus: "completed" | "partial" | "failed" =
    anyUnconfigured && bestDealsFound === 0
      ? "partial"
      : anyError && bestDealsFound === 0
        ? "failed"
        : anyError || anyUnconfigured
          ? "partial"
          : "completed";

  const deterministicSummary = anyUnconfigured && offersFound === 0
    ? `Checked ${productsChecked} product(s), but no search API key or direct retailer URL was configured yet. Set SERPAPI_API_KEY, SERPER_API_KEY, RAINFOREST_API_KEY, or attach direct retailer URLs to check live prices.`
    : `Checked ${productsChecked} air-quality product(s) across ${providersUsed.length} source(s): found ${offersFound} live offer(s), ${inStockProducts} product(s) in stock, ${bestDealsFound} best price(s), ${ordersTriggered} auto-order(s) triggered, ${ordersAwaitingApproval} awaiting approval.`;

  const geminiSummary =
    offersFound > 0
      ? await generateGeminiShoppingSummary({
          geminiApiKey: env.GEMINI_API_KEY,
          aqi: runCtx.latestAqi?.aqi,
          personalThreshold: runCtx.personalAqiThreshold,
          productHighlights: geminiHighlights,
        })
      : null;

  const summary = geminiSummary ?? deterministicSummary;
  const completedAt = Date.now();

  const runId = await ctx.runMutation(internal.shoppingData.recordAgentRun, {
    userId: params.userId,
    trigger: params.trigger,
    status: runStatus,
    aqiAtRun: runCtx.latestAqi?.aqi,
    personalAqiThreshold: runCtx.personalAqiThreshold,
    productsChecked,
    offersFound,
    inStockProducts,
    bestDealsFound,
    ordersTriggered,
    ordersAwaitingApproval,
    providersUsed,
    summary,
    steps,
    startedAt,
    completedAt,
  });

  return {
    runId,
    status: runStatus,
    productsChecked,
    offersFound,
    inStockProducts,
    bestDealsFound,
    ordersTriggered,
    ordersAwaitingApproval,
    providersUsed,
    summary,
  };
}

/**
 * Runs the Air-Quality Shopping & Auto-Purchase Agent for a user (all watched products or one product).
 */
export const runShoppingAgentCheck = action({
  args: {
    userId: v.string(),
    productId: v.optional(v.id("shoppingProducts")),
    trigger: v.optional(
      v.union(
        v.literal("manual"),
        v.literal("single_product"),
        v.literal("aqi_alert"),
      ),
    ),
  },
  handler: async (ctx, args): Promise<AgentRunResult> => {
    const trigger =
      args.trigger ?? (args.productId ? "single_product" : "manual");
    return await runShoppingAgentForUser(ctx, {
      userId: args.userId,
      productId: args.productId,
      trigger,
    });
  },
});

/**
 * Ad-hoc live price & availability search across configured providers and/or direct retailer URLs.
 * Useful for instant comparison or AI Coach tool calls without modifying the watchlist.
 */
export const searchLiveOffers = action({
  args: {
    userId: v.string(),
    query: v.string(),
    category: v.optional(
      v.union(
        v.literal("mask"),
        v.literal("air_purifier"),
        v.literal("replacement_filter"),
        v.literal("aqi_monitor"),
        v.literal("nasal_eye_care"),
        v.literal("car_cabin_filter"),
        v.literal("window_seal"),
      ),
    ),
    directUrls: v.optional(v.array(v.string())),
    currency: v.optional(v.string()),
    countryCode: v.optional(v.string()),
    desiredQuantity: v.optional(v.number()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<
    BestOfferAnalysis & {
      query: string;
      currency: string;
      countryCode: string;
      providersAttempted: string[];
      providerErrors: string[];
    }
  > => {
    const cleanQuery = args.query.trim();
    const rawUrls = (args.directUrls ?? []).map((u) => u.trim()).filter(Boolean);

    if (!cleanQuery && rawUrls.length === 0) {
      throw new ConvexError(
        "Provide a product search query or at least one HTTPS retailer URL.",
      );
    }

    const validatedUrls: string[] = [];
    for (const url of rawUrls) {
      const check = validateRetailerUrl(url);
      if (!check.ok) {
        throw new ConvexError(check.reason);
      }
      validatedUrls.push(check.normalizedUrl);
    }

    const runCtx = await ctx.runQuery(
      internal.shoppingData.getAgentRunContext,
      { userId: args.userId },
    );

    const currency = args.currency ?? runCtx.settings.currency;
    const countryCode = args.countryCode ?? runCtx.settings.countryCode;
    const category: ProductCategory = args.category ?? "mask";

    const fetched = await fetchAllLiveOffersForProduct({
      env,
      product: {
        searchQuery: cleanQuery || validatedUrls[0],
        category,
        directUrls: validatedUrls,
      },
      countryCode,
      languageCode: runCtx.settings.languageCode,
      currency,
    });

    if (!fetched.hadAnySource) {
      throw new ConvexError(
        "No live shopping search provider is configured. Set SERPAPI_API_KEY, SERPER_API_KEY, RAINFOREST_API_KEY, or SHOPPING_CUSTOM_CATALOG_URL in Convex env vars — or pass a direct HTTPS retailer product URL.",
      );
    }

    const analysis = rankAndSelectBestOffer({
      product: {
        name: cleanQuery || "Air Quality Product",
        searchQuery: cleanQuery || "",
        category,
        desiredQuantity: Math.max(1, Math.round(args.desiredQuantity ?? 1)),
        currency,
      },
      rawOffers: fetched.offers,
      preferredCurrency: currency,
      minRelevanceScore: validatedUrls.length > 0 && !cleanQuery ? 0 : 0.3,
      requireInStock: false,
      allowedMerchants: runCtx.settings.allowedMerchants,
      blockedMerchants: runCtx.settings.blockedMerchants,
    });

    return {
      query: cleanQuery,
      currency,
      countryCode,
      providersAttempted: fetched.providersAttempted,
      providerErrors: fetched.providerErrors,
      ...analysis,
    };
  },
});

/**
 * Approves and executes a staged ("awaiting_approval" or "awaiting_checkout_provider") order.
 */
export const approveAndExecuteOrder = action({
  args: {
    userId: v.string(),
    orderId: v.id("shoppingOrders"),
    forceLive: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<CheckoutExecutionResult> => {
    const bundle = await ctx.runQuery(
      internal.shoppingData.getOrderForExecution,
      {
        userId: args.userId,
        orderId: args.orderId,
      },
    );

    if (!bundle) {
      throw new ConvexError("Order not found.");
    }

    const { order, settings, asin } = bundle;
    if (
      order.status !== "awaiting_approval" &&
      order.status !== "awaiting_checkout_provider"
    ) {
      throw new ConvexError(
        `Order cannot be executed because its current status is "${order.status}".`,
      );
    }

    const dryRun = args.forceLive ? false : settings.dryRunOnly;
    const outcome = await executePurchaseOrder(
      {
        PURCHASE_EXECUTOR_WEBHOOK_URL: env.PURCHASE_EXECUTOR_WEBHOOK_URL,
        PURCHASE_EXECUTOR_API_KEY: env.PURCHASE_EXECUTOR_API_KEY,
        ZINC_API_KEY: env.ZINC_API_KEY,
        ZINC_RETAILER_CREDENTIALS_JSON: env.ZINC_RETAILER_CREDENTIALS_JSON,
        SITE_URL: getSiteUrl(),
      },
      {
        orderId: String(order._id),
        idempotencyKey: order.idempotencyKey,
        userId: args.userId,
        productName: order.productName,
        merchantName: order.merchantName,
        merchantDomain: order.merchantDomain,
        productUrl: order.productUrl,
        checkoutUrl: order.checkoutUrl,
        asin,
        quantity: order.quantity,
        unitPrice: order.unitPrice,
        shippingCost: order.shippingCost,
        totalAmount: order.totalAmount,
        currency: order.currency,
        triggerReason: `${order.triggerReason} (User approved)`,
        shippingAddress: settings.shippingAddress,
        dryRun,
      },
    );

    await ctx.runMutation(internal.shoppingData.finalizePurchaseOrder, {
      orderId: order._id,
      executor: outcome.executor,
      status: outcome.status,
      checkoutUrl: outcome.checkoutUrl,
      externalOrderId: outcome.externalOrderId,
      trackingNumber: outcome.trackingNumber,
      trackingUrl: outcome.trackingUrl,
      failureReason: outcome.failureReason,
    });

    return outcome;
  },
});

/**
 * Initiates a manual 1-click purchase for a watched product's best (or chosen) offer.
 */
export const purchaseProductNow = action({
  args: {
    userId: v.string(),
    productId: v.id("shoppingProducts"),
    offerId: v.optional(v.id("shoppingOffers")),
    dryRunOverride: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<
    CheckoutExecutionResult & { orderId: Id<"shoppingOrders"> }
  > => {
    const bundle = await ctx.runQuery(
      internal.shoppingData.getOfferForManualPurchase,
      {
        userId: args.userId,
        productId: args.productId,
        offerId: args.offerId,
      },
    );

    if (!bundle) {
      throw new ConvexError("Watched product not found.");
    }
    if (!bundle.offer) {
      throw new ConvexError(
        "No live offer is available for this product yet. Run a price check first.",
      );
    }

    const { product, offer, settings, latestAqi } = bundle;
    if (offer.availability === "out_of_stock") {
      throw new ConvexError(
        `The selected offer from ${offer.merchantName} is currently out of stock.`,
      );
    }

    const dryRun = args.dryRunOverride ?? settings.dryRunOnly;
    const idempotencyKey = `manual:${product._id}:${offer._id}:${Date.now()}`;
    const checkoutUrl = buildDirectCheckoutUrl({
      productUrl: offer.productUrl,
      checkoutUrl: offer.checkoutUrl,
      asin: offer.asin ?? product.asin,
      merchantDomain: offer.merchantDomain,
      quantity: product.desiredQuantity,
    });

    const reservation = await ctx.runMutation(
      internal.shoppingData.reservePurchaseOrder,
      {
        userId: args.userId,
        productId: product._id,
        offerId: offer._id,
        idempotencyKey,
        executionMode: dryRun ? "dry_run" : "manual",
        initialStatus: dryRun ? "dry_run_completed" : "processing",
        initialExecutor: dryRun
          ? "dry_run_simulator"
          : "direct_checkout_handoff",
        productName: product.name,
        merchantName: offer.merchantName,
        merchantDomain: offer.merchantDomain,
        productUrl: offer.productUrl,
        checkoutUrl,
        quantity: product.desiredQuantity,
        unitPrice: offer.unitPrice,
        shippingCost: offer.shippingCost,
        totalAmount: offer.totalLandedPrice,
        currency: offer.currency,
        triggerReason: dryRun
          ? "[DRY RUN] Manual best-price purchase triggered by user"
          : "Manual best-price purchase triggered by user",
        guardrailChecks: [
          {
            rule: "manual_confirmation",
            passed: true,
            detail: `User explicitly confirmed purchase at ${offer.totalLandedPrice} ${offer.currency} from ${offer.merchantName}.`,
          },
        ],
        aqiAtOrder: latestAqi,
        bypassAutoGuardrails: true,
      },
    );

    if (!reservation.reserved) {
      throw new ConvexError(reservation.reason);
    }

    const outcome = await executePurchaseOrder(
      {
        PURCHASE_EXECUTOR_WEBHOOK_URL: env.PURCHASE_EXECUTOR_WEBHOOK_URL,
        PURCHASE_EXECUTOR_API_KEY: env.PURCHASE_EXECUTOR_API_KEY,
        ZINC_API_KEY: env.ZINC_API_KEY,
        ZINC_RETAILER_CREDENTIALS_JSON: env.ZINC_RETAILER_CREDENTIALS_JSON,
        SITE_URL: getSiteUrl(),
      },
      {
        orderId: String(reservation.orderId),
        idempotencyKey,
        userId: args.userId,
        productName: product.name,
        merchantName: offer.merchantName,
        merchantDomain: offer.merchantDomain,
        productUrl: offer.productUrl,
        checkoutUrl,
        asin: offer.asin ?? product.asin,
        quantity: product.desiredQuantity,
        unitPrice: offer.unitPrice,
        shippingCost: offer.shippingCost,
        totalAmount: offer.totalLandedPrice,
        currency: offer.currency,
        triggerReason: "Manual best-price purchase",
        shippingAddress: reservation.shippingAddress,
        dryRun,
      },
    );

    await ctx.runMutation(internal.shoppingData.finalizePurchaseOrder, {
      orderId: reservation.orderId,
      executor: outcome.executor,
      status: outcome.status,
      checkoutUrl: outcome.checkoutUrl,
      externalOrderId: outcome.externalOrderId,
      trackingNumber: outcome.trackingNumber,
      trackingUrl: outcome.trackingUrl,
      failureReason: outcome.failureReason,
    });

    return {
      orderId: reservation.orderId,
      ...outcome,
    };
  },
});

/**
 * Scheduled hourly cron job: runs price/availability checks and auto-purchase evaluation
 * for every user with scheduled monitoring enabled whose check interval has elapsed.
 */
export const runScheduledChecks = internalAction({
  args: {},
  handler: async (
    ctx,
  ): Promise<{ dueUsers: number; processed: number; failed: number }> => {
    const dueUserIds = await ctx.runQuery(
      internal.shoppingData.listScheduledUsers,
      {},
    );

    let processed = 0;
    let failed = 0;

    for (const userId of dueUserIds) {
      try {
        await runShoppingAgentForUser(ctx, {
          userId,
          trigger: "cron",
        });
        processed += 1;
      } catch {
        failed += 1;
      }
    }

    return { dueUsers: dueUserIds.length, processed, failed };
  },
});
