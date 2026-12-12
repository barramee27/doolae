// Pure Garmin OAuth 2.0 PKCE, Health API payload parsing, user context, and demo generator helpers.
// Uses only Web standard APIs (Web Crypto, TextEncoder, URL) so it runs in the default Convex runtime.

export const GARMIN_AUTHORIZE_URL = "https://connect.garmin.com/oauth2Confirm";
export const GARMIN_TOKEN_URL =
  "https://diauth.garmin.com/di-oauth2-service/oauth/token";
export const GARMIN_WELLNESS_API_BASE =
  "https://apis.garmin.com/wellness-api/rest";
export const GARMIN_USER_ID_URL = `${GARMIN_WELLNESS_API_BASE}/user/id`;
export const GARMIN_USER_PERMISSIONS_URL = `${GARMIN_WELLNESS_API_BASE}/user/permissions`;
export const GARMIN_USER_REGISTRATION_URL = `${GARMIN_WELLNESS_API_BASE}/user/registration`;

export const ALLOWED_GARMIN_CALLBACK_HOSTS = new Set([
  "apis.garmin.com",
  "healthapi.garmin.com",
]);

export const GARMIN_TOKEN_REFRESH_BUFFER_MS = 600_000; // Garmin recommends >= 600s before expiry

export type GarminSummaryKind =
  | "dailies"
  | "hrv"
  | "stressDetails"
  | "pulseOx"
  | "respiration"
  | "sleeps"
  | "deregistrations"
  | "userPermissionsChange";

const SUMMARY_KEY_ALIASES: Record<string, GarminSummaryKind> = {
  dailies: "dailies",
  hrv: "hrv",
  stressDetails: "stressDetails",
  stressdetails: "stressDetails",
  pulseOx: "pulseOx",
  pulseox: "pulseOx",
  respiration: "respiration",
  allDayRespiration: "respiration",
  alldayrespiration: "respiration",
  sleeps: "sleeps",
  deregistrations: "deregistrations",
  deregistration: "deregistrations",
  userPermissionsChange: "userPermissionsChange",
  userpermissionschange: "userPermissionsChange",
};

export function normalizeSummaryKind(key: string): GarminSummaryKind | null {
  return SUMMARY_KEY_ALIASES[key] ?? SUMMARY_KEY_ALIASES[key.toLowerCase()] ?? null;
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function generateRandomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function generatePkcePair(): Promise<{
  codeVerifier: string;
  codeChallenge: string;
}> {
  // 48 random bytes -> 64 base64url chars (within RFC 7636 / Garmin 43..128 range)
  const codeVerifier = generateRandomToken(48);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier),
  );
  const codeChallenge = base64UrlEncode(new Uint8Array(digest));
  return { codeVerifier, codeChallenge };
}

export function resolveGarminCredentials(envObj: {
  GARMIN_CLIENT_ID?: string;
  GARMIN_CLIENT_SECRET?: string;
  GARMIN_CONSUMER_KEY?: string;
  GARMIN_CONSUMER_SECRET?: string;
  GARMIN_WEBHOOK_TOKEN?: string;
  APP_URL?: string;
}): {
  clientId?: string;
  clientSecret?: string;
  webhookToken?: string;
  appUrl?: string;
  isLive: boolean;
} {
  const clientId =
    envObj.GARMIN_CLIENT_ID?.trim() ||
    envObj.GARMIN_CONSUMER_KEY?.trim() ||
    undefined;
  const clientSecret =
    envObj.GARMIN_CLIENT_SECRET?.trim() ||
    envObj.GARMIN_CONSUMER_SECRET?.trim() ||
    undefined;
  const webhookToken = envObj.GARMIN_WEBHOOK_TOKEN?.trim() || undefined;
  const appUrl = envObj.APP_URL?.trim() || undefined;
  return {
    clientId,
    clientSecret,
    webhookToken,
    appUrl,
    isLive: Boolean(clientId && clientSecret),
  };
}

export function getSiteUrl(): string {
  return (process.env.CONVEX_SITE_URL ?? "http://127.0.0.1:3211").replace(
    /\/+$/,
    "",
  );
}

export function buildGarminEndpointUrls(siteUrl: string) {
  const base = `${siteUrl.replace(/\/+$/, "")}/api/garmin`;
  return {
    oauthStartUrl: `${base}/oauth/start`,
    oauthCallbackUrl: `${base}/oauth/callback`,
    unifiedWebhookUrl: `${base}/webhooks`,
    pushWebhookUrl: `${base}/webhooks/push`,
    pingWebhookUrl: `${base}/webhooks/ping`,
    deregistrationWebhookUrl: `${base}/webhooks/deregistration`,
    healthUrl: `${base}/webhooks/health`,
  };
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function summarizeOffsetMap(
  raw: unknown,
  options?: { minValid?: number; maxValid?: number },
): {
  avg?: number;
  min?: number;
  max?: number;
  latest?: number;
  count: number;
} {
  const map = asRecord(raw);
  if (!map) {
    return { count: 0 };
  }
  const minValid = options?.minValid ?? 0;
  const maxValid = options?.maxValid ?? Number.POSITIVE_INFINITY;

  const entries: Array<{ offset: number; value: number }> = [];
  for (const [k, v] of Object.entries(map)) {
    const offset = Number(k);
    const value = asNumber(v);
    if (
      Number.isFinite(offset) &&
      value !== undefined &&
      value >= minValid &&
      value <= maxValid
    ) {
      entries.push({ offset, value });
    }
  }

  if (entries.length === 0) {
    return { count: 0 };
  }

  entries.sort((a, b) => a.offset - b.offset);
  let sum = 0;
  let min = entries[0].value;
  let max = entries[0].value;
  for (const e of entries) {
    sum += e.value;
    if (e.value < min) min = e.value;
    if (e.value > max) max = e.value;
  }

  return {
    avg: round1(sum / entries.length),
    min: round1(min),
    max: round1(max),
    latest: round1(entries[entries.length - 1].value),
    count: entries.length,
  };
}

export function deriveCalendarDate(item: Record<string, unknown>): string {
  const explicit = asString(item.calendarDate);
  if (explicit && /^\d{4}-\d{2}-\d{2}$/.test(explicit)) {
    return explicit;
  }
  const start = asNumber(item.startTimeInSeconds);
  const offset = asNumber(item.startTimeOffsetInSeconds) ?? 0;
  if (start !== undefined) {
    const d = new Date((start + offset) * 1000);
    return d.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

export function isPingItem(item: Record<string, unknown>): boolean {
  return (
    typeof item.callbackURL === "string" &&
    item.callbackURL.length > 0 &&
    typeof item.summaryId !== "string"
  );
}

export interface ParsedDaily {
  garminUserId: string;
  summaryId: string;
  calendarDate: string;
  startTimeInSeconds?: number;
  startTimeOffsetInSeconds?: number;
  durationInSeconds?: number;
  steps?: number;
  distanceInMeters?: number;
  activeKilocalories?: number;
  bmrKilocalories?: number;
  floorsClimbed?: number;
  activeTimeInSeconds?: number;
  moderateIntensityDurationInSeconds?: number;
  vigorousIntensityDurationInSeconds?: number;
  restingHeartRateBpm?: number;
  minHeartRateBpm?: number;
  averageHeartRateBpm?: number;
  maxHeartRateBpm?: number;
  latestHeartRateBpm?: number;
  heartRateSampleCount?: number;
  averageStressLevel?: number;
  maxStressLevel?: number;
  stressQualifier?: string;
}

export interface ParsedHrv {
  garminUserId: string;
  summaryId: string;
  calendarDate: string;
  startTimeInSeconds?: number;
  lastNightAvgMs?: number;
  lastNight5MinHighMs?: number;
  readingCount?: number;
}

export interface ParsedStress {
  garminUserId: string;
  summaryId: string;
  calendarDate: string;
  startTimeInSeconds?: number;
  durationInSeconds?: number;
  averageStressLevel?: number;
  maxStressLevel?: number;
  latestStressLevel?: number;
  bodyBatteryAverage?: number;
  bodyBatteryMin?: number;
  bodyBatteryMax?: number;
  bodyBatteryLatest?: number;
  sampleCount?: number;
}

export interface ParsedPulseOx {
  garminUserId: string;
  summaryId: string;
  calendarDate: string;
  startTimeInSeconds?: number;
  averageSpo2?: number;
  minSpo2?: number;
  maxSpo2?: number;
  latestSpo2?: number;
  onDemand?: boolean;
  sampleCount?: number;
}

export interface ParsedRespiration {
  garminUserId: string;
  summaryId: string;
  calendarDate: string;
  startTimeInSeconds?: number;
  averageBreathsPerMin?: number;
  minBreathsPerMin?: number;
  maxBreathsPerMin?: number;
  latestBreathsPerMin?: number;
  sampleCount?: number;
}

export interface ParsedSleep {
  garminUserId: string;
  summaryId: string;
  calendarDate: string;
  startTimeInSeconds?: number;
  durationInSeconds?: number;
  deepSleepSeconds?: number;
  lightSleepSeconds?: number;
  remSleepSeconds?: number;
  awakeSeconds?: number;
  sleepScore?: number;
  sleepQualifier?: string;
  averageSleepSpo2?: number;
  averageSleepRespiration?: number;
  validation?: string;
}

export function parseDailyItem(
  raw: Record<string, unknown>,
  fallbackGarminUserId?: string,
): ParsedDaily | null {
  const garminUserId = asString(raw.userId) ?? fallbackGarminUserId;
  if (!garminUserId) return null;
  const calendarDate = deriveCalendarDate(raw);
  const summaryId =
    asString(raw.summaryId) ?? `daily-${garminUserId}-${calendarDate}`;
  const hrStats = summarizeOffsetMap(raw.timeOffsetHeartRateSamples, {
    minValid: 25,
    maxValid: 240,
  });
  const avgStress = asNumber(raw.averageStressLevel);
  const maxStress = asNumber(raw.maxStressLevel);

  return {
    garminUserId,
    summaryId,
    calendarDate,
    startTimeInSeconds: asNumber(raw.startTimeInSeconds),
    startTimeOffsetInSeconds: asNumber(raw.startTimeOffsetInSeconds),
    durationInSeconds: asNumber(raw.durationInSeconds),
    steps: asNumber(raw.steps),
    distanceInMeters: asNumber(raw.distanceInMeters),
    activeKilocalories: asNumber(raw.activeKilocalories),
    bmrKilocalories: asNumber(raw.bmrKilocalories),
    floorsClimbed: asNumber(raw.floorsClimbed),
    activeTimeInSeconds: asNumber(raw.activeTimeInSeconds),
    moderateIntensityDurationInSeconds: asNumber(
      raw.moderateIntensityDurationInSeconds,
    ),
    vigorousIntensityDurationInSeconds: asNumber(
      raw.vigorousIntensityDurationInSeconds,
    ),
    restingHeartRateBpm: asNumber(raw.restingHeartRateInBeatsPerMinute),
    minHeartRateBpm:
      asNumber(raw.minHeartRateInBeatsPerMinute) ?? hrStats.min,
    averageHeartRateBpm:
      asNumber(raw.averageHeartRateInBeatsPerMinute) ?? hrStats.avg,
    maxHeartRateBpm:
      asNumber(raw.maxHeartRateInBeatsPerMinute) ?? hrStats.max,
    latestHeartRateBpm: hrStats.latest,
    heartRateSampleCount: hrStats.count > 0 ? hrStats.count : undefined,
    averageStressLevel:
      avgStress !== undefined && avgStress >= 0 ? avgStress : undefined,
    maxStressLevel:
      maxStress !== undefined && maxStress >= 0 ? maxStress : undefined,
    stressQualifier: asString(raw.stressQualifier),
  };
}

export function parseHrvItem(
  raw: Record<string, unknown>,
  fallbackGarminUserId?: string,
): ParsedHrv | null {
  const garminUserId = asString(raw.userId) ?? fallbackGarminUserId;
  if (!garminUserId) return null;
  const calendarDate = deriveCalendarDate(raw);
  const summaryId =
    asString(raw.summaryId) ?? `hrv-${garminUserId}-${calendarDate}`;
  const hrvStats = summarizeOffsetMap(raw.hrvValues, {
    minValid: 5,
    maxValid: 300,
  });

  return {
    garminUserId,
    summaryId,
    calendarDate,
    startTimeInSeconds: asNumber(raw.startTimeInSeconds),
    lastNightAvgMs: asNumber(raw.lastNightAvg) ?? hrvStats.avg,
    lastNight5MinHighMs: asNumber(raw.lastNight5MinHigh) ?? hrvStats.max,
    readingCount: hrvStats.count > 0 ? hrvStats.count : undefined,
  };
}

export function parseStressItem(
  raw: Record<string, unknown>,
  fallbackGarminUserId?: string,
): ParsedStress | null {
  const garminUserId = asString(raw.userId) ?? fallbackGarminUserId;
  if (!garminUserId) return null;
  const calendarDate = deriveCalendarDate(raw);
  const summaryId =
    asString(raw.summaryId) ?? `stress-${garminUserId}-${calendarDate}`;

  // Garmin stress values use -1 (unmeasured) and -2 (motion/rest) as sentinels; valid range is 1..100
  const stressStats = summarizeOffsetMap(raw.timeOffsetStressLevelValues, {
    minValid: 1,
    maxValid: 100,
  });
  const bbStats = summarizeOffsetMap(raw.timeOffsetBodyBatteryValues, {
    minValid: 1,
    maxValid: 100,
  });

  return {
    garminUserId,
    summaryId,
    calendarDate,
    startTimeInSeconds: asNumber(raw.startTimeInSeconds),
    durationInSeconds: asNumber(raw.durationInSeconds),
    averageStressLevel: stressStats.avg,
    maxStressLevel: stressStats.max,
    latestStressLevel: stressStats.latest,
    bodyBatteryAverage: bbStats.avg,
    bodyBatteryMin: bbStats.min,
    bodyBatteryMax: bbStats.max,
    bodyBatteryLatest: bbStats.latest,
    sampleCount:
      stressStats.count > 0
        ? stressStats.count
        : bbStats.count > 0
          ? bbStats.count
          : undefined,
  };
}

export function parsePulseOxItem(
  raw: Record<string, unknown>,
  fallbackGarminUserId?: string,
): ParsedPulseOx | null {
  const garminUserId = asString(raw.userId) ?? fallbackGarminUserId;
  if (!garminUserId) return null;
  const calendarDate = deriveCalendarDate(raw);
  const summaryId =
    asString(raw.summaryId) ?? `pulseox-${garminUserId}-${calendarDate}`;
  const spo2Stats = summarizeOffsetMap(raw.timeOffsetSpo2Values, {
    minValid: 60,
    maxValid: 100,
  });

  return {
    garminUserId,
    summaryId,
    calendarDate,
    startTimeInSeconds: asNumber(raw.startTimeInSeconds),
    averageSpo2: spo2Stats.avg,
    minSpo2: spo2Stats.min,
    maxSpo2: spo2Stats.max,
    latestSpo2: spo2Stats.latest,
    onDemand: asBoolean(raw.onDemand),
    sampleCount: spo2Stats.count > 0 ? spo2Stats.count : undefined,
  };
}

export function parseRespirationItem(
  raw: Record<string, unknown>,
  fallbackGarminUserId?: string,
): ParsedRespiration | null {
  const garminUserId = asString(raw.userId) ?? fallbackGarminUserId;
  if (!garminUserId) return null;
  const calendarDate = deriveCalendarDate(raw);
  const summaryId =
    asString(raw.summaryId) ?? `resp-${garminUserId}-${calendarDate}`;
  const respStats = summarizeOffsetMap(raw.timeOffsetEpochToBreaths, {
    minValid: 4,
    maxValid: 60,
  });

  return {
    garminUserId,
    summaryId,
    calendarDate,
    startTimeInSeconds: asNumber(raw.startTimeInSeconds),
    averageBreathsPerMin: respStats.avg,
    minBreathsPerMin: respStats.min,
    maxBreathsPerMin: respStats.max,
    latestBreathsPerMin: respStats.latest,
    sampleCount: respStats.count > 0 ? respStats.count : undefined,
  };
}

export function parseSleepItem(
  raw: Record<string, unknown>,
  fallbackGarminUserId?: string,
): ParsedSleep | null {
  const garminUserId = asString(raw.userId) ?? fallbackGarminUserId;
  if (!garminUserId) return null;
  const calendarDate = deriveCalendarDate(raw);
  const summaryId =
    asString(raw.summaryId) ?? `sleep-${garminUserId}-${calendarDate}`;
  const overall = asRecord(raw.overallSleepScore);
  const spo2Stats = summarizeOffsetMap(raw.timeOffsetSleepSpo2, {
    minValid: 60,
    maxValid: 100,
  });
  const respStats = summarizeOffsetMap(raw.timeOffsetSleepRespiration, {
    minValid: 4,
    maxValid: 60,
  });

  const deep = asNumber(raw.deepSleepDurationInSeconds);
  const light = asNumber(raw.lightSleepDurationInSeconds);
  const rem = asNumber(raw.remSleepInSeconds);
  const explicitDuration = asNumber(raw.durationInSeconds);
  const computedDuration =
    deep !== undefined && light !== undefined && rem !== undefined
      ? deep + light + rem
      : undefined;

  return {
    garminUserId,
    summaryId,
    calendarDate,
    startTimeInSeconds: asNumber(raw.startTimeInSeconds),
    durationInSeconds: explicitDuration ?? computedDuration,
    deepSleepSeconds: deep,
    lightSleepSeconds: light,
    remSleepSeconds: rem,
    awakeSeconds: asNumber(raw.awakeDurationInSeconds),
    sleepScore: overall ? asNumber(overall.value) : undefined,
    sleepQualifier: overall ? asString(overall.qualifierKey) : undefined,
    averageSleepSpo2: spo2Stats.avg,
    averageSleepRespiration: respStats.avg,
    validation: asString(raw.validation),
  };
}

export interface GarminPingItem {
  summaryKind: GarminSummaryKind;
  garminUserId: string;
  callbackURL: string;
  uploadStartTimeInSeconds?: number;
  uploadEndTimeInSeconds?: number;
}

export interface GarminPermissionChangeItem {
  garminUserId: string;
  permissions: string[];
}

export interface ParsedWebhookBatch {
  dailies: ParsedDaily[];
  hrvs: ParsedHrv[];
  stresses: ParsedStress[];
  pulseOxes: ParsedPulseOx[];
  respirations: ParsedRespiration[];
  sleeps: ParsedSleep[];
  pings: GarminPingItem[];
  deregistrations: string[];
  permissionChanges: GarminPermissionChangeItem[];
  ignoredKeys: string[];
}

/**
 * Parses a Garmin Health API webhook JSON object (or an array when pulled from a Ping callbackURL).
 * Supports Push payloads, Ping notifications, Deregistrations, and User Permissions Change webhooks.
 */
export function parseGarminPayloadBatch(
  body: unknown,
  options?: {
    hintSummaryKind?: GarminSummaryKind | null;
    fallbackGarminUserId?: string;
  },
): ParsedWebhookBatch {
  const result: ParsedWebhookBatch = {
    dailies: [],
    hrvs: [],
    stresses: [],
    pulseOxes: [],
    respirations: [],
    sleeps: [],
    pings: [],
    deregistrations: [],
    permissionChanges: [],
    ignoredKeys: [],
  };

  const pushItemsForKind = (kind: GarminSummaryKind, items: unknown[]) => {
    for (const entry of items) {
      const rec = asRecord(entry);
      if (!rec) continue;

      if (kind === "deregistrations") {
        const uid = asString(rec.userId) ?? options?.fallbackGarminUserId;
        if (uid) result.deregistrations.push(uid);
        continue;
      }

      if (kind === "userPermissionsChange") {
        const uid = asString(rec.userId) ?? options?.fallbackGarminUserId;
        if (!uid) continue;
        const perms = Array.isArray(rec.permissions)
          ? rec.permissions.filter((p): p is string => typeof p === "string")
          : [];
        result.permissionChanges.push({ garminUserId: uid, permissions: perms });
        continue;
      }

      if (isPingItem(rec)) {
        const uid = asString(rec.userId) ?? options?.fallbackGarminUserId;
        const callbackURL = asString(rec.callbackURL);
        if (uid && callbackURL) {
          result.pings.push({
            summaryKind: kind,
            garminUserId: uid,
            callbackURL,
            uploadStartTimeInSeconds: asNumber(rec.uploadStartTimeInSeconds),
            uploadEndTimeInSeconds: asNumber(rec.uploadEndTimeInSeconds),
          });
        }
        continue;
      }

      switch (kind) {
        case "dailies": {
          const parsed = parseDailyItem(rec, options?.fallbackGarminUserId);
          if (parsed) result.dailies.push(parsed);
          break;
        }
        case "hrv": {
          const parsed = parseHrvItem(rec, options?.fallbackGarminUserId);
          if (parsed) result.hrvs.push(parsed);
          break;
        }
        case "stressDetails": {
          const parsed = parseStressItem(rec, options?.fallbackGarminUserId);
          if (parsed) result.stresses.push(parsed);
          break;
        }
        case "pulseOx": {
          const parsed = parsePulseOxItem(rec, options?.fallbackGarminUserId);
          if (parsed) result.pulseOxes.push(parsed);
          break;
        }
        case "respiration": {
          const parsed = parseRespirationItem(
            rec,
            options?.fallbackGarminUserId,
          );
          if (parsed) result.respirations.push(parsed);
          break;
        }
        case "sleeps": {
          const parsed = parseSleepItem(rec, options?.fallbackGarminUserId);
          if (parsed) result.sleeps.push(parsed);
          break;
        }
      }
    }
  };

  if (Array.isArray(body) && options?.hintSummaryKind) {
    pushItemsForKind(options.hintSummaryKind, body);
    return result;
  }

  const obj = asRecord(body);
  if (!obj) {
    return result;
  }

  for (const [key, value] of Object.entries(obj)) {
    if (!Array.isArray(value)) {
      continue;
    }
    const kind = normalizeSummaryKind(key);
    if (!kind) {
      result.ignoredKeys.push(key);
      continue;
    }
    pushItemsForKind(kind, value);
  }

  return result;
}

export interface UserContextSummary {
  connected: boolean;
  mode: "live" | "demo" | null;
  lastUpdatedAt: number | null;
  restingHrBpm: number | null;
  restingHrBaselineBpm: number | null;
  hrvLastNightMs: number | null;
  hrv7DayAvgMs: number | null;
  hrvTrend: "improving" | "stable" | "declining" | "insufficient_data";
  hrvDeltaPct: number | null;
  spo2LatestPct: number | null;
  spo2AvgPct: number | null;
  spo2MinPct: number | null;
  respirationAvgBpm: number | null;
  respirationSleepAvgBpm: number | null;
  stressAvg: number | null;
  stressQualifier: string | null;
  bodyBatteryLatest: number | null;
  sleepDurationHours: number | null;
  sleepScore: number | null;
  sleepQualifier: string | null;
  cardiopulmonarySensitivity: "standard" | "elevated" | "high";
  recommendedAqiAlertThreshold: number;
  sensitivityReasons: string[];
  summaryText: string;
}

export interface HealthProfileContextInput {
  age?: number;
  smokingStatus?: "never" | "former" | "current";
  conditions: string[];
  activityProfile: string;
  hasAirPurifier: boolean;
  preferredMask: "n95" | "kf94" | "surgical" | "none";
  outdoorMinutesPerDay: number;
  customAqiCeiling?: number;
}

export interface RecentSymptomInput {
  symptoms: string[];
  severity: "none" | "mild" | "moderate" | "severe";
  loggedAt: number;
}

export function computeUserContext(params: {
  connected: boolean;
  mode: "live" | "demo" | null;
  lastUpdatedAt: number | null;
  dailies: Array<{
    calendarDate: string;
    restingHeartRateBpm?: number;
    averageStressLevel?: number;
    stressQualifier?: string;
  }>;
  hrvs: Array<{
    calendarDate: string;
    lastNightAvgMs?: number;
  }>;
  stresses: Array<{
    calendarDate: string;
    averageStressLevel?: number;
    bodyBatteryLatest?: number;
  }>;
  pulseOxes: Array<{
    calendarDate: string;
    averageSpo2?: number;
    minSpo2?: number;
    latestSpo2?: number;
  }>;
  respirations: Array<{
    calendarDate: string;
    averageBreathsPerMin?: number;
  }>;
  sleeps: Array<{
    calendarDate: string;
    durationInSeconds?: number;
    sleepScore?: number;
    sleepQualifier?: string;
    averageSleepSpo2?: number;
    averageSleepRespiration?: number;
  }>;
  profile?: HealthProfileContextInput | null;
  recentSymptoms?: RecentSymptomInput[];
}): UserContextSummary {
  const latestDaily = params.dailies[0];
  const latestHrv = params.hrvs[0];
  const latestStress = params.stresses[0];
  const latestPulseOx = params.pulseOxes[0];
  const latestResp = params.respirations[0];
  const latestSleep = params.sleeps[0];

  const rhrValues = params.dailies
    .map((d) => d.restingHeartRateBpm)
    .filter((v): v is number => v !== undefined);
  const restingHrBpm = latestDaily?.restingHeartRateBpm ?? null;
  const restingHrBaselineBpm =
    rhrValues.length >= 2
      ? round1(
          rhrValues.slice(1).reduce((a, b) => a + b, 0) /
            (rhrValues.length - 1),
        )
      : restingHrBpm;

  const hrvValues = params.hrvs
    .map((h) => h.lastNightAvgMs)
    .filter((v): v is number => v !== undefined);
  const hrvLastNightMs = latestHrv?.lastNightAvgMs ?? null;
  const hrv7DayAvgMs =
    hrvValues.length > 0
      ? round1(hrvValues.reduce((a, b) => a + b, 0) / hrvValues.length)
      : null;

  let hrvTrend: UserContextSummary["hrvTrend"] = "insufficient_data";
  let hrvDeltaPct: number | null = null;
  if (hrvLastNightMs !== null && hrvValues.length >= 2) {
    const prior = hrvValues.slice(1);
    const priorAvg = prior.reduce((a, b) => a + b, 0) / prior.length;
    if (priorAvg > 0) {
      hrvDeltaPct = round1(((hrvLastNightMs - priorAvg) / priorAvg) * 100);
      if (hrvDeltaPct >= 6) {
        hrvTrend = "improving";
      } else if (hrvDeltaPct <= -6) {
        hrvTrend = "declining";
      } else {
        hrvTrend = "stable";
      }
    }
  }

  const spo2LatestPct =
    latestPulseOx?.latestSpo2 ??
    latestPulseOx?.averageSpo2 ??
    latestSleep?.averageSleepSpo2 ??
    null;
  const spo2AvgPct =
    latestPulseOx?.averageSpo2 ?? latestSleep?.averageSleepSpo2 ?? null;
  const spo2MinPct = latestPulseOx?.minSpo2 ?? null;

  const respirationAvgBpm = latestResp?.averageBreathsPerMin ?? null;
  const respirationSleepAvgBpm = latestSleep?.averageSleepRespiration ?? null;

  const stressAvg =
    latestStress?.averageStressLevel ?? latestDaily?.averageStressLevel ?? null;
  const stressQualifier = latestDaily?.stressQualifier ?? null;
  const bodyBatteryLatest = latestStress?.bodyBatteryLatest ?? null;

  const sleepDurationHours =
    latestSleep?.durationInSeconds !== undefined
      ? round1(latestSleep.durationInSeconds / 3600)
      : null;
  const sleepScore = latestSleep?.sleepScore ?? null;
  const sleepQualifier = latestSleep?.sleepQualifier ?? null;

  const sensitivityReasons: string[] = [];
  let riskScore = 0;

  // Evaluate personal health profile conditions, age, smoking & recent 24h symptoms regardless of Garmin connection
  const profileAge = params.profile?.age;
  if (typeof profileAge === "number" && Number.isFinite(profileAge)) {
    if (profileAge >= 65) {
      riskScore += 1;
      sensitivityReasons.push(
        `Age ${profileAge} (elevated PM2.5 sensitivity for adults 65+)`,
      );
    } else if (profileAge <= 12) {
      riskScore += 1;
      sensitivityReasons.push(
        `Age ${profileAge} (developing airways — heightened PM2.5 sensitivity)`,
      );
    }
  }

  if (params.profile?.smokingStatus === "current") {
    riskScore += 1;
    sensitivityReasons.push(
      "Current smoker (heightened airway particulate sensitivity)",
    );
  }

  const profileConditions = params.profile?.conditions ?? [];
  const highRiskConditions = profileConditions.filter((c) =>
    ["asthma", "cardiovascular", "pregnancy", "copd"].includes(c),
  );
  const moderateRiskConditions = profileConditions.filter((c) =>
    ["allergic_rhinitis", "sensitive_lungs", "sinusitis", "migraine"].includes(c),
  );

  if (highRiskConditions.length > 0) {
    riskScore += 2;
    sensitivityReasons.push(
      `Health profile sensitivity: ${highRiskConditions.map((c) => c.replace(/_/g, " ")).join(", ")}`,
    );
  } else if (moderateRiskConditions.length > 0) {
    riskScore += 1;
    sensitivityReasons.push(
      `Health profile sensitivity: ${moderateRiskConditions.map((c) => c.replace(/_/g, " ")).join(", ")}`,
    );
  }

  const recent24hCutoff = Date.now() - 24 * 60 * 60 * 1000;
  const activeSymptoms = (params.recentSymptoms ?? []).filter(
    (s) =>
      s.loggedAt >= recent24hCutoff &&
      s.severity !== "none" &&
      s.symptoms.some((sym) => sym !== "feeling_great"),
  );
  if (activeSymptoms.length > 0) {
    const latestSym = activeSymptoms[0];
    const bump =
      latestSym.severity === "severe"
        ? 2
        : latestSym.severity === "moderate"
          ? 2
          : 1;
    riskScore += bump;
    const names = latestSym.symptoms
      .filter((sym) => sym !== "feeling_great")
      .map((sym) => sym.replace(/_/g, " "))
      .join(", ");
    sensitivityReasons.push(
      `Recent ${latestSym.severity} symptoms logged (${names})`,
    );
  }

  if (!params.connected) {
    let cardiopulmonarySensitivity: UserContextSummary["cardiopulmonarySensitivity"] =
      "standard";
    let recommendedAqiAlertThreshold = 100;
    if (riskScore >= 3) {
      cardiopulmonarySensitivity = "high";
      recommendedAqiAlertThreshold = 50;
    } else if (riskScore >= 1) {
      cardiopulmonarySensitivity = "elevated";
      recommendedAqiAlertThreshold = 75;
    }
    if (
      params.profile?.customAqiCeiling &&
      params.profile.customAqiCeiling < recommendedAqiAlertThreshold
    ) {
      recommendedAqiAlertThreshold = params.profile.customAqiCeiling;
      sensitivityReasons.push(
        `Custom personal AQI ceiling set to ${params.profile.customAqiCeiling}`,
      );
    }
    if (sensitivityReasons.length === 0) {
      sensitivityReasons.push(
        "Garmin is not actively connected — using standard AQI threshold (100) until connected.",
      );
    }

    return {
      connected: false,
      mode: params.mode,
      lastUpdatedAt: params.lastUpdatedAt,
      restingHrBpm: null,
      restingHrBaselineBpm: null,
      hrvLastNightMs: null,
      hrv7DayAvgMs: null,
      hrvTrend: "insufficient_data",
      hrvDeltaPct: null,
      spo2LatestPct: null,
      spo2AvgPct: null,
      spo2MinPct: null,
      respirationAvgBpm: null,
      respirationSleepAvgBpm: null,
      stressAvg: null,
      stressQualifier: null,
      bodyBatteryLatest: null,
      sleepDurationHours: null,
      sleepScore: null,
      sleepQualifier: null,
      cardiopulmonarySensitivity,
      recommendedAqiAlertThreshold,
      sensitivityReasons,
      summaryText:
        riskScore > 0
          ? `Profile-adjusted ${cardiopulmonarySensitivity} sensitivity (alert above AQI ${recommendedAqiAlertThreshold}). Connect Garmin for real-time biometric adaptation.`
          : "Connect Garmin to personalize air-quality alert thresholds using resting HR, HRV, SpO2, respiration, and stress.",
    };
  }

  if (spo2MinPct !== null && spo2MinPct < 94) {
    riskScore += 2;
    sensitivityReasons.push(`SpO2 dipped to ${spo2MinPct}% (below 94% threshold)`);
  } else if (spo2AvgPct !== null && spo2AvgPct < 95.5) {
    riskScore += 1;
    sensitivityReasons.push(`Average SpO2 is slightly low at ${spo2AvgPct}%`);
  }

  if (hrvTrend === "declining" && hrvDeltaPct !== null) {
    riskScore += hrvDeltaPct <= -12 ? 2 : 1;
    sensitivityReasons.push(
      `Overnight HRV (${hrvLastNightMs} ms) is ${Math.abs(hrvDeltaPct)}% below recent baseline`,
    );
  }

  if (
    restingHrBpm !== null &&
    restingHrBaselineBpm !== null &&
    restingHrBpm - restingHrBaselineBpm >= 4
  ) {
    riskScore += 1;
    sensitivityReasons.push(
      `Resting HR (${restingHrBpm} bpm) is +${round1(restingHrBpm - restingHrBaselineBpm)} bpm above baseline`,
    );
  }

  if (respirationAvgBpm !== null && respirationAvgBpm >= 17.5) {
    riskScore += 1;
    sensitivityReasons.push(
      `Respiration rate elevated at ${respirationAvgBpm} brpm`,
    );
  }

  if (stressAvg !== null && stressAvg >= 45) {
    riskScore += 1;
    sensitivityReasons.push(`Elevated physiological stress (${stressAvg}/100)`);
  }

  if (sleepScore !== null && sleepScore < 65) {
    riskScore += 1;
    sensitivityReasons.push(`Poor overnight recovery (sleep score ${sleepScore}/100)`);
  }

  let cardiopulmonarySensitivity: UserContextSummary["cardiopulmonarySensitivity"] =
    "standard";
  let recommendedAqiAlertThreshold = 100;
  if (riskScore >= 3) {
    cardiopulmonarySensitivity = "high";
    recommendedAqiAlertThreshold = 50;
  } else if (riskScore >= 1) {
    cardiopulmonarySensitivity = "elevated";
    recommendedAqiAlertThreshold = 75;
  }

  if (
    params.profile?.customAqiCeiling &&
    params.profile.customAqiCeiling < recommendedAqiAlertThreshold
  ) {
    recommendedAqiAlertThreshold = params.profile.customAqiCeiling;
    sensitivityReasons.push(
      `Custom personal AQI ceiling applied (${params.profile.customAqiCeiling})`,
    );
  }

  if (sensitivityReasons.length === 0 && params.connected) {
    sensitivityReasons.push(
      "Resting HR, overnight HRV, SpO2, and respiration are within normal recovery range",
    );
  }

  const summaryParts: string[] = [];
  if (restingHrBpm !== null) summaryParts.push(`RHR ${restingHrBpm} bpm`);
  if (hrvLastNightMs !== null) {
    summaryParts.push(
      `HRV ${hrvLastNightMs} ms (${hrvTrend.replace("_", " ")})`,
    );
  }
  if (spo2AvgPct !== null) summaryParts.push(`SpO2 ${spo2AvgPct}%`);
  if (respirationAvgBpm !== null) {
    summaryParts.push(`Resp ${respirationAvgBpm} brpm`);
  }
  if (stressAvg !== null) summaryParts.push(`Stress ${stressAvg}/100`);

  const summaryText = params.connected
    ? summaryParts.length > 0
      ? `${summaryParts.join(" · ")} — ${cardiopulmonarySensitivity} air-quality sensitivity (alert above AQI ${recommendedAqiAlertThreshold})`
      : "Garmin connected; awaiting first wellness summary webhook."
    : "Connect Garmin to personalize air-quality alert thresholds using resting HR, HRV, SpO2, respiration, and stress.";

  return {
    connected: params.connected,
    mode: params.mode,
    lastUpdatedAt: params.lastUpdatedAt,
    restingHrBpm,
    restingHrBaselineBpm,
    hrvLastNightMs,
    hrv7DayAvgMs,
    hrvTrend,
    hrvDeltaPct,
    spo2LatestPct,
    spo2AvgPct,
    spo2MinPct,
    respirationAvgBpm,
    respirationSleepAvgBpm,
    stressAvg,
    stressQualifier,
    bodyBatteryLatest,
    sleepDurationHours,
    sleepScore,
    sleepQualifier,
    cardiopulmonarySensitivity,
    recommendedAqiAlertThreshold,
    sensitivityReasons,
    summaryText,
  };
}

/**
 * Converts US EPA PM2.5 AQI (0..500) to approximate PM2.5 mass concentration (µg/m³)
 * using the 2024 US EPA PM2.5 AQI breakpoint table.
 */
export function pm25AqiToUgM3(aqi: number): number {
  const clamped = Math.max(0, Math.min(500, aqi));
  const breakpoints: Array<[number, number, number, number]> = [
    [0, 50, 0.0, 9.0],
    [51, 100, 9.1, 35.4],
    [101, 150, 35.5, 55.4],
    [151, 200, 55.5, 125.4],
    [201, 300, 125.5, 225.4],
    [301, 500, 225.5, 325.4],
  ];
  for (const [iLow, iHigh, cLow, cHigh] of breakpoints) {
    if (clamped <= iHigh) {
      const ratio = (clamped - iLow) / Math.max(1, iHigh - iLow);
      return round1(cLow + ratio * (cHigh - cLow));
    }
  }
  return 325.4;
}

export interface Pm25ExposureEstimate {
  outdoorPm25UgM3: number;
  effectiveDailyAvgUgM3: number;
  whoGuidelineUgM3: number;
  whoMultiple: number;
  unmaskedDailyUg: number;
  protectedDailyUg: number;
  exposureReductionPct: number;
  cigaretteEquivalent: number;
  outdoorMinutesUsed: number;
}

/**
 * Estimates daily inhaled PM2.5 dose (µg) combining WAQI PM2.5 AQI,
 * outdoor activity time (from Garmin active minutes or user profile),
 * indoor infiltration (with/without HEPA purifier), and mask filtration.
 */
export function computePm25Exposure(params: {
  pm25Aqi: number;
  outdoorMinutes: number;
  hasAirPurifier: boolean;
  maskType: "n95" | "kf94" | "surgical" | "none";
  isActiveExercise?: boolean;
}): Pm25ExposureEstimate {
  const outdoorUg = pm25AqiToUgM3(params.pm25Aqi);
  const outdoorMin = Math.max(0, Math.min(720, params.outdoorMinutes));
  const indoorMin = Math.max(0, 1440 - outdoorMin);

  // Typical indoor infiltration factor: ~0.55 without HEPA, ~0.16 with HEPA running
  const indoorFactor = params.hasAirPurifier ? 0.16 : 0.55;
  const indoorUg = outdoorUg * indoorFactor;

  // Mask real-world filtration factors
  const maskPassThrough: Record<typeof params.maskType, number> = {
    n95: 0.12,
    kf94: 0.16,
    surgical: 0.55,
    none: 1.0,
  };
  const passThrough = maskPassThrough[params.maskType];

  // Ventilation rate in m³/min (~0.008 at rest indoors, ~0.018 walking / ~0.035 running outdoors)
  const indoorRate = 0.008;
  const outdoorRate = params.isActiveExercise ? 0.032 : 0.016;

  const indoorDose = indoorUg * indoorRate * indoorMin;
  const outdoorDoseUnmasked = outdoorUg * outdoorRate * outdoorMin;
  const outdoorDoseProtected = outdoorDoseUnmasked * passThrough;

  const unmaskedDailyUg = round1(indoorDose + outdoorDoseUnmasked);
  const protectedDailyUg = round1(indoorDose + outdoorDoseProtected);

  // Time-weighted effective 24h concentration (µg/m³)
  const effectiveDailyAvgUgM3 = round1(
    (indoorUg * indoorMin + outdoorUg * passThrough * outdoorMin) / 1440,
  );
  const whoGuidelineUgM3 = 15; // WHO 2021 24-hour PM2.5 guideline
  const whoMultiple = round1(effectiveDailyAvgUgM3 / whoGuidelineUgM3);
  const exposureReductionPct =
    unmaskedDailyUg > 0
      ? Math.max(
          0,
          Math.round(
            ((unmaskedDailyUg - protectedDailyUg) / unmaskedDailyUg) * 100,
          ),
        )
      : 0;
  // Berkeley Earth rule of thumb: ~22 µg/m³ for 24h ≈ 1 cigarette
  const cigaretteEquivalent = round1(effectiveDailyAvgUgM3 / 22);

  return {
    outdoorPm25UgM3: outdoorUg,
    effectiveDailyAvgUgM3,
    whoGuidelineUgM3,
    whoMultiple,
    unmaskedDailyUg,
    protectedDailyUg,
    exposureReductionPct,
    cigaretteEquivalent,
    outdoorMinutesUsed: outdoorMin,
  };
}

function formatDateOffsetDays(daysAgo: number): {
  calendarDate: string;
  startTimeInSeconds: number;
} {
  // Use Asia/Bangkok (+7h = 25200s) midnight boundaries for Chiang Mai realism
  const offsetSeconds = 7 * 3600;
  const nowUtcMs = Date.now();
  const localMs = nowUtcMs + offsetSeconds * 1000 - daysAgo * 86_400_000;
  const localDate = new Date(localMs);
  const calendarDate = localDate.toISOString().slice(0, 10);
  const midnightUtcMs =
    Date.UTC(
      localDate.getUTCFullYear(),
      localDate.getUTCMonth(),
      localDate.getUTCDate(),
    ) -
    offsetSeconds * 1000;
  return {
    calendarDate,
    startTimeInSeconds: Math.floor(midnightUtcMs / 1000),
  };
}

export type DemoScenario = "initial_seed" | "normal_sync" | "smoke_strain";

/**
 * Generates authentic Garmin Health API Push JSON webhook payloads.
 * These payloads are POSTed directly to /api/garmin/webhooks so demo mode
 * exercises the exact same webhook ingestion pipeline as live Garmin pushes.
 */
export function buildDemoGarminPayloads(
  garminUserId: string,
  scenario: DemoScenario,
): Array<Record<string, unknown>> {
  const offsetSeconds = 7 * 3600; // Chiang Mai UTC+7
  const stamp = Math.floor(Date.now() / 1000);

  if (scenario === "initial_seed") {
    const days = [4, 3, 2, 1, 0].map((daysAgo, idx) => {
      const { calendarDate, startTimeInSeconds } = formatDateOffsetDays(daysAgo);
      const rhr = [52, 51, 53, 52, 54][idx];
      const hrvAvg = [64, 66, 62, 61, 56][idx];
      const steps = [8420, 10210, 7640, 9180, 6340][idx];
      const stressAvg = [26, 24, 31, 33, 38][idx];
      const spo2Base = [98, 98, 97, 97, 96][idx];
      const respBase = [14.2, 14.0, 14.6, 14.9, 15.8][idx];
      const sleepScore = [84, 86, 79, 77, 73][idx];
      const sleepQualifier =
        sleepScore >= 80 ? "GOOD" : sleepScore >= 60 ? "FAIR" : "POOR";

      return {
        calendarDate,
        startTimeInSeconds,
        rhr,
        hrvAvg,
        steps,
        stressAvg,
        spo2Base,
        respBase,
        sleepScore,
        sleepQualifier,
      };
    });

    return [
      {
        dailies: days.map((d, i) => ({
          userId: garminUserId,
          summaryId: `demo-daily-${d.calendarDate}-${i}`,
          calendarDate: d.calendarDate,
          startTimeInSeconds: d.startTimeInSeconds,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: i === days.length - 1 ? 48600 : 86400,
          steps: d.steps,
          distanceInMeters: Math.round(d.steps * 0.78),
          activeKilocalories: Math.round(d.steps * 0.055),
          bmrKilocalories: 1620,
          floorsClimbed: 6 + i,
          activeTimeInSeconds: 3200 + i * 300,
          moderateIntensityDurationInSeconds: 1800,
          vigorousIntensityDurationInSeconds: 720,
          restingHeartRateInBeatsPerMinute: d.rhr,
          minHeartRateInBeatsPerMinute: d.rhr - 4,
          averageHeartRateInBeatsPerMinute: d.rhr + 16,
          maxHeartRateInBeatsPerMinute: 148 + i * 3,
          timeOffsetHeartRateSamples: {
            "3600": d.rhr + 1,
            "14400": d.rhr - 2,
            "28800": d.rhr + 14,
            "43200": d.rhr + 21,
            "54000": d.rhr + 18,
          },
          averageStressLevel: d.stressAvg,
          maxStressLevel: d.stressAvg + 38,
          stressQualifier: d.stressAvg <= 35 ? "balanced" : "stressful",
        })),
      },
      {
        hrv: days.map((d, i) => ({
          userId: garminUserId,
          summaryId: `demo-hrv-${d.calendarDate}-${i}`,
          calendarDate: d.calendarDate,
          startTimeInSeconds: d.startTimeInSeconds - 21600,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 27000,
          lastNightAvg: d.hrvAvg,
          lastNight5MinHigh: d.hrvAvg + 19,
          hrvValues: {
            "300": d.hrvAvg - 4,
            "3600": d.hrvAvg + 2,
            "10800": d.hrvAvg + 7,
            "18000": d.hrvAvg - 1,
            "25200": d.hrvAvg + 3,
          },
        })),
      },
      {
        stressDetails: days.map((d, i) => ({
          userId: garminUserId,
          summaryId: `demo-stress-${d.calendarDate}-${i}`,
          calendarDate: d.calendarDate,
          startTimeInSeconds: d.startTimeInSeconds,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 48600,
          timeOffsetStressLevelValues: {
            "0": -1,
            "1800": 18,
            "14400": d.stressAvg - 6,
            "28800": d.stressAvg + 8,
            "39600": d.stressAvg + 14,
            "46800": d.stressAvg + 4,
          },
          timeOffsetBodyBatteryValues: {
            "1800": 86 - i * 2,
            "14400": 78 - i * 2,
            "28800": 68 - i * 3,
            "39600": 59 - i * 3,
            "46800": 54 - i * 2,
          },
        })),
      },
      {
        pulseOx: days.map((d, i) => ({
          userId: garminUserId,
          summaryId: `demo-pulseox-${d.calendarDate}-${i}`,
          calendarDate: d.calendarDate,
          startTimeInSeconds: d.startTimeInSeconds,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 28800,
          onDemand: false,
          timeOffsetSpo2Values: {
            "3600": d.spo2Base,
            "7200": d.spo2Base - 1,
            "14400": d.spo2Base,
            "21600": d.spo2Base + (d.spo2Base < 98 ? 1 : 0),
            "28800": d.spo2Base,
          },
        })),
      },
      {
        allDayRespiration: days.map((d, i) => ({
          userId: garminUserId,
          summaryId: `demo-resp-${d.calendarDate}-${i}`,
          calendarDate: d.calendarDate,
          startTimeInSeconds: d.startTimeInSeconds,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 48600,
          timeOffsetEpochToBreaths: {
            "3600": round1(d.respBase - 1.1),
            "14400": round1(d.respBase - 0.6),
            "28800": round1(d.respBase + 0.5),
            "39600": round1(d.respBase + 1.2),
            "46800": round1(d.respBase + 0.2),
          },
        })),
      },
      {
        sleeps: days.map((d, i) => ({
          userId: garminUserId,
          summaryId: `demo-sleep-${d.calendarDate}-${i}`,
          calendarDate: d.calendarDate,
          startTimeInSeconds: d.startTimeInSeconds - 25200,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 26400 - i * 420,
          deepSleepDurationInSeconds: 5100 - i * 180,
          lightSleepDurationInSeconds: 15600 - i * 120,
          remSleepInSeconds: 5700 - i * 120,
          awakeDurationInSeconds: 1320 + i * 180,
          validation: "AUTO_FINAL",
          overallSleepScore: {
            value: d.sleepScore,
            qualifierKey: d.sleepQualifier,
          },
          timeOffsetSleepSpo2: {
            "3600": d.spo2Base,
            "10800": d.spo2Base - 1,
            "18000": d.spo2Base,
          },
          timeOffsetSleepRespiration: {
            "3600": round1(d.respBase - 1.2),
            "10800": round1(d.respBase - 0.9),
            "18000": round1(d.respBase - 1.0),
          },
        })),
      },
    ];
  }

  const today = formatDateOffsetDays(0);
  if (scenario === "smoke_strain") {
    // Chiang Mai haze/smoke day: lower HRV, SpO2 dip, elevated RHR, stress, and respiration
    return [
      {
        dailies: [
          {
            userId: garminUserId,
            summaryId: `demo-daily-${today.calendarDate}-strain-${stamp}`,
            calendarDate: today.calendarDate,
            startTimeInSeconds: today.startTimeInSeconds,
            startTimeOffsetInSeconds: offsetSeconds,
            durationInSeconds: 54000,
            steps: 7120,
            distanceInMeters: 5540,
            activeKilocalories: 430,
            bmrKilocalories: 1620,
            floorsClimbed: 7,
            activeTimeInSeconds: 3100,
            moderateIntensityDurationInSeconds: 1500,
            vigorousIntensityDurationInSeconds: 420,
            restingHeartRateInBeatsPerMinute: 60,
            minHeartRateInBeatsPerMinute: 55,
            averageHeartRateInBeatsPerMinute: 79,
            maxHeartRateInBeatsPerMinute: 159,
            timeOffsetHeartRateSamples: {
              "3600": 58,
              "18000": 62,
              "32400": 84,
              "46800": 88,
            },
            averageStressLevel: 54,
            maxStressLevel: 88,
            stressQualifier: "stressful",
          },
        ],
        hrv: [
          {
            userId: garminUserId,
            summaryId: `demo-hrv-${today.calendarDate}-strain-${stamp}`,
            calendarDate: today.calendarDate,
            startTimeInSeconds: today.startTimeInSeconds - 21600,
            startTimeOffsetInSeconds: offsetSeconds,
            durationInSeconds: 25200,
            lastNightAvg: 44,
            lastNight5MinHigh: 57,
            hrvValues: {
              "3600": 42,
              "10800": 46,
              "18000": 43,
              "24000": 45,
            },
          },
        ],
        pulseOx: [
          {
            userId: garminUserId,
            summaryId: `demo-pulseox-${today.calendarDate}-strain-${stamp}`,
            calendarDate: today.calendarDate,
            startTimeInSeconds: today.startTimeInSeconds,
            startTimeOffsetInSeconds: offsetSeconds,
            durationInSeconds: 32400,
            onDemand: false,
            timeOffsetSpo2Values: {
              "3600": 95,
              "10800": 93,
              "18000": 94,
              "28800": 94,
            },
          },
        ],
        allDayRespiration: [
          {
            userId: garminUserId,
            summaryId: `demo-resp-${today.calendarDate}-strain-${stamp}`,
            calendarDate: today.calendarDate,
            startTimeInSeconds: today.startTimeInSeconds,
            startTimeOffsetInSeconds: offsetSeconds,
            durationInSeconds: 54000,
            timeOffsetEpochToBreaths: {
              "3600": 16.8,
              "18000": 17.9,
              "36000": 19.2,
              "50400": 18.6,
            },
          },
        ],
        stressDetails: [
          {
            userId: garminUserId,
            summaryId: `demo-stress-${today.calendarDate}-strain-${stamp}`,
            calendarDate: today.calendarDate,
            startTimeInSeconds: today.startTimeInSeconds,
            startTimeOffsetInSeconds: offsetSeconds,
            durationInSeconds: 54000,
            timeOffsetStressLevelValues: {
              "3600": 41,
              "18000": 56,
              "36000": 67,
              "50400": 58,
            },
            timeOffsetBodyBatteryValues: {
              "3600": 62,
              "18000": 48,
              "36000": 34,
              "50400": 29,
            },
          },
        ],
        sleeps: [
          {
            userId: garminUserId,
            summaryId: `demo-sleep-${today.calendarDate}-strain-${stamp}`,
            calendarDate: today.calendarDate,
            startTimeInSeconds: today.startTimeInSeconds - 23400,
            startTimeOffsetInSeconds: offsetSeconds,
            durationInSeconds: 21900,
            deepSleepDurationInSeconds: 3300,
            lightSleepDurationInSeconds: 14100,
            remSleepInSeconds: 4500,
            awakeDurationInSeconds: 2640,
            validation: "AUTO_FINAL",
            overallSleepScore: {
              value: 58,
              qualifierKey: "POOR",
            },
            timeOffsetSleepSpo2: {
              "3600": 95,
              "10800": 93,
              "18000": 94,
            },
            timeOffsetSleepRespiration: {
              "3600": 16.9,
              "10800": 17.4,
              "18000": 17.1,
            },
          },
        ],
      },
    ];
  }

  // normal_sync: well-recovered daytime watch sync
  return [
    {
      dailies: [
        {
          userId: garminUserId,
          summaryId: `demo-daily-${today.calendarDate}-sync-${stamp}`,
          calendarDate: today.calendarDate,
          startTimeInSeconds: today.startTimeInSeconds,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 57600,
          steps: 9480,
          distanceInMeters: 7490,
          activeKilocalories: 560,
          bmrKilocalories: 1620,
          floorsClimbed: 10,
          activeTimeInSeconds: 4200,
          moderateIntensityDurationInSeconds: 2280,
          vigorousIntensityDurationInSeconds: 960,
          restingHeartRateInBeatsPerMinute: 51,
          minHeartRateInBeatsPerMinute: 47,
          averageHeartRateInBeatsPerMinute: 66,
          maxHeartRateInBeatsPerMinute: 152,
          timeOffsetHeartRateSamples: {
            "3600": 50,
            "18000": 55,
            "36000": 72,
            "54000": 68,
          },
          averageStressLevel: 25,
          maxStressLevel: 58,
          stressQualifier: "balanced",
        },
      ],
      hrv: [
        {
          userId: garminUserId,
          summaryId: `demo-hrv-${today.calendarDate}-sync-${stamp}`,
          calendarDate: today.calendarDate,
          startTimeInSeconds: today.startTimeInSeconds - 21600,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 28200,
          lastNightAvg: 68,
          lastNight5MinHigh: 86,
          hrvValues: {
            "3600": 65,
            "10800": 71,
            "18000": 69,
            "25200": 67,
          },
        },
      ],
      pulseOx: [
        {
          userId: garminUserId,
          summaryId: `demo-pulseox-${today.calendarDate}-sync-${stamp}`,
          calendarDate: today.calendarDate,
          startTimeInSeconds: today.startTimeInSeconds,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 28800,
          onDemand: false,
          timeOffsetSpo2Values: {
            "3600": 98,
            "10800": 98,
            "18000": 99,
            "28800": 98,
          },
        },
      ],
      allDayRespiration: [
        {
          userId: garminUserId,
          summaryId: `demo-resp-${today.calendarDate}-sync-${stamp}`,
          calendarDate: today.calendarDate,
          startTimeInSeconds: today.startTimeInSeconds,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 57600,
          timeOffsetEpochToBreaths: {
            "3600": 13.4,
            "18000": 14.1,
            "36000": 14.8,
            "54000": 14.2,
          },
        },
      ],
      stressDetails: [
        {
          userId: garminUserId,
          summaryId: `demo-stress-${today.calendarDate}-sync-${stamp}`,
          calendarDate: today.calendarDate,
          startTimeInSeconds: today.startTimeInSeconds,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 57600,
          timeOffsetStressLevelValues: {
            "3600": 16,
            "18000": 24,
            "36000": 32,
            "54000": 27,
          },
          timeOffsetBodyBatteryValues: {
            "3600": 91,
            "18000": 82,
            "36000": 71,
            "54000": 66,
          },
        },
      ],
      sleeps: [
        {
          userId: garminUserId,
          summaryId: `demo-sleep-${today.calendarDate}-sync-${stamp}`,
          calendarDate: today.calendarDate,
          startTimeInSeconds: today.startTimeInSeconds - 27000,
          startTimeOffsetInSeconds: offsetSeconds,
          durationInSeconds: 28200,
          deepSleepDurationInSeconds: 5820,
          lightSleepDurationInSeconds: 16200,
          remSleepInSeconds: 6180,
          awakeDurationInSeconds: 960,
          validation: "AUTO_FINAL",
          overallSleepScore: {
            value: 87,
            qualifierKey: "GOOD",
          },
          timeOffsetSleepSpo2: {
            "3600": 98,
            "10800": 98,
            "18000": 99,
          },
          timeOffsetSleepRespiration: {
            "3600": 13.5,
            "10800": 13.8,
            "18000": 13.6,
          },
        },
      ],
    },
  ];
}
