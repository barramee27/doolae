import dataset from "../../public/data/doolae-chiangmai-3d-data.json" with { type: "json" };
import { band } from "./rules.ts";

export const source = dataset;
export const stations = source.air4thai_stations;
export type Station = (typeof stations)[number];
export const districts = source.chiang_mai_zones_and_hotspots.districts;
export type District = (typeof districts)[number];
export type Mode = "snapshot" | "live" | "sim";

export interface Value {
  id: string;
  pm: number | null;
  aqi: number | null;
  date: string;
  time: string;
}
export type Readings = Map<string, Value>;

const names = new Map(stations.map((station) => [station.id, station.name_th]));

export function saved(mode: "snapshot" | "sim"): Readings {
  const simulated = source.meta.simulated_scenario;
  return new Map(
    stations.map(({ id, snapshot_2026_12_12_1100: reading }) => [
      id,
      mode === "sim"
        ? {
            id,
            pm: simulated.pm25_ugm3,
            aqi: simulated.thai_aqi,
            date: "",
            time: "",
          }
        : {
            id,
            pm: reading.pm25,
            aqi: reading.aqi,
            date: "2026-12-12",
            time: "11:00",
          },
    ]),
  );
}

const districtStations = new Map([
  ["5004", "o31"],
  ["5016", "o59"],
  ["5003", "o75"],
]);

export function districtAQI(code: string, values: Readings): number | null {
  // Phuping Palace is a hill station, independent of the two valley readings.
  if (code === "5001") {
    const hall = values.get("35t")?.aqi;
    const school = values.get("36t")?.aqi;
    return hall == null || school == null ? null : (hall + school) / 2;
  }
  const station = districtStations.get(code);
  return station ? (values.get(station)?.aqi ?? null) : null;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value);
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

export function parseLive(payload: unknown): Readings {
  if (!Array.isArray(payload)) throw new Error("Invalid Air4Thai response.");
  const readings: Readings = new Map();
  for (const row of payload) {
    if (!record(row)) continue;
    const { id, name, date, time } = row;
    if (
      typeof id !== "string" ||
      typeof name !== "string" ||
      names.get(id) !== name.trim() ||
      !validDate(date) ||
      typeof time !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    )
      continue;
    const pm = typeof row.pm === "number" && Number.isFinite(row.pm) && row.pm >= 0 ? row.pm : null;
    const aqi =
      typeof row.aqi === "number" && Number.isSafeInteger(row.aqi) && band(row.aqi) !== -1
        ? row.aqi
        : null;
    if (pm === null && aqi === null) continue;
    const previous = readings.get(id);
    if (previous && previous.date + previous.time >= date + time) continue;
    readings.set(id, { id, pm, aqi, date, time });
  }
  if (!readings.size) throw new Error("No valid readings from Chiang Mai stations.");
  return readings;
}

// The public feed also uses decimal strings. The normalized server contract uses numbers.
function feedNumber(value: unknown): unknown {
  return typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : value;
}

export function publicFeed(payload: unknown): unknown {
  if (!record(payload) || !Array.isArray(payload.stations)) return null;
  return payload.stations.map((station) => {
    if (!record(station) || !record(station.AQILast)) return null;
    const { date, time, PM25, AQI } = station.AQILast;
    return {
      id: station.stationID,
      name: station.nameTH,
      date,
      time,
      pm: record(PM25) ? feedNumber(PM25.value) : null,
      aqi: record(AQI) ? feedNumber(AQI.aqi) : null,
    };
  });
}

export async function requestLive(signal: AbortSignal): Promise<Readings> {
  const response = await fetch("/api/air", {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Air4Thai is unavailable.");
  return parseLive(await response.json());
}
