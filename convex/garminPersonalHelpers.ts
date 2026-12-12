// Pure Garmin Connect Personal API (https://personal.connectapi.garmin.com) helpers & response parsers.
// Reference: https://github.com/garmin/connect-personal-api-python & Garmin Personal API OpenAPI 3.0.1 spec.

import type {
  ParsedDaily,
  ParsedHrv,
  ParsedPulseOx,
  ParsedRespiration,
  ParsedSleep,
  ParsedStress,
} from "./garminHelpers";

export const GARMIN_PERSONAL_DEFAULT_BASE_URL =
  "https://personal.connectapi.garmin.com";
export const GARMIN_PERSONAL_TOKEN_PATH =
  "/personalapitoken-service/personal-api/personal-api-key/token";
// Refresh bearer token when less than 1 hour remains (matches official Garmin Python client)
export const GARMIN_PERSONAL_TOKEN_REFRESH_WINDOW_MS = 60 * 60 * 1000;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function asPositiveNumber(value: unknown): number | undefined {
  const n = asNumber(value);
  return n !== undefined && n >= 0 ? n : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function validCalendarDate(value: unknown): string | undefined {
  const s = asString(value);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function resolvePersonalApiBaseUrl(override?: string): string {
  const raw = override?.trim() || GARMIN_PERSONAL_DEFAULT_BASE_URL;
  return raw.replace(/\/+$/, "");
}

/**
 * Decodes the JWT payload from Garmin's Personal API plain-text bearer token
 * without signature verification to read `exp` (Unix seconds) and subject claims.
 */
export function decodePersonalJwtClaims(accessToken: string): {
  expiresAtMs: number;
  subject?: string;
} {
  const parts = accessToken.trim().split(".");
  if (parts.length < 2) {
    throw new Error(
      "Garmin Personal API token endpoint did not return a valid JWT.",
    );
  }
  const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const decoded = atob(padded);
  const payload = JSON.parse(decoded) as Record<string, unknown>;
  const expSec = asNumber(payload.exp);
  if (expSec === undefined) {
    throw new Error("Garmin Personal API JWT is missing an exp claim.");
  }
  const subject =
    asString(payload.sub) ??
    asString(payload.garmin_guid) ??
    asString(payload.userId);
  return {
    expiresAtMs: Math.floor(expSec * 1000),
    subject,
  };
}

/**
 * Computes an inclusive YYYY-MM-DD date window ending at `endDate` (default: today UTC).
 */
export function computeDateWindow(
  endDateOverride?: string,
  days = 7,
): { startDate: string; endDate: string } {
  const safeEnd =
    validCalendarDate(endDateOverride) ?? new Date().toISOString().slice(0, 10);
  const [y, m, d] = safeEnd.split("-").map(Number);
  const endMs = Date.UTC(y, m - 1, d);
  const startMs = endMs - Math.max(1, days - 1) * 86_400_000;
  const startDate = new Date(startMs).toISOString().slice(0, 10);
  return { startDate, endDate: safeEnd };
}

export interface PersonalSyncBatch {
  dailies: ParsedDaily[];
  hrvs: ParsedHrv[];
  stresses: ParsedStress[];
  pulseOxes: ParsedPulseOx[];
  respirations: ParsedRespiration[];
  sleeps: ParsedSleep[];
}

/**
 * Parses GET /usersummary-service/v2/dailysummaries?startDate&endDate.
 * Maps nested DailySummaryV2 groups (movement, calories, heartRate, stress,
 * bodyBattery, respiration, pulseOx) into our canonical Convex wellness rows.
 */
export function parsePersonalDailySummaries(
  raw: unknown,
  garminUserId: string,
): {
  dailies: ParsedDaily[];
  stresses: ParsedStress[];
  pulseOxes: ParsedPulseOx[];
  respirations: ParsedRespiration[];
} {
  const dailies: ParsedDaily[] = [];
  const stresses: ParsedStress[] = [];
  const pulseOxes: ParsedPulseOx[] = [];
  const respirations: ParsedRespiration[] = [];

  const root = asRecord(raw);
  const rows: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray(root?.data)
      ? root.data
      : [];

  for (const entry of rows) {
    const row = asRecord(entry);
    if (!row) continue;
    const calendarDate = validCalendarDate(row.calendarDate);
    if (!calendarDate) continue;

    const movement = asRecord(row.movement);
    const stepsObj = asRecord(movement?.steps);
    const floorsObj = asRecord(movement?.floorsAscended);
    const calories = asRecord(row.calories);
    const hr = asRecord(row.heartRate);
    const intensity = asRecord(row.intensityMinutes);
    const stress = asRecord(row.stress);
    const bb = asRecord(row.bodyBattery);
    const resp = asRecord(row.respiration);
    const spo2 = asRecord(row.pulseOx);

    const steps = asPositiveNumber(stepsObj?.value ?? row.totalSteps ?? row.steps);
    const distanceInMeters = asPositiveNumber(
      stepsObj?.distanceInMeters ?? row.totalDistanceMeters,
    );
    const floorsClimbed = asPositiveNumber(floorsObj?.value);
    const activeKilocalories = asPositiveNumber(
      calories?.burnedActive ?? row.activeKilocalories,
    );
    const bmrKilocalories = asPositiveNumber(
      calories?.burnedResting ?? row.bmrKilocalories,
    );

    const restingHr = asPositiveNumber(hr?.restingValue ?? row.restingHeartRate);
    const minHr = asPositiveNumber(hr?.minValue ?? row.minHeartRate);
    const maxHr = asPositiveNumber(hr?.maxValue ?? row.maxHeartRate);
    const avgStress = asPositiveNumber(
      stress?.avgLevel ?? row.averageStressLevel,
    );
    const maxStress = asPositiveNumber(stress?.maxLevel ?? row.maxStressLevel);
    const stressQualifier = asString(
      stress?.qualifier ?? row.stressQualifier,
    );

    const modMin = asPositiveNumber(intensity?.moderate);
    const vigMin = asPositiveNumber(intensity?.vigorous);

    dailies.push({
      garminUserId,
      summaryId: asString(row.uuid) ?? `personal-daily-${calendarDate}`,
      calendarDate,
      steps,
      distanceInMeters,
      activeKilocalories,
      bmrKilocalories,
      floorsClimbed,
      moderateIntensityDurationInSeconds:
        modMin !== undefined ? modMin * 60 : undefined,
      vigorousIntensityDurationInSeconds:
        vigMin !== undefined ? vigMin * 60 : undefined,
      restingHeartRateBpm: restingHr,
      minHeartRateBpm: minHr,
      maxHeartRateBpm: maxHr,
      averageStressLevel: avgStress,
      maxStressLevel: maxStress,
      stressQualifier,
    });

    const bbMin = asPositiveNumber(bb?.minValue);
    const bbMax = asPositiveNumber(bb?.maxValue);
    const bbLatest = asPositiveNumber(bb?.latestValue ?? bb?.endOfDayValue);

    if (
      avgStress !== undefined ||
      maxStress !== undefined ||
      bbLatest !== undefined ||
      bbMax !== undefined
    ) {
      stresses.push({
        garminUserId,
        summaryId: `personal-stress-${calendarDate}`,
        calendarDate,
        averageStressLevel: avgStress,
        maxStressLevel: maxStress,
        bodyBatteryMin: bbMin,
        bodyBatteryMax: bbMax,
        bodyBatteryLatest: bbLatest,
      });
    }

    const spo2Avg = asPositiveNumber(spo2?.avgValue);
    const spo2Min = asPositiveNumber(spo2?.minValue);
    const spo2Latest = asPositiveNumber(spo2?.latestValue);
    if (
      spo2Avg !== undefined ||
      spo2Min !== undefined ||
      spo2Latest !== undefined
    ) {
      pulseOxes.push({
        garminUserId,
        summaryId: `personal-pulseox-${calendarDate}`,
        calendarDate,
        averageSpo2: spo2Avg !== undefined ? round1(spo2Avg) : undefined,
        minSpo2: spo2Min !== undefined ? round1(spo2Min) : undefined,
        latestSpo2: spo2Latest !== undefined ? round1(spo2Latest) : undefined,
      });
    }

    const respAvg = asPositiveNumber(resp?.avgValue);
    const respMin = asPositiveNumber(resp?.minValue);
    const respMax = asPositiveNumber(resp?.maxValue);
    const respLatest = asPositiveNumber(resp?.latestValue);
    if (
      respAvg !== undefined ||
      respMin !== undefined ||
      respMax !== undefined ||
      respLatest !== undefined
    ) {
      respirations.push({
        garminUserId,
        summaryId: `personal-resp-${calendarDate}`,
        calendarDate,
        averageBreathsPerMin:
          respAvg !== undefined ? round1(respAvg) : undefined,
        minBreathsPerMin: respMin !== undefined ? round1(respMin) : undefined,
        maxBreathsPerMin: respMax !== undefined ? round1(respMax) : undefined,
        latestBreathsPerMin:
          respLatest !== undefined ? round1(respLatest) : undefined,
      });
    }
  }

  return { dailies, stresses, pulseOxes, respirations };
}

/**
 * Parses GET /hrv-service/hrv/daily/{startDate}/{endDate}
 */
export function parsePersonalHrvSummaries(
  raw: unknown,
  garminUserId: string,
): ParsedHrv[] {
  const results: ParsedHrv[] = [];
  const root = asRecord(raw);
  const rows: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray(root?.hrvSummaries)
      ? root.hrvSummaries
      : Array.isArray(root?.data)
        ? root.data
        : [];

  for (const entry of rows) {
    const rec = asRecord(entry);
    if (!rec) continue;
    const summary = asRecord(rec.hrvSummary) ?? rec;
    const calendarDate = validCalendarDate(summary.calendarDate);
    if (!calendarDate) continue;

    const lastNightAvg = asPositiveNumber(summary.lastNightAvg);
    const lastNight5MinHigh = asPositiveNumber(summary.lastNight5MinHigh);
    const weeklyAvg = asPositiveNumber(summary.weeklyAvg);
    if (
      lastNightAvg === undefined &&
      lastNight5MinHigh === undefined &&
      weeklyAvg === undefined
    ) {
      continue;
    }

    results.push({
      garminUserId,
      summaryId: `personal-hrv-${calendarDate}`,
      calendarDate,
      lastNightAvgMs:
        lastNightAvg !== undefined ? round1(lastNightAvg) : undefined,
      lastNight5MinHighMs:
        lastNight5MinHigh !== undefined ? round1(lastNight5MinHigh) : undefined,
      weeklyAvgMs: weeklyAvg !== undefined ? round1(weeklyAvg) : undefined,
      status: asString(summary.status),
    });
  }

  return results;
}

/**
 * Parses GET /sleep-service/sleep/dailySleepSummariesByDate and /sleep-service/sleep/dailySleep.
 * Skips rows missing calendarDate (known Garmin Personal API quirk on sparse nights).
 */
export function parsePersonalSleepSummaries(
  raw: unknown,
  garminUserId: string,
): ParsedSleep[] {
  const results: ParsedSleep[] = [];
  const root = asRecord(raw);
  let rows: unknown[] = [];

  if (Array.isArray(raw)) {
    rows = raw;
  } else if (root) {
    if (Array.isArray(root.sleepSummaries)) {
      rows = root.sleepSummaries;
    } else if (Array.isArray(root.data)) {
      rows = root.data;
    } else if (root.dailySleepDTO || root.calendarDate) {
      rows = [root];
    }
  }

  for (const entry of rows) {
    const rec = asRecord(entry);
    if (!rec) continue;
    const dto = asRecord(rec.dailySleepDTO) ?? rec;
    const calendarDate = validCalendarDate(dto.calendarDate);
    if (!calendarDate) continue;

    const deep = asPositiveNumber(
      dto.deepSleepSeconds ?? dto.deepSleepDurationInSeconds,
    );
    const light = asPositiveNumber(
      dto.lightSleepSeconds ?? dto.lightSleepDurationInSeconds,
    );
    const rem = asPositiveNumber(
      dto.remSleepSeconds ?? dto.remSleepInSeconds,
    );
    const awake = asPositiveNumber(
      dto.awakeSleepSeconds ?? dto.awakeDurationInSeconds,
    );
    const duration =
      asPositiveNumber(
        dto.sleepTimeSeconds ??
          dto.sleepTimeInSeconds ??
          dto.durationInSeconds,
      ) ??
      (deep !== undefined && light !== undefined && rem !== undefined
        ? deep + light + rem
        : undefined);

    const sleepScores = asRecord(dto.sleepScores);
    const overall =
      asRecord(sleepScores?.overall) ?? asRecord(dto.overallSleepScore);
    const sleepScore = asPositiveNumber(overall?.value);
    const sleepQualifier = asString(overall?.qualifierKey);

    const avgSleepSpo2 = asPositiveNumber(
      dto.averageSpO2Value ?? dto.avgSpO2 ?? dto.averageSpo2,
    );
    const avgSleepResp = asPositiveNumber(
      dto.averageRespirationValue ?? dto.avgSleepRespiration,
    );

    // Skip Garmin's sparse no-data sleep skeleton where all sleep metrics are null
    if (
      duration === undefined &&
      sleepScore === undefined &&
      avgSleepSpo2 === undefined &&
      avgSleepResp === undefined
    ) {
      continue;
    }

    results.push({
      garminUserId,
      summaryId: `personal-sleep-${calendarDate}`,
      calendarDate,
      durationInSeconds: duration,
      deepSleepSeconds: deep,
      lightSleepSeconds: light,
      remSleepSeconds: rem,
      awakeSeconds: awake,
      sleepScore,
      sleepQualifier,
      averageSleepSpo2:
        avgSleepSpo2 !== undefined ? round1(avgSleepSpo2) : undefined,
      averageSleepRespiration:
        avgSleepResp !== undefined ? round1(avgSleepResp) : undefined,
      validation: asString(dto.sleepResultType ?? dto.validation),
    });
  }

  return results;
}

/**
 * Parses GET /wellness-service/wellness/daily/spo2acclimation/{calendarDate}
 */
export function parsePersonalSpo2Day(
  raw: unknown,
  garminUserId: string,
  fallbackDate: string,
): ParsedPulseOx | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const calendarDate = validCalendarDate(rec.calendarDate) ?? fallbackDate;
  const avg = asPositiveNumber(rec.averageSpO2 ?? rec.avgSleepSpO2);
  const min = asPositiveNumber(rec.lowestSpO2);
  const latest = asPositiveNumber(rec.latestSpO2);
  if (avg === undefined && min === undefined && latest === undefined) {
    return null;
  }
  return {
    garminUserId,
    summaryId: `personal-spo2-${calendarDate}`,
    calendarDate,
    averageSpo2: avg !== undefined ? round1(avg) : undefined,
    minSpo2: min !== undefined ? round1(min) : undefined,
    latestSpo2: latest !== undefined ? round1(latest) : undefined,
  };
}
