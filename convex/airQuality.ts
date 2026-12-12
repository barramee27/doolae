import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import {
  action,
  env,
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { computePm25Exposure, computeUserContext } from "./garminHelpers";
import { defaultUserProfile } from "./profile";

const WAQI_FEED_BASE = "https://api.waqi.info/feed";
const WAQI_SEARCH_BASE = "https://api.waqi.info/search/";

export interface WaqiForecastDay {
  day: string;
  avg: number;
  min: number;
  max: number;
}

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
        forecast?: {
          daily?: {
            pm25?: Array<{ day?: string; avg?: number; min?: number; max?: number }>;
            pm10?: Array<{ day?: string; avg?: number; min?: number; max?: number }>;
            o3?: Array<{ day?: string; avg?: number; min?: number; max?: number }>;
          };
        };
        attributions?: Array<{
          name?: string;
          url?: string;
        }>;
      };
}

interface WaqiSearchResponse {
  status: "ok" | "error";
  data:
    | string
    | Array<{
        uid?: number;
        aqi?: string | number;
        time?: { stime?: string };
        station?: {
          name?: string;
          geo?: [number, number];
          url?: string;
          country?: string;
        };
      }>;
}

export interface ParsedWaqiReading {
  requestedLocation: string;
  aqi: number;
  dominantPollutant?: string;
  stationIdx?: number;
  stationName: string;
  stationUrl?: string;
  geoLat?: number;
  geoLng?: number;
  pm25?: number;
  pm10?: number;
  o3?: number;
  no2?: number;
  co?: number;
  so2?: number;
  temperatureC?: number;
  humidityPct?: number;
  windMs?: number;
  pressureHpa?: number;
  measuredAt?: string;
  forecastPm25?: WaqiForecastDay[];
  forecastPm10?: WaqiForecastDay[];
  forecastO3?: WaqiForecastDay[];
  attributions: Array<{ name: string; url: string }>;
}

export interface WaqiStationSearchResult {
  uid: number;
  aqi: number | null;
  stationName: string;
  stationSlug: string;
  country?: string;
  measuredAt?: string;
  geo?: [number, number];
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

function parseForecastSeries(
  raw: Array<{ day?: string; avg?: number; min?: number; max?: number }> | undefined,
): WaqiForecastDay[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const nowMs = Date.now();
  const minMs = nowMs - 2 * 86_400_000;
  const maxMs = nowMs + 8 * 86_400_000;

  const valid: WaqiForecastDay[] = [];
  for (const item of raw) {
    if (
      typeof item.day === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.day) &&
      typeof item.avg === "number" &&
      Number.isFinite(item.avg) &&
      typeof item.min === "number" &&
      Number.isFinite(item.min) &&
      typeof item.max === "number" &&
      Number.isFinite(item.max)
    ) {
      const dayMs = Date.parse(`${item.day}T12:00:00Z`);
      if (Number.isFinite(dayMs) && dayMs >= minMs && dayMs <= maxMs) {
        valid.push({
          day: item.day,
          avg: Math.round(item.avg),
          min: Math.round(item.min),
          max: Math.round(item.max),
        });
      }
    }
  }
  return valid.length > 0 ? valid.slice(0, 7) : undefined;
}

function parseCoordinateLocation(
  raw: string,
): { lat: number; lng: number } | null {
  const trimmed = raw.trim();
  const geoMatch = trimmed.match(
    /^geo:(-?\d+(?:\.\d+)?)\s*;\s*(-?\d+(?:\.\d+)?)$/i,
  );
  const commaMatch = trimmed.match(
    /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/,
  );
  const match = geoMatch ?? commaMatch;
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return {
    lat: Number(lat.toFixed(4)),
    lng: Number(lng.toFixed(4)),
  };
}

function encodeWaqiFeedSegment(raw: string): string {
  const trimmed = raw.trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed) return "chiang-mai";
  if (trimmed.startsWith("@") || trimmed.startsWith("geo:")) {
    return trimmed;
  }
  return trimmed
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

/**
 * Shared server-side helper for fetching WAQI / AQICN live station data.
 * Used by both public actions and Gemini AI Agent tools.
 */
export async function fetchWaqiFeed(
  params: { location?: string; lat?: number; lng?: number },
  rawTokenInput?: string,
): Promise<ParsedWaqiReading> {
  const token = rawTokenInput?.trim();
  if (!token) {
    throw new ConvexError(
      "AQICN_TOKEN is not configured in Convex environment variables. Get a free token at https://aqicn.org/data-platform/token/ and run: npx convex env set AQICN_TOKEN '<your-token>'",
    );
  }

  let feedSegment: string;
  let requestedLocation: string;

  if (params.lat !== undefined && params.lng !== undefined) {
    const lat = Number(params.lat.toFixed(4));
    const lng = Number(params.lng.toFixed(4));
    feedSegment = `geo:${lat};${lng}`;
    requestedLocation = `${lat}, ${lng}`;
  } else {
    const cleaned = (params.location ?? "chiang-mai").trim() || "chiang-mai";
    const parsedCoords = parseCoordinateLocation(cleaned);
    if (parsedCoords) {
      feedSegment = `geo:${parsedCoords.lat};${parsedCoords.lng}`;
      requestedLocation = `${parsedCoords.lat}, ${parsedCoords.lng}`;
    } else {
      feedSegment = encodeWaqiFeedSegment(cleaned);
      requestedLocation = cleaned;
    }
  }

  const url = `${WAQI_FEED_BASE}/${feedSegment}/?token=${encodeURIComponent(token)}`;

  const resp = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!resp.ok) {
    throw new ConvexError(`AQICN API request failed with HTTP ${resp.status}.`);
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
    return typeof vNum === "number" && Number.isFinite(vNum) ? vNum : undefined;
  };

  const geoLat =
    data.city?.geo?.[0] !== undefined && Number.isFinite(Number(data.city.geo[0]))
      ? Number(data.city.geo[0])
      : undefined;
  const geoLng =
    data.city?.geo?.[1] !== undefined && Number.isFinite(Number(data.city.geo[1]))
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

  return {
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
    windMs: numVal("w"),
    pressureHpa: numVal("p"),
    measuredAt: data.time?.iso ?? data.time?.s,
    forecastPm25: parseForecastSeries(data.forecast?.daily?.pm25),
    forecastPm10: parseForecastSeries(data.forecast?.daily?.pm10),
    forecastO3: parseForecastSeries(data.forecast?.daily?.o3),
    attributions,
  };
}

export async function searchWaqiStations(
  keyword: string,
  rawTokenInput?: string,
): Promise<{ stations: WaqiStationSearchResult[] }> {
  const token = rawTokenInput?.trim();
  if (!token) {
    throw new ConvexError(
      "AQICN_TOKEN is not configured in Convex environment variables. Run: npx convex env set AQICN_TOKEN '<your-token>'",
    );
  }
  const normalized = keyword
    .trim()
    .replace(/^@?\d+$/, "")
    .replace(/^geo:.*$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const q = normalized || "chiang mai";

  const url = `${WAQI_SEARCH_BASE}?keyword=${encodeURIComponent(q)}&token=${encodeURIComponent(token)}`;
  const resp = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!resp.ok) {
    throw new Error(`AQICN station search failed with HTTP ${resp.status}`);
  }

  const json = (await resp.json()) as WaqiSearchResponse;
  if (json.status !== "ok" || !Array.isArray(json.data)) {
    throw new Error(
      typeof json.data === "string"
        ? `AQICN search error: ${json.data}`
        : "AQICN search returned invalid data.",
    );
  }

  const stations: WaqiStationSearchResult[] = [];
  for (const item of json.data) {
    if (typeof item.uid !== "number" || !item.station?.name) continue;
    const parsedAqi = Number(item.aqi);
    stations.push({
      uid: item.uid,
      aqi: Number.isFinite(parsedAqi) ? Math.round(parsedAqi) : null,
      stationName: item.station.name,
      stationSlug: item.station.url || `@${item.uid}`,
      country: item.station.country,
      measuredAt: item.time?.stime,
      geo: item.station.geo,
    });
  }

  // Sort active stations with live numeric AQI ahead of offline "-" stations
  stations.sort((a, b) => {
    if (a.aqi !== null && b.aqi === null) return -1;
    if (a.aqi === null && b.aqi !== null) return 1;
    return 0;
  });

  return { stations: stations.slice(0, 10) };
}

const forecastDayValidator = v.object({
  day: v.string(),
  avg: v.number(),
  min: v.number(),
  max: v.number(),
});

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
    windMs: v.optional(v.number()),
    pressureHpa: v.optional(v.number()),
    measuredAt: v.optional(v.string()),
    forecastPm25: v.optional(v.array(forecastDayValidator)),
    forecastPm10: v.optional(v.array(forecastDayValidator)),
    forecastO3: v.optional(v.array(forecastDayValidator)),
    attributions: v.array(
      v.object({
        name: v.string(),
        url: v.string(),
      }),
    ),
    source: v.optional(v.union(v.literal("user"), v.literal("cron"))),
    lastUserActivityAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const source = args.source ?? "user";
    const { lastUserActivityAt, ...readingArgs } = args;
    await ctx.db.insert("airQualityReadings", {
      ...readingArgs,
      source,
      fetchedAt: now,
    });

    const existingTarget = await ctx.db
      .query("aqiRefreshTargets")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();

    if (source === "cron") {
      if (existingTarget) {
        await ctx.db.patch(existingTarget._id, {
          location: args.requestedLocation,
          lastFetchedAt: now,
        });
      } else {
        let activityAt = lastUserActivityAt;
        if (activityAt === undefined) {
          let checked = 0;
          for await (const reading of ctx.db
            .query("airQualityReadings")
            .withIndex("by_user_fetched", (q) => q.eq("userId", args.userId))
            .order("desc")) {
            checked += 1;
            if (checked > 50) break;
            if (reading.source !== "cron") {
              activityAt = reading.fetchedAt;
              break;
            }
          }
        }
        if (activityAt !== undefined) {
          await ctx.db.insert("aqiRefreshTargets", {
            userId: args.userId,
            location: args.requestedLocation,
            lastUserActivityAt: activityAt,
            lastFetchedAt: now,
          });
        }
      }
    } else if (existingTarget) {
      await ctx.db.patch(existingTarget._id, {
        location: args.requestedLocation,
        lastUserActivityAt: now,
        lastFetchedAt: now,
      });
    } else {
      await ctx.db.insert("aqiRefreshTargets", {
        userId: args.userId,
        location: args.requestedLocation,
        lastUserActivityAt: now,
        lastFetchedAt: now,
      });
    }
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
    const parsed = await fetchWaqiFeed(
      { location: args.location, lat: args.lat, lng: args.lng },
      env.AQICN_TOKEN,
    );

    await ctx.runMutation(internal.airQuality.saveAirQualityReading, {
      userId: args.userId,
      ...parsed,
    });

    return {
      aqi: parsed.aqi,
      stationName: parsed.stationName,
    };
  },
});

export const searchStations = action({
  args: {
    keyword: v.string(),
  },
  handler: async (
    _ctx,
    { keyword },
  ): Promise<{
    stations: WaqiStationSearchResult[];
  }> => {
    return await searchWaqiStations(keyword, env.AQICN_TOKEN);
  },
});

export const getActiveUsersForAqiRefresh = internalQuery({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const activeTargets = await ctx.db
      .query("aqiRefreshTargets")
      .withIndex("by_last_activity", (q) => q.gte("lastUserActivityAt", cutoff))
      .order("desc")
      .take(100);

    const candidates: Array<{
      userId: string;
      location: string;
      lastFetchedAt: number;
      lastUserActivityAt: number;
    }> = [];
    const seen = new Set<string>();

    for (const target of activeTargets) {
      seen.add(target.userId);
      candidates.push({
        userId: target.userId,
        location: target.location,
        lastFetchedAt: target.lastFetchedAt,
        lastUserActivityAt: target.lastUserActivityAt,
      });
    }

    // Fallback for pre-existing airQualityReadings created before aqiRefreshTargets existed
    const legacyByUser = new Map<
      string,
      { location: string; lastFetchedAt: number; lastUserActivityAt?: number }
    >();
    let scanned = 0;
    for await (const r of ctx.db
      .query("airQualityReadings")
      .withIndex("by_fetched", (q) => q.gte("fetchedAt", cutoff))
      .order("desc")) {
      scanned += 1;
      if (scanned > 500) break;
      if (seen.has(r.userId)) continue;
      const entry = legacyByUser.get(r.userId);
      const isUserRead = r.source !== "cron";
      if (!entry) {
        legacyByUser.set(r.userId, {
          location: r.requestedLocation,
          lastFetchedAt: r.fetchedAt,
          lastUserActivityAt: isUserRead ? r.fetchedAt : undefined,
        });
      } else if (isUserRead && entry.lastUserActivityAt === undefined) {
        entry.lastUserActivityAt = r.fetchedAt;
      }
    }
    for (const [userId, info] of legacyByUser.entries()) {
      if (info.lastUserActivityAt !== undefined) {
        candidates.push({
          userId,
          location: info.location,
          lastFetchedAt: info.lastFetchedAt,
          lastUserActivityAt: info.lastUserActivityAt,
        });
      }
    }

    candidates.sort((a, b) => a.lastFetchedAt - b.lastFetchedAt);

    return candidates
      .slice(0, 15)
      .map(({ userId, location, lastUserActivityAt }) => ({
        userId,
        location,
        lastUserActivityAt,
      }));
  },
});

export const refreshActiveUsersAqi = internalAction({
  args: {},
  handler: async (ctx): Promise<{ refreshed: number; failed: number }> => {
    const token = env.AQICN_TOKEN?.trim();
    if (!token) {
      return { refreshed: 0, failed: 0 };
    }
    const targets = await ctx.runQuery(
      internal.airQuality.getActiveUsersForAqiRefresh,
      {},
    );
    let refreshed = 0;
    let failed = 0;
    for (const target of targets) {
      try {
        const parsed = await fetchWaqiFeed(
          { location: target.location },
          token,
        );
        await ctx.runMutation(internal.airQuality.saveAirQualityReading, {
          userId: target.userId,
          ...parsed,
          source: "cron",
          lastUserActivityAt: target.lastUserActivityAt,
        });
        refreshed += 1;
      } catch {
        failed += 1;
      }
    }
    return { refreshed, failed };
  },
});

export const getPersonalizedAdvisory = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const aqicnConfigured = Boolean(env.AQICN_TOKEN?.trim());

    const [
      readings,
      connection,
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
      profileDoc,
      recentSymptoms,
    ] = await Promise.all([
      ctx.db
        .query("airQualityReadings")
        .withIndex("by_user_fetched", (q) => q.eq("userId", userId))
        .order("desc")
        .take(12),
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

    const profile = profileDoc ?? defaultUserProfile(userId);
    const reading = readings[0] ?? null;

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

    if (!reading) {
      return {
        aqicnConfigured,
        reading: null,
        history: [],
        advisory: null,
        exposure: null,
        profile,
        userContext,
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
      guidance.push(
        profile.hasAirPurifier
          ? "Keep windows closed and run your HEPA air purifier on Medium/Turbo."
          : "Keep windows closed and seek filtered indoor spaces during peak haze.",
      );
    } else if (exceedsPersonalThreshold) {
      alertLevel = "warning";
      headline = `Personalized alert: AQI ${reading.aqi} is above your adjusted limit (${threshold})`;
      guidance.push(
        userContext.cardiopulmonarySensitivity === "high"
          ? "Your recent physiology/profile signals high cardiopulmonary sensitivity — skip intense outdoor cardio today."
          : "Your current sensitivity profile suggests limiting prolonged outdoor exertion.",
      );
      guidance.push(
        profile.preferredMask !== "none"
          ? `Wear your ${profile.preferredMask.toUpperCase()} mask for outdoor commutes and prioritize indoor recovery.`
          : "Consider wearing an N95/KF94 mask for outdoor commutes today.",
      );
    } else if (reading.aqi > 50) {
      alertLevel = "caution";
      headline = `Moderate AQI (${reading.aqi}) — safe for light activity with your current recovery`;
      guidance.push(
        profile.activityProfile === "runner" ||
          profile.activityProfile === "cyclist"
          ? "Fine for easy/moderate outdoor sessions; shift intervals indoors if haze thickens."
          : "Monitor symptoms if doing prolonged outdoor activity.",
      );
    } else {
      guidance.push(
        "Outdoor activity is safe based on both current AQI and your physiological recovery baseline.",
      );
    }

    const latestDaily = dailies[0];
    const garminActiveMins =
      latestDaily?.activeTimeInSeconds !== undefined
        ? Math.round(latestDaily.activeTimeInSeconds / 60)
        : undefined;
    const outdoorMinutes = garminActiveMins
      ? Math.max(15, Math.min(240, Math.round((garminActiveMins + profile.outdoorMinutesPerDay) / 2)))
      : profile.outdoorMinutesPerDay;

    const exposure = computePm25Exposure({
      pm25Aqi: reading.pm25 ?? reading.aqi,
      outdoorMinutes,
      hasAirPurifier: profile.hasAirPurifier,
      maskType: profile.preferredMask,
      isActiveExercise:
        profile.activityProfile === "runner" ||
        profile.activityProfile === "cyclist",
    });

    return {
      aqicnConfigured,
      reading,
      history: readings.map((r) => ({
        aqi: r.aqi,
        pm25: r.pm25,
        stationName: r.stationName,
        fetchedAt: r.fetchedAt,
      })),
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
      exposure,
      profile,
      userContext,
    };
  },
});
