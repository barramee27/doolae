import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const connectionStatus = v.union(
  v.literal("connected"),
  v.literal("disconnected"),
  v.literal("deregistered"),
  v.literal("needs_reauth"),
);

// "personal" = Garmin Connect Personal API (self-serve key, works locally & in prod)
// "oauth"    = Garmin Connect Developer Program OAuth 2.0 PKCE + Push/Ping webhooks
const connectionMode = v.union(v.literal("personal"), v.literal("oauth"));

export default defineSchema({
  garminOAuthStates: defineTable({
    state: v.string(),
    userId: v.string(),
    codeVerifier: v.string(),
    returnTo: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_state", ["state"])
    .index("by_expires_at", ["expiresAt"]),

  // Server-side only: Business OAuth 2.0 access & refresh tokens. Never returned by any public query.
  garminTokens: defineTable({
    userId: v.string(),
    garminUserId: v.string(),
    accessToken: v.string(),
    refreshToken: v.string(),
    tokenType: v.string(),
    scope: v.optional(v.string()),
    expiresAt: v.number(),
    refreshTokenExpiresAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_garmin_user", ["garminUserId"])
    .index("by_expires_at", ["expiresAt"]),

  // Server-side only: Personal API key & cached 24h JWT bearer token. Never returned by any public query.
  garminPersonalKeys: defineTable({
    userId: v.string(),
    garminUserId: v.string(),
    apiKey: v.optional(v.string()),
    usesEnvKey: v.boolean(),
    accessToken: v.string(),
    tokenExpiresAt: v.number(),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  garminConnections: defineTable({
    userId: v.string(),
    garminUserId: v.string(),
    status: connectionStatus,
    mode: connectionMode,
    deviceName: v.optional(v.string()),
    permissions: v.array(v.string()),
    connectedAt: v.number(),
    lastSyncAt: v.optional(v.number()),
    lastWebhookAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_garmin_user", ["garminUserId"])
    .index("by_mode_status", ["mode", "status"]),

  garminDailies: defineTable({
    userId: v.string(),
    garminUserId: v.string(),
    summaryId: v.string(),
    calendarDate: v.string(),
    startTimeInSeconds: v.optional(v.number()),
    startTimeOffsetInSeconds: v.optional(v.number()),
    durationInSeconds: v.optional(v.number()),
    steps: v.optional(v.number()),
    distanceInMeters: v.optional(v.number()),
    activeKilocalories: v.optional(v.number()),
    bmrKilocalories: v.optional(v.number()),
    floorsClimbed: v.optional(v.number()),
    activeTimeInSeconds: v.optional(v.number()),
    moderateIntensityDurationInSeconds: v.optional(v.number()),
    vigorousIntensityDurationInSeconds: v.optional(v.number()),
    restingHeartRateBpm: v.optional(v.number()),
    minHeartRateBpm: v.optional(v.number()),
    averageHeartRateBpm: v.optional(v.number()),
    maxHeartRateBpm: v.optional(v.number()),
    latestHeartRateBpm: v.optional(v.number()),
    heartRateSampleCount: v.optional(v.number()),
    averageStressLevel: v.optional(v.number()),
    maxStressLevel: v.optional(v.number()),
    stressQualifier: v.optional(v.string()),
    source: v.literal("garmin"),
    ingestedAt: v.number(),
  })
    .index("by_user_date", ["userId", "calendarDate"])
    .index("by_user_summary", ["userId", "summaryId"]),

  garminHrv: defineTable({
    userId: v.string(),
    garminUserId: v.string(),
    summaryId: v.string(),
    calendarDate: v.string(),
    startTimeInSeconds: v.optional(v.number()),
    lastNightAvgMs: v.optional(v.number()),
    lastNight5MinHighMs: v.optional(v.number()),
    weeklyAvgMs: v.optional(v.number()),
    status: v.optional(v.string()),
    readingCount: v.optional(v.number()),
    source: v.literal("garmin"),
    ingestedAt: v.number(),
  })
    .index("by_user_date", ["userId", "calendarDate"])
    .index("by_user_summary", ["userId", "summaryId"]),

  garminStress: defineTable({
    userId: v.string(),
    garminUserId: v.string(),
    summaryId: v.string(),
    calendarDate: v.string(),
    startTimeInSeconds: v.optional(v.number()),
    durationInSeconds: v.optional(v.number()),
    averageStressLevel: v.optional(v.number()),
    maxStressLevel: v.optional(v.number()),
    latestStressLevel: v.optional(v.number()),
    bodyBatteryAverage: v.optional(v.number()),
    bodyBatteryMin: v.optional(v.number()),
    bodyBatteryMax: v.optional(v.number()),
    bodyBatteryLatest: v.optional(v.number()),
    sampleCount: v.optional(v.number()),
    source: v.literal("garmin"),
    ingestedAt: v.number(),
  })
    .index("by_user_date", ["userId", "calendarDate"])
    .index("by_user_summary", ["userId", "summaryId"]),

  garminPulseOx: defineTable({
    userId: v.string(),
    garminUserId: v.string(),
    summaryId: v.string(),
    calendarDate: v.string(),
    startTimeInSeconds: v.optional(v.number()),
    averageSpo2: v.optional(v.number()),
    minSpo2: v.optional(v.number()),
    maxSpo2: v.optional(v.number()),
    latestSpo2: v.optional(v.number()),
    onDemand: v.optional(v.boolean()),
    sampleCount: v.optional(v.number()),
    source: v.literal("garmin"),
    ingestedAt: v.number(),
  })
    .index("by_user_date", ["userId", "calendarDate"])
    .index("by_user_summary", ["userId", "summaryId"]),

  garminRespiration: defineTable({
    userId: v.string(),
    garminUserId: v.string(),
    summaryId: v.string(),
    calendarDate: v.string(),
    startTimeInSeconds: v.optional(v.number()),
    averageBreathsPerMin: v.optional(v.number()),
    minBreathsPerMin: v.optional(v.number()),
    maxBreathsPerMin: v.optional(v.number()),
    latestBreathsPerMin: v.optional(v.number()),
    sampleCount: v.optional(v.number()),
    source: v.literal("garmin"),
    ingestedAt: v.number(),
  })
    .index("by_user_date", ["userId", "calendarDate"])
    .index("by_user_summary", ["userId", "summaryId"]),

  garminSleeps: defineTable({
    userId: v.string(),
    garminUserId: v.string(),
    summaryId: v.string(),
    calendarDate: v.string(),
    startTimeInSeconds: v.optional(v.number()),
    durationInSeconds: v.optional(v.number()),
    deepSleepSeconds: v.optional(v.number()),
    lightSleepSeconds: v.optional(v.number()),
    remSleepSeconds: v.optional(v.number()),
    awakeSeconds: v.optional(v.number()),
    sleepScore: v.optional(v.number()),
    sleepQualifier: v.optional(v.string()),
    averageSleepSpo2: v.optional(v.number()),
    averageSleepRespiration: v.optional(v.number()),
    validation: v.optional(v.string()),
    source: v.literal("garmin"),
    ingestedAt: v.number(),
  })
    .index("by_user_date", ["userId", "calendarDate"])
    .index("by_user_summary", ["userId", "summaryId"]),

  garminWebhookEvents: defineTable({
    userId: v.optional(v.string()),
    garminUserId: v.optional(v.string()),
    deliveryType: v.union(
      v.literal("push"),
      v.literal("ping"),
      v.literal("personal_pull"),
      v.literal("deregistration"),
      v.literal("permissions"),
    ),
    summaryType: v.string(),
    itemCount: v.number(),
    source: v.literal("garmin"),
    status: v.union(
      v.literal("ingested"),
      v.literal("queued"),
      v.literal("ignored"),
      v.literal("error"),
    ),
    detail: v.optional(v.string()),
    receivedAt: v.number(),
  })
    .index("by_user_received", ["userId", "receivedAt"])
    .index("by_received", ["receivedAt"]),

  airQualityReadings: defineTable({
    userId: v.string(),
    requestedLocation: v.string(),
    aqi: v.number(),
    dominantPollutant: v.optional(v.string()),
    stationIdx: v.optional(v.number()),
    stationName: v.string(),
    stationUrl: v.optional(v.string()),
    geoLat: v.optional(v.number()),
    geoLng: v.optional(v.number()),
    pm25: v.optional(v.number()),
    pm10: v.optional(v.number()),
    o3: v.optional(v.number()),
    no2: v.optional(v.number()),
    co: v.optional(v.number()),
    so2: v.optional(v.number()),
    temperatureC: v.optional(v.number()),
    humidityPct: v.optional(v.number()),
    windMs: v.optional(v.number()),
    pressureHpa: v.optional(v.number()),
    measuredAt: v.optional(v.string()),
    forecastPm25: v.optional(
      v.array(
        v.object({
          day: v.string(),
          avg: v.number(),
          min: v.number(),
          max: v.number(),
        }),
      ),
    ),
    forecastPm10: v.optional(
      v.array(
        v.object({
          day: v.string(),
          avg: v.number(),
          min: v.number(),
          max: v.number(),
        }),
      ),
    ),
    forecastO3: v.optional(
      v.array(
        v.object({
          day: v.string(),
          avg: v.number(),
          min: v.number(),
          max: v.number(),
        }),
      ),
    ),
    attributions: v.array(
      v.object({
        name: v.string(),
        url: v.string(),
      }),
    ),
    fetchedAt: v.number(),
  })
    .index("by_user_fetched", ["userId", "fetchedAt"])
    .index("by_fetched", ["fetchedAt"]),

  userProfiles: defineTable({
    userId: v.string(),
    email: v.optional(v.string()),
    displayName: v.optional(v.string()),
    age: v.optional(v.number()),
    biologicalSex: v.optional(
      v.union(
        v.literal("male"),
        v.literal("female"),
        v.literal("other"),
        v.literal("prefer_not_to_say"),
      ),
    ),
    preferredLocation: v.string(),
    preferredLanguage: v.union(
      v.literal("auto"),
      v.literal("en"),
      v.literal("th"),
    ),
    conditions: v.array(v.string()),
    medications: v.optional(v.string()),
    allergies: v.optional(v.string()),
    medicalNotes: v.optional(v.string()),
    smokingStatus: v.optional(
      v.union(v.literal("never"), v.literal("former"), v.literal("current")),
    ),
    emergencyContact: v.optional(v.string()),
    activityProfile: v.union(
      v.literal("runner"),
      v.literal("cyclist"),
      v.literal("commuter"),
      v.literal("indoor_focused"),
      v.literal("general"),
    ),
    fitnessGoals: v.optional(v.string()),
    dailyRoutineContext: v.optional(v.string()),
    aiCustomInstructions: v.optional(v.string()),
    hasAirPurifier: v.boolean(),
    preferredMask: v.union(
      v.literal("n95"),
      v.literal("kf94"),
      v.literal("surgical"),
      v.literal("none"),
    ),
    outdoorMinutesPerDay: v.number(),
    customAqiCeiling: v.optional(v.number()),
    onboardingCompleted: v.optional(v.boolean()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_email", ["email"]),

  symptomLogs: defineTable({
    userId: v.string(),
    symptoms: v.array(v.string()),
    severity: v.union(
      v.literal("none"),
      v.literal("mild"),
      v.literal("moderate"),
      v.literal("severe"),
    ),
    note: v.optional(v.string()),
    aqiAtTime: v.optional(v.number()),
    stationAtTime: v.optional(v.string()),
    hrvAtTime: v.optional(v.number()),
    spo2AtTime: v.optional(v.number()),
    loggedAt: v.number(),
  }).index("by_user_logged", ["userId", "loggedAt"]),

  agentMessages: defineTable({
    userId: v.string(),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    status: v.union(
      v.literal("complete"),
      v.literal("pending"),
      v.literal("error"),
    ),
    model: v.optional(v.string()),
    toolCalls: v.optional(
      v.array(
        v.object({
          name: v.string(),
          summary: v.string(),
        }),
      ),
    ),
    createdAt: v.number(),
  }).index("by_user_created", ["userId", "createdAt"]),

  dailyBriefings: defineTable({
    userId: v.string(),
    verdict: v.union(
      v.literal("go"),
      v.literal("caution"),
      v.literal("stay_indoors"),
    ),
    headline: v.string(),
    summary: v.string(),
    bestWindow: v.string(),
    maskAdvice: v.string(),
    workoutAdvice: v.string(),
    indoorAdvice: v.string(),
    language: v.union(v.literal("en"), v.literal("th")),
    aqiSnapshot: v.optional(v.number()),
    stationSnapshot: v.optional(v.string()),
    sensitivitySnapshot: v.string(),
    model: v.string(),
    generatedAt: v.number(),
  }).index("by_user_generated", ["userId", "generatedAt"]),

  // Air-Quality Shopping & Auto-Purchase Agent tables
  shoppingAgentSettings: defineTable({
    userId: v.string(),
    autoPurchaseEnabled: v.boolean(),
    mode: v.union(
      v.literal("monitor_only"),
      v.literal("approval_required"),
      v.literal("auto_purchase"),
    ),
    scheduledMonitoringEnabled: v.boolean(),
    checkIntervalMinutes: v.number(),
    currency: v.string(),
    countryCode: v.string(),
    languageCode: v.string(),
    maxPerOrderAmount: v.number(),
    maxMonthlyBudget: v.number(),
    cooldownHoursPerProduct: v.number(),
    triggerOnPriceDrop: v.boolean(),
    triggerOnHighAqi: v.boolean(),
    triggerOnRestock: v.boolean(),
    aqiTriggerThreshold: v.optional(v.number()),
    requireInStock: v.boolean(),
    minRelevanceScore: v.number(),
    allowedMerchants: v.array(v.string()),
    blockedMerchants: v.array(v.string()),
    dryRunOnly: v.boolean(),
    shippingAddress: v.optional(
      v.object({
        fullName: v.string(),
        addressLine1: v.string(),
        addressLine2: v.optional(v.string()),
        city: v.string(),
        state: v.optional(v.string()),
        postalCode: v.string(),
        country: v.string(),
        phone: v.optional(v.string()),
        email: v.optional(v.string()),
      }),
    ),
    lastCheckAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_scheduled", ["scheduledMonitoringEnabled"]),

  shoppingProducts: defineTable({
    userId: v.string(),
    slug: v.string(),
    name: v.string(),
    category: v.union(
      v.literal("mask"),
      v.literal("air_purifier"),
      v.literal("replacement_filter"),
      v.literal("aqi_monitor"),
      v.literal("nasal_eye_care"),
      v.literal("car_cabin_filter"),
      v.literal("window_seal"),
    ),
    searchQuery: v.string(),
    brand: v.optional(v.string()),
    model: v.optional(v.string()),
    specsSummary: v.optional(v.string()),
    protectionPurpose: v.optional(v.string()),
    recommendedMinAqi: v.number(),
    priority: v.union(
      v.literal("essential"),
      v.literal("recommended"),
      v.literal("optional"),
    ),
    directUrls: v.array(v.string()),
    asin: v.optional(v.string()),
    targetMaxPrice: v.optional(v.number()),
    currency: v.string(),
    desiredQuantity: v.number(),
    unitPackCount: v.optional(v.number()),
    autoBuyEnabled: v.boolean(),
    status: v.union(
      v.literal("active"),
      v.literal("paused"),
      v.literal("archived"),
    ),
    lastCheckedAt: v.optional(v.number()),
    lastCheckStatus: v.optional(
      v.union(
        v.literal("ok"),
        v.literal("no_offers"),
        v.literal("provider_unconfigured"),
        v.literal("error"),
      ),
    ),
    lastCheckError: v.optional(v.string()),
    lastBestOfferId: v.optional(v.id("shoppingOffers")),
    lastBestPrice: v.optional(v.number()),
    lastBestMerchant: v.optional(v.string()),
    lastAvailability: v.optional(
      v.union(
        v.literal("in_stock"),
        v.literal("low_stock"),
        v.literal("preorder"),
        v.literal("out_of_stock"),
        v.literal("unknown"),
      ),
    ),
    lastInStockCount: v.optional(v.number()),
    lowestHistoricalPrice: v.optional(v.number()),
    previousBestPrice: v.optional(v.number()),
    lastAutoPurchasedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_status", ["userId", "status"])
    .index("by_user_slug", ["userId", "slug"])
    .index("by_user_category", ["userId", "category"]),

  shoppingOffers: defineTable({
    userId: v.string(),
    productId: v.id("shoppingProducts"),
    provider: v.union(
      v.literal("serpapi_google_shopping"),
      v.literal("serper_google_shopping"),
      v.literal("rainforest_amazon"),
      v.literal("direct_url_jsonld"),
      v.literal("custom_feed"),
      v.literal("manual_quote"),
    ),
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
    availability: v.union(
      v.literal("in_stock"),
      v.literal("low_stock"),
      v.literal("preorder"),
      v.literal("out_of_stock"),
      v.literal("unknown"),
    ),
    stockText: v.optional(v.string()),
    deliveryEstimate: v.optional(v.string()),
    rating: v.optional(v.number()),
    reviewCount: v.optional(v.number()),
    relevanceScore: v.number(),
    isBestOffer: v.boolean(),
    rank: v.number(),
    checkedAt: v.number(),
    isLatestBatch: v.boolean(),
  })
    .index("by_product_latest", ["productId", "isLatestBatch"])
    .index("by_product_fingerprint", ["productId", "offerFingerprint"])
    .index("by_user_checked", ["userId", "checkedAt"]),

  shoppingPriceHistory: defineTable({
    userId: v.string(),
    productId: v.id("shoppingProducts"),
    bestPrice: v.optional(v.number()),
    medianPrice: v.optional(v.number()),
    highestPrice: v.optional(v.number()),
    currency: v.string(),
    bestMerchant: v.optional(v.string()),
    bestAvailability: v.union(
      v.literal("in_stock"),
      v.literal("low_stock"),
      v.literal("preorder"),
      v.literal("out_of_stock"),
      v.literal("unknown"),
    ),
    inStockOfferCount: v.number(),
    totalOfferCount: v.number(),
    aqiAtCheck: v.optional(v.number()),
    checkedAt: v.number(),
  })
    .index("by_product_checked", ["productId", "checkedAt"])
    .index("by_user_checked", ["userId", "checkedAt"]),

  shoppingOrders: defineTable({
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
    executor: v.union(
      v.literal("purchase_webhook"),
      v.literal("zinc_amazon"),
      v.literal("direct_checkout_handoff"),
      v.literal("dry_run_simulator"),
    ),
    status: v.union(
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
    ),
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
    guardrailChecks: v.array(
      v.object({
        rule: v.string(),
        passed: v.boolean(),
        detail: v.string(),
      }),
    ),
    externalOrderId: v.optional(v.string()),
    trackingNumber: v.optional(v.string()),
    trackingUrl: v.optional(v.string()),
    failureReason: v.optional(v.string()),
    aqiAtOrder: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_created", ["userId", "createdAt"])
    .index("by_user_status", ["userId", "status"])
    .index("by_product_created", ["productId", "createdAt"])
    .index("by_idempotency_key", ["idempotencyKey"])
    .index("by_external_order_id", ["externalOrderId"]),

  shoppingAgentRuns: defineTable({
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
  }).index("by_user_started", ["userId", "startedAt"]),
});
