import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import {
  env,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import {
  buildGarminEndpointUrls,
  computeUserContext,
  getSiteUrl,
  resolveGarminCredentials,
} from "./garminHelpers";

const dataSourceValidator = v.union(v.literal("garmin"), v.literal("demo"));

export const getIntegrationConfig = query({
  args: {},
  handler: async () => {
    const creds = resolveGarminCredentials(env);
    const siteUrl = getSiteUrl();
    const urls = buildGarminEndpointUrls(siteUrl);
    return {
      mode: creds.isLive ? ("live" as const) : ("demo" as const),
      oauthConfigured: creds.isLive,
      webhookTokenRequired: Boolean(creds.webhookToken),
      aqicnConfigured: Boolean(env.AQICN_TOKEN?.trim()),
      geminiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
      geminiModel: env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
      siteUrl,
      ...urls,
    };
  },
});

export const getGarminDashboard = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const connection = await ctx.db
      .query("garminConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();

    const [
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
      events,
      profile,
      recentSymptoms,
    ] = await Promise.all([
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
      ctx.db
        .query("garminWebhookEvents")
        .withIndex("by_user_received", (q) => q.eq("userId", userId))
        .order("desc")
        .take(15),
      ctx.db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("symptomLogs")
        .withIndex("by_user_logged", (q) => q.eq("userId", userId))
        .order("desc")
        .take(5),
    ]);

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
      profile,
      recentSymptoms,
    });

    return {
      connection,
      latest: {
        daily: dailies[0] ?? null,
        hrv: hrvs[0] ?? null,
        stress: stresses[0] ?? null,
        pulseOx: pulseOxes[0] ?? null,
        respiration: respirations[0] ?? null,
        sleep: sleeps[0] ?? null,
      },
      history: {
        dailies,
        hrvs,
        stresses,
        pulseOxes,
        respirations,
        sleeps,
      },
      webhookEvents: events,
      userContext,
    };
  },
});

export const getUserContext = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const connection = await ctx.db
      .query("garminConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();

    const [
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
      profile,
      recentSymptoms,
    ] = await Promise.all([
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
      ctx.db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("symptomLogs")
        .withIndex("by_user_logged", (q) => q.eq("userId", userId))
        .order("desc")
        .take(5),
    ]);

    return computeUserContext({
      connected: connection?.status === "connected",
      mode: connection?.mode ?? null,
      lastUpdatedAt: connection?.lastSyncAt ?? connection?.updatedAt ?? null,
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
      profile,
      recentSymptoms,
    });
  },
});

// ---- Server-only internal queries & mutations ----

export const createOAuthState = internalMutation({
  args: {
    state: v.string(),
    userId: v.string(),
    codeVerifier: v.string(),
    returnTo: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("garminOAuthStates", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

export const consumeOAuthState = internalMutation({
  args: { state: v.string() },
  handler: async (ctx, { state }) => {
    const doc = await ctx.db
      .query("garminOAuthStates")
      .withIndex("by_state", (q) => q.eq("state", state))
      .unique();
    if (!doc) {
      return null;
    }
    await ctx.db.delete(doc._id);
    if (doc.expiresAt < Date.now()) {
      return null;
    }
    return {
      userId: doc.userId,
      codeVerifier: doc.codeVerifier,
      returnTo: doc.returnTo,
    };
  },
});

export const cleanupExpiredOAuthStates = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const expired = await ctx.db
      .query("garminOAuthStates")
      .withIndex("by_expires_at", (q) => q.lt("expiresAt", now))
      .take(100);
    for (const row of expired) {
      await ctx.db.delete(row._id);
    }
    return { deleted: expired.length };
  },
});

export const saveTokensAndConnection = internalMutation({
  args: {
    userId: v.string(),
    garminUserId: v.string(),
    accessToken: v.string(),
    refreshToken: v.string(),
    tokenType: v.string(),
    scope: v.optional(v.string()),
    expiresAt: v.number(),
    refreshTokenExpiresAt: v.optional(v.number()),
    permissions: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    const existingToken = await ctx.db
      .query("garminTokens")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();

    const tokenDoc = {
      userId: args.userId,
      garminUserId: args.garminUserId,
      accessToken: args.accessToken,
      refreshToken: args.refreshToken,
      tokenType: args.tokenType,
      scope: args.scope,
      expiresAt: args.expiresAt,
      refreshTokenExpiresAt: args.refreshTokenExpiresAt,
      updatedAt: now,
    };

    if (existingToken) {
      await ctx.db.patch(existingToken._id, tokenDoc);
    } else {
      await ctx.db.insert("garminTokens", tokenDoc);
    }

    const existingConn = await ctx.db
      .query("garminConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();

    const connDoc = {
      userId: args.userId,
      garminUserId: args.garminUserId,
      status: "connected" as const,
      mode: "live" as const,
      permissions: args.permissions,
      connectedAt: existingConn?.connectedAt ?? now,
      updatedAt: now,
    };

    if (existingConn) {
      await ctx.db.patch(existingConn._id, connDoc);
    } else {
      await ctx.db.insert("garminConnections", connDoc);
    }
  },
});

export const upsertDemoConnection = internalMutation({
  args: {
    userId: v.string(),
    garminUserId: v.string(),
    deviceName: v.string(),
  },
  handler: async (ctx, { userId, garminUserId, deviceName }) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("garminConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();

    const doc = {
      userId,
      garminUserId,
      status: "connected" as const,
      mode: "demo" as const,
      deviceName,
      permissions: ["HEALTH_EXPORT", "ACTIVITY_EXPORT"],
      connectedAt: existing?.connectedAt ?? now,
      updatedAt: now,
    };

    if (existing) {
      await ctx.db.patch(existing._id, doc);
    } else {
      await ctx.db.insert("garminConnections", doc);
    }
    return { garminUserId };
  },
});

export const getConnectionForUser = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    return await ctx.db
      .query("garminConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
  },
});

export const getTokensForUser = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    return await ctx.db
      .query("garminTokens")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
  },
});

export const getTokensByGarminUserId = internalQuery({
  args: { garminUserId: v.string() },
  handler: async (ctx, { garminUserId }) => {
    return await ctx.db
      .query("garminTokens")
      .withIndex("by_garmin_user", (q) => q.eq("garminUserId", garminUserId))
      .take(10);
  },
});

export const getExpiringTokens = internalQuery({
  args: { thresholdMs: v.number() },
  handler: async (ctx, { thresholdMs }) => {
    return await ctx.db
      .query("garminTokens")
      .withIndex("by_expires_at", (q) => q.lt("expiresAt", thresholdMs))
      .take(50);
  },
});

export const updateRefreshedTokens = internalMutation({
  args: {
    userId: v.string(),
    accessToken: v.string(),
    refreshToken: v.string(),
    tokenType: v.string(),
    scope: v.optional(v.string()),
    expiresAt: v.number(),
    refreshTokenExpiresAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("garminTokens")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();
    if (!existing) return;
    await ctx.db.patch(existing._id, {
      accessToken: args.accessToken,
      refreshToken: args.refreshToken,
      tokenType: args.tokenType,
      scope: args.scope ?? existing.scope,
      expiresAt: args.expiresAt,
      refreshTokenExpiresAt:
        args.refreshTokenExpiresAt ?? existing.refreshTokenExpiresAt,
      updatedAt: Date.now(),
    });
  },
});

export const markConnectionNeedsReauth = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const conn = await ctx.db
      .query("garminConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    if (conn) {
      await ctx.db.patch(conn._id, {
        status: "needs_reauth",
        updatedAt: Date.now(),
      });
    }
  },
});

export const disconnectUserConnection = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const now = Date.now();
    const token = await ctx.db
      .query("garminTokens")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    if (token) {
      await ctx.db.delete(token._id);
    }
    const conn = await ctx.db
      .query("garminConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    if (conn) {
      await ctx.db.patch(conn._id, {
        status: "disconnected",
        updatedAt: now,
      });
    }
  },
});

export const handleDeregistrationByGarminUserId = internalMutation({
  args: {
    garminUserId: v.string(),
    source: dataSourceValidator,
  },
  handler: async (ctx, { garminUserId, source }) => {
    const now = Date.now();
    const tokens = await ctx.db
      .query("garminTokens")
      .withIndex("by_garmin_user", (q) => q.eq("garminUserId", garminUserId))
      .take(20);
    for (const tok of tokens) {
      await ctx.db.delete(tok._id);
    }

    const connections = await ctx.db
      .query("garminConnections")
      .withIndex("by_garmin_user", (q) => q.eq("garminUserId", garminUserId))
      .take(20);

    for (const conn of connections) {
      await ctx.db.patch(conn._id, {
        status: "deregistered",
        lastWebhookAt: now,
        updatedAt: now,
      });
      await ctx.db.insert("garminWebhookEvents", {
        userId: conn.userId,
        garminUserId,
        deliveryType: "deregistration",
        summaryType: "deregistrations",
        itemCount: 1,
        source,
        status: "ingested",
        detail: "User deregistered via Garmin webhook; tokens deleted.",
        receivedAt: now,
      });
    }

    return { affectedUsers: connections.length };
  },
});

export const updatePermissionsByGarminUserId = internalMutation({
  args: {
    garminUserId: v.string(),
    permissions: v.array(v.string()),
    source: dataSourceValidator,
  },
  handler: async (ctx, { garminUserId, permissions, source }) => {
    const now = Date.now();
    const connections = await ctx.db
      .query("garminConnections")
      .withIndex("by_garmin_user", (q) => q.eq("garminUserId", garminUserId))
      .take(20);

    for (const conn of connections) {
      await ctx.db.patch(conn._id, {
        permissions,
        lastWebhookAt: now,
        updatedAt: now,
      });
      await ctx.db.insert("garminWebhookEvents", {
        userId: conn.userId,
        garminUserId,
        deliveryType: "permissions",
        summaryType: "userPermissionsChange",
        itemCount: permissions.length,
        source,
        status: "ingested",
        detail: `Updated permissions: ${permissions.join(", ") || "none"}`,
        receivedAt: now,
      });
    }

    return { affectedUsers: connections.length };
  },
});

export const logWebhookEvent = internalMutation({
  args: {
    userId: v.optional(v.string()),
    garminUserId: v.optional(v.string()),
    deliveryType: v.union(
      v.literal("push"),
      v.literal("ping"),
      v.literal("deregistration"),
      v.literal("permissions"),
    ),
    summaryType: v.string(),
    itemCount: v.number(),
    source: dataSourceValidator,
    status: v.union(
      v.literal("ingested"),
      v.literal("queued"),
      v.literal("ignored"),
      v.literal("error"),
    ),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let resolvedUserId = args.userId;
    if (!resolvedUserId && args.garminUserId) {
      const conn = await ctx.db
        .query("garminConnections")
        .withIndex("by_garmin_user", (q) =>
          q.eq("garminUserId", args.garminUserId!),
        )
        .first();
      resolvedUserId = conn?.userId;
    }

    await ctx.db.insert("garminWebhookEvents", {
      ...args,
      userId: resolvedUserId,
      receivedAt: Date.now(),
    });
  },
});

const dailyItemValidator = v.object({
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
});

const hrvItemValidator = v.object({
  garminUserId: v.string(),
  summaryId: v.string(),
  calendarDate: v.string(),
  startTimeInSeconds: v.optional(v.number()),
  lastNightAvgMs: v.optional(v.number()),
  lastNight5MinHighMs: v.optional(v.number()),
  readingCount: v.optional(v.number()),
});

const stressItemValidator = v.object({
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
});

const pulseOxItemValidator = v.object({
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
});

const respirationItemValidator = v.object({
  garminUserId: v.string(),
  summaryId: v.string(),
  calendarDate: v.string(),
  startTimeInSeconds: v.optional(v.number()),
  averageBreathsPerMin: v.optional(v.number()),
  minBreathsPerMin: v.optional(v.number()),
  maxBreathsPerMin: v.optional(v.number()),
  latestBreathsPerMin: v.optional(v.number()),
  sampleCount: v.optional(v.number()),
});

const sleepItemValidator = v.object({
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
});

export const ingestParsedSummaryBatch = internalMutation({
  args: {
    source: dataSourceValidator,
    deliveryType: v.union(v.literal("push"), v.literal("ping")),
    dailies: v.array(dailyItemValidator),
    hrvs: v.array(hrvItemValidator),
    stresses: v.array(stressItemValidator),
    pulseOxes: v.array(pulseOxItemValidator),
    respirations: v.array(respirationItemValidator),
    sleeps: v.array(sleepItemValidator),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const garminUserCache = new Map<string, Array<string>>();
    const touchedConnectionIds = new Set<Id<"garminConnections">>();
    const countsByUserAndType = new Map<
      string,
      { userId: string; garminUserId: string; summaryType: string; count: number }
    >();

    async function resolveUsers(garminUserId: string): Promise<string[]> {
      const cached = garminUserCache.get(garminUserId);
      if (cached) return cached;
      const conns = await ctx.db
        .query("garminConnections")
        .withIndex("by_garmin_user", (q) => q.eq("garminUserId", garminUserId))
        .take(10);
      const activeUserIds: string[] = [];
      for (const conn of conns) {
        if (conn.status === "connected") {
          activeUserIds.push(conn.userId);
          touchedConnectionIds.add(conn._id);
        }
      }
      garminUserCache.set(garminUserId, activeUserIds);
      return activeUserIds;
    }

    function trackCount(
      userId: string,
      garminUserId: string,
      summaryType: string,
    ) {
      const key = `${userId}:${summaryType}`;
      const existing = countsByUserAndType.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        countsByUserAndType.set(key, {
          userId,
          garminUserId,
          summaryType,
          count: 1,
        });
      }
    }

    let totalIngested = 0;

    for (const item of args.dailies) {
      const userIds = await resolveUsers(item.garminUserId);
      for (const userId of userIds) {
        const existing = await ctx.db
          .query("garminDailies")
          .withIndex("by_user_date", (q) =>
            q.eq("userId", userId).eq("calendarDate", item.calendarDate),
          )
          .first();
        const doc = {
          ...item,
          userId,
          source: args.source,
          ingestedAt: now,
        };
        if (existing) {
          await ctx.db.patch(existing._id, doc);
        } else {
          await ctx.db.insert("garminDailies", doc);
        }
        trackCount(userId, item.garminUserId, "dailies");
        totalIngested += 1;
      }
    }

    for (const item of args.hrvs) {
      const userIds = await resolveUsers(item.garminUserId);
      for (const userId of userIds) {
        const existing = await ctx.db
          .query("garminHrv")
          .withIndex("by_user_date", (q) =>
            q.eq("userId", userId).eq("calendarDate", item.calendarDate),
          )
          .first();
        const doc = {
          ...item,
          userId,
          source: args.source,
          ingestedAt: now,
        };
        if (existing) {
          await ctx.db.patch(existing._id, doc);
        } else {
          await ctx.db.insert("garminHrv", doc);
        }
        trackCount(userId, item.garminUserId, "hrv");
        totalIngested += 1;
      }
    }

    for (const item of args.stresses) {
      const userIds = await resolveUsers(item.garminUserId);
      for (const userId of userIds) {
        const existing = await ctx.db
          .query("garminStress")
          .withIndex("by_user_date", (q) =>
            q.eq("userId", userId).eq("calendarDate", item.calendarDate),
          )
          .first();
        const doc = {
          ...item,
          userId,
          source: args.source,
          ingestedAt: now,
        };
        if (existing) {
          await ctx.db.patch(existing._id, doc);
        } else {
          await ctx.db.insert("garminStress", doc);
        }
        trackCount(userId, item.garminUserId, "stressDetails");
        totalIngested += 1;
      }
    }

    for (const item of args.pulseOxes) {
      const userIds = await resolveUsers(item.garminUserId);
      for (const userId of userIds) {
        const existing = await ctx.db
          .query("garminPulseOx")
          .withIndex("by_user_date", (q) =>
            q.eq("userId", userId).eq("calendarDate", item.calendarDate),
          )
          .first();
        const doc = {
          ...item,
          userId,
          source: args.source,
          ingestedAt: now,
        };
        if (existing) {
          await ctx.db.patch(existing._id, doc);
        } else {
          await ctx.db.insert("garminPulseOx", doc);
        }
        trackCount(userId, item.garminUserId, "pulseOx");
        totalIngested += 1;
      }
    }

    for (const item of args.respirations) {
      const userIds = await resolveUsers(item.garminUserId);
      for (const userId of userIds) {
        const existing = await ctx.db
          .query("garminRespiration")
          .withIndex("by_user_date", (q) =>
            q.eq("userId", userId).eq("calendarDate", item.calendarDate),
          )
          .first();
        const doc = {
          ...item,
          userId,
          source: args.source,
          ingestedAt: now,
        };
        if (existing) {
          await ctx.db.patch(existing._id, doc);
        } else {
          await ctx.db.insert("garminRespiration", doc);
        }
        trackCount(userId, item.garminUserId, "respiration");
        totalIngested += 1;
      }
    }

    for (const item of args.sleeps) {
      const userIds = await resolveUsers(item.garminUserId);
      for (const userId of userIds) {
        const existing = await ctx.db
          .query("garminSleeps")
          .withIndex("by_user_date", (q) =>
            q.eq("userId", userId).eq("calendarDate", item.calendarDate),
          )
          .first();
        const doc = {
          ...item,
          userId,
          source: args.source,
          ingestedAt: now,
        };
        if (existing) {
          await ctx.db.patch(existing._id, doc);
        } else {
          await ctx.db.insert("garminSleeps", doc);
        }
        trackCount(userId, item.garminUserId, "sleeps");
        totalIngested += 1;
      }
    }

    for (const connId of touchedConnectionIds) {
      const conn = await ctx.db.get(connId);
      if (conn) {
        await ctx.db.patch(connId, {
          lastSyncAt: now,
          lastWebhookAt: now,
          updatedAt: now,
        });
      }
    }

    for (const entry of countsByUserAndType.values()) {
      await ctx.db.insert("garminWebhookEvents", {
        userId: entry.userId,
        garminUserId: entry.garminUserId,
        deliveryType: args.deliveryType,
        summaryType: entry.summaryType,
        itemCount: entry.count,
        source: args.source,
        status: "ingested",
        detail: `Upserted ${entry.count} ${entry.summaryType} summary record(s)`,
        receivedAt: now,
      });
    }

    return { totalIngested };
  },
});
