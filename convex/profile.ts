import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";

const languageValidator = v.union(
  v.literal("auto"),
  v.literal("en"),
  v.literal("th"),
);

const activityProfileValidator = v.union(
  v.literal("runner"),
  v.literal("cyclist"),
  v.literal("commuter"),
  v.literal("indoor_focused"),
  v.literal("general"),
);

const maskValidator = v.union(
  v.literal("n95"),
  v.literal("kf94"),
  v.literal("surgical"),
  v.literal("none"),
);

const severityValidator = v.union(
  v.literal("none"),
  v.literal("mild"),
  v.literal("moderate"),
  v.literal("severe"),
);

export function defaultUserProfile(userId: string) {
  return {
    userId,
    displayName: undefined as string | undefined,
    preferredLocation: "chiang-mai",
    preferredLanguage: "auto" as const,
    conditions: [] as string[],
    activityProfile: "runner" as const,
    hasAirPurifier: true,
    preferredMask: "n95" as const,
    outdoorMinutesPerDay: 60,
    customAqiCeiling: undefined as number | undefined,
    updatedAt: 0,
  };
}

export const getProfileAndSymptoms = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const [profileDoc, symptoms] = await Promise.all([
      ctx.db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("symptomLogs")
        .withIndex("by_user_logged", (q) => q.eq("userId", userId))
        .order("desc")
        .take(15),
    ]);

    return {
      profile: profileDoc ?? defaultUserProfile(userId),
      hasSavedProfile: Boolean(profileDoc),
      symptoms,
    };
  },
});

const upsertProfileArgs = {
  userId: v.string(),
  displayName: v.optional(v.string()),
  preferredLocation: v.optional(v.string()),
  preferredLanguage: v.optional(languageValidator),
  conditions: v.optional(v.array(v.string())),
  activityProfile: v.optional(activityProfileValidator),
  hasAirPurifier: v.optional(v.boolean()),
  preferredMask: v.optional(maskValidator),
  outdoorMinutesPerDay: v.optional(v.number()),
  customAqiCeiling: v.optional(v.union(v.number(), v.null())),
};

async function applyUpsertProfile(
  ctx: {
    db: {
      query: (table: "userProfiles") => any;
      patch: (id: any, doc: any) => Promise<void>;
      insert: (table: "userProfiles", doc: any) => Promise<any>;
    };
  },
  args: {
    userId: string;
    displayName?: string;
    preferredLocation?: string;
    preferredLanguage?: "auto" | "en" | "th";
    conditions?: string[];
    activityProfile?: "runner" | "cyclist" | "commuter" | "indoor_focused" | "general";
    hasAirPurifier?: boolean;
    preferredMask?: "n95" | "kf94" | "surgical" | "none";
    outdoorMinutesPerDay?: number;
    customAqiCeiling?: number | null;
  },
) {
  const now = Date.now();
  const existing = await ctx.db
    .query("userProfiles")
    .withIndex("by_user", (q: any) => q.eq("userId", args.userId))
    .unique();

  const base = existing ?? defaultUserProfile(args.userId);
  const customAqiCeiling =
    args.customAqiCeiling === null
      ? undefined
      : args.customAqiCeiling !== undefined
        ? Math.max(25, Math.min(200, Math.round(args.customAqiCeiling)))
        : base.customAqiCeiling;

  const outdoorMinutesPerDay =
    args.outdoorMinutesPerDay !== undefined
      ? Math.max(0, Math.min(720, Math.round(args.outdoorMinutesPerDay)))
      : base.outdoorMinutesPerDay;

  const nextDoc = {
    userId: args.userId,
    displayName:
      args.displayName !== undefined
        ? args.displayName.trim() || undefined
        : base.displayName,
    preferredLocation:
      args.preferredLocation !== undefined
        ? args.preferredLocation.trim() || "chiang-mai"
        : base.preferredLocation,
    preferredLanguage: args.preferredLanguage ?? base.preferredLanguage,
    conditions:
      args.conditions !== undefined
        ? Array.from(new Set(args.conditions.map((c) => c.trim().toLowerCase()).filter(Boolean)))
        : base.conditions,
    activityProfile: args.activityProfile ?? base.activityProfile,
    hasAirPurifier: args.hasAirPurifier ?? base.hasAirPurifier,
    preferredMask: args.preferredMask ?? base.preferredMask,
    outdoorMinutesPerDay,
    customAqiCeiling,
    updatedAt: now,
  };

  if (existing) {
    await ctx.db.patch(existing._id, nextDoc);
  } else {
    await ctx.db.insert("userProfiles", nextDoc);
  }

  return nextDoc;
}

export const upsertProfile = mutation({
  args: upsertProfileArgs,
  handler: async (ctx, args) => {
    return await applyUpsertProfile(ctx, args);
  },
});

export const upsertProfileInternal = internalMutation({
  args: upsertProfileArgs,
  handler: async (ctx, args) => {
    return await applyUpsertProfile(ctx, args);
  },
});

const logSymptomArgs = {
  userId: v.string(),
  symptoms: v.array(v.string()),
  severity: severityValidator,
  note: v.optional(v.string()),
};

async function applyLogSymptom(
  ctx: any,
  args: {
    userId: string;
    symptoms: string[];
    severity: "none" | "mild" | "moderate" | "severe";
    note?: string;
  },
) {
  const [latestAqi, latestHrv, latestPulseOx] = await Promise.all([
    ctx.db
      .query("airQualityReadings")
      .withIndex("by_user_fetched", (q: any) => q.eq("userId", args.userId))
      .order("desc")
      .first(),
    ctx.db
      .query("garminHrv")
      .withIndex("by_user_date", (q: any) => q.eq("userId", args.userId))
      .order("desc")
      .first(),
    ctx.db
      .query("garminPulseOx")
      .withIndex("by_user_date", (q: any) => q.eq("userId", args.userId))
      .order("desc")
      .first(),
  ]);

  const cleanedSymptoms = Array.from(
    new Set(args.symptoms.map((s) => s.trim().toLowerCase()).filter(Boolean)),
  );
  if (cleanedSymptoms.length === 0) {
    cleanedSymptoms.push("feeling_great");
  }

  const doc = {
    userId: args.userId,
    symptoms: cleanedSymptoms,
    severity: args.severity,
    note: args.note?.trim() || undefined,
    aqiAtTime: latestAqi?.aqi,
    stationAtTime: latestAqi?.stationName,
    hrvAtTime: latestHrv?.lastNightAvgMs,
    spo2AtTime: latestPulseOx?.averageSpo2 ?? latestPulseOx?.latestSpo2,
    loggedAt: Date.now(),
  };

  const id = await ctx.db.insert("symptomLogs", doc);
  return { _id: id, ...doc };
}

export const logSymptom = mutation({
  args: logSymptomArgs,
  handler: async (ctx, args) => {
    return await applyLogSymptom(ctx, args);
  },
});

export const logSymptomInternal = internalMutation({
  args: logSymptomArgs,
  handler: async (ctx, args) => {
    return await applyLogSymptom(ctx, args);
  },
});

export const deleteSymptom = mutation({
  args: {
    userId: v.string(),
    symptomId: v.id("symptomLogs"),
  },
  handler: async (ctx, { userId, symptomId }) => {
    const row = await ctx.db.get(symptomId);
    if (!row || row.userId !== userId) {
      return { deleted: false };
    }
    await ctx.db.delete(symptomId);
    return { deleted: true };
  },
});
