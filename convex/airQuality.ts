import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, env, internalMutation, query } from "./_generated/server";
import { computeUserContext } from "./garminHelpers";

const WAQI_FEED_BASE = "https://api.waqi.info/feed";

interface WaqiResponse {
  status: "ok" | "error";
  data:
    | string
    | {
        aqi?: number | string;
        idx?: number;
        dominentpol?: string;
        city?: {
          name?: string;
          url?: string;
          geo?: [number | string, number | string];
        };
        iaqi?: Record<string, { v?: number }>;
        time?: {
          s?: string;
          iso?: string;
        };
        attributions?: Array<{
          name?: string;
          url?: string;
        }>;
      };
}

export function classifyAqi(aqi: number): {
  level: string;
  severity:
    | "good"
    | "moderate"
    | "sensitive"
    | "unhealthy"
    | "very_unhealthy"
    | "hazardous";
} {
  if (aqi <= 50) return { level: "Good", severity: "good" };
  if (aqi <= 100) return { level: "Moderate", severity: "moderate" };
  if (aqi <= 150)
    return { level: "Unhealthy for Sensitive Groups", severity: "sensitive" };
  if (aqi <= 200) return { level: "Unhealthy", severity: "unhealthy" };
  if (aqi <= 300)
    return { level: "Very Unhealthy", severity: "very_unhealthy" };
  return { level: "Hazardous", severity: "hazardous" };
}

export const saveAirQualityReading = internalMutation({
  args: {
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
    measuredAt: v.optional(v.string()),
    attributions: v.array(
      v.object({
        name: v.string(),
        url: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("airQualityReadings", {
      ...args,
      fetchedAt: Date.now(),
    });
  },
});

/**
 * Fetches live Air Quality data from https://aqicn.org/api (api.waqi.info/feed).
 * Requires a real AQICN_TOKEN configured in Convex environment variables.
 */
export const refreshAirQuality = action({
  args: {
    userId: v.string(),
    location: v.optional(v.string()),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    aqi: number;
    stationName: string;
  }> => {
    const token = env.AQICN_TOKEN?.trim();
    if (!token) {
      throw new ConvexError(
        "AQICN_TOKEN is not configured in Convex environment variables. Get a free token at https://aqicn.org/data-platform/token/ and run: npx convex env set AQICN_TOKEN '<your-token>'",
      );
    }

    let feedSegment: string;
    let requestedLocation: string;

    if (args.lat !== undefined && args.lng !== undefined) {
      const lat = Number(args.lat.toFixed(4));
      const lng = Number(args.lng.toFixed(4));
      feedSegment = `geo:${lat};${lng}`;
      requestedLocation = `${lat}, ${lng}`;
    } else {
      const cleaned = (args.location ?? "chiang-mai").trim() || "chiang-mai";
      feedSegment = encodeURIComponent(cleaned);
      requestedLocation = cleaned;
    }

    const url = `${WAQI_FEED_BASE}/${feedSegment}/?token=${encodeURIComponent(token)}`;
    const resp = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    if (!resp.ok) {
      throw new ConvexError(
        `AQICN API request failed with HTTP ${resp.status}.`,
      );
    }

    const json = (await resp.json()) as WaqiResponse;
    if (json.status !== "ok" || typeof json.data === "string" || !json.data) {
      const errMsg =
        typeof json.data === "string"
          ? json.data
          : "Unknown AQICN error response";
      throw new ConvexError(`AQICN API error: ${errMsg}`);
    }

    const data = json.data;
    const aqiNum = Number(data.aqi);
    if (!Number.isFinite(aqiNum)) {
      throw new ConvexError(
        "AQICN station returned a non-numeric AQI reading.",
      );
    }

    const iaqi = data.iaqi ?? {};
    const numVal = (key: string): number | undefined => {
      const vNum = iaqi[key]?.v;
      return typeof vNum === "number" && Number.isFinite(vNum)
        ? vNum
        : undefined;
    };

    const geoLat =
      data.city?.geo?.[0] !== undefined &&
      Number.isFinite(Number(data.city.geo[0]))
        ? Number(data.city.geo[0])
        : undefined;
    const geoLng =
      data.city?.geo?.[1] !== undefined &&
      Number.isFinite(Number(data.city.geo[1]))
        ? Number(data.city.geo[1])
        : undefined;

    const attributions = (data.attributions ?? [])
      .filter(
        (a): a is { name: string; url: string } =>
          typeof a.name === "string" &&
          a.name.length > 0 &&
          typeof a.url === "string" &&
          a.url.length > 0,
      )
      .map((a) => ({ name: a.name, url: a.url }));

    if (
      !attributions.some(
        (a) => a.url.includes("waqi.info") || a.url.includes("aqicn.org"),
      )
    ) {
      attributions.push({
        name: "World Air Quality Index Project",
        url: "https://aqicn.org/",
      });
    }

    const stationName = data.city?.name ?? requestedLocation;

    await ctx.runMutation(internal.airQuality.saveAirQualityReading, {
      userId: args.userId,
      requestedLocation,
      aqi: Math.round(aqiNum),
      dominantPollutant: data.dominentpol,
      stationIdx: data.idx,
      stationName,
      stationUrl: data.city?.url,
      geoLat,
      geoLng,
      pm25: numVal("pm25"),
      pm10: numVal("pm10"),
      o3: numVal("o3"),
      no2: numVal("no2"),
      co: numVal("co"),
      so2: numVal("so2"),
      temperatureC: numVal("t"),
      humidityPct: numVal("h"),
      measuredAt: data.time?.iso ?? data.time?.s,
      attributions,
    });

    return {
      aqi: Math.round(aqiNum),
      stationName,
    };
  },
});

export const getPersonalizedAdvisory = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const aqicnConfigured = Boolean(env.AQICN_TOKEN?.trim());

    const [
      reading,
      connection,
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
    ] = await Promise.all([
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

    if (!reading) {
      return {
        aqicnConfigured,
        reading: null,
        advisory: null,
      };
    }

    const baseClass = classifyAqi(reading.aqi);
    const threshold = userContext.recommendedAqiAlertThreshold;
    const exceedsPersonalThreshold = reading.aqi > threshold;

    let alertLevel: "clear" | "caution" | "warning" = "clear";
    let headline = "Air quality is within your personalized comfort range";
    const guidance: string[] = [];

    if (reading.aqi > Math.max(150, threshold + 50)) {
      alertLevel = "warning";
      headline = `High air-quality alert: AQI ${reading.aqi} exceeds your ${threshold} threshold`;
      guidance.push(
        "Avoid outdoor exercise and wear a well-fitted N95/KF94 mask if stepping outside.",
      );
      guidance.push("Keep windows closed and run indoor HEPA filtration.");
    } else if (exceedsPersonalThreshold) {
      alertLevel = "warning";
      headline = `Personalized alert: AQI ${reading.aqi} is above your Garmin-adjusted limit (${threshold})`;
      guidance.push(
        userContext.cardiopulmonarySensitivity === "high"
          ? "Your recent Garmin metrics show high cardiopulmonary strain — skip outdoor cardio today."
          : "Your Garmin recovery metrics suggest elevated sensitivity — limit prolonged outdoor exertion.",
      );
      guidance.push(
        "Consider an N95 mask for commutes and prioritize indoor recovery.",
      );
    } else if (reading.aqi > 50) {
      alertLevel = "caution";
      headline = `Moderate AQI (${reading.aqi}) — safe for light activity with your current recovery`;
      guidance.push(
        "Monitor symptoms if doing high-intensity outdoor workouts.",
      );
    } else {
      guidance.push(
        "Outdoor activity is safe based on both current AQI and your Garmin recovery baseline.",
      );
    }

    return {
      aqicnConfigured,
      reading,
      advisory: {
        aqiLevel: baseClass.level,
        aqiSeverity: baseClass.severity,
        alertLevel,
        personalThreshold: threshold,
        exceedsPersonalThreshold,
        headline,
        guidance,
        sensitivity: userContext.cardiopulmonarySensitivity,
        reasons: userContext.sensitivityReasons,
      },
    };
  },
});
