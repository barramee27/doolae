import { stations, type Mode, type Readings } from "../data.ts";
import { isOutdated } from "../rules.ts";

export interface Sample {
  aqi: number;
  stamp: string;
}

export interface Watch {
  station: string;
  browser: boolean;
  periodic?: boolean;
  observed: Sample | null;
  last: Sample | null;
}

const key = "doolae.chiangmai.alerts.v1";
export const changed = "doolae:family-alert-setting";
const validStations = new Set(stations.map((item) => item.id));
let temporary: Watch | null = null;
let memoryOnly = false;

function sample(candidate: unknown): Sample | null {
  if (!candidate || typeof candidate !== "object" || !("aqi" in candidate) || !("stamp" in candidate))
    return null;
  const { aqi, stamp } = candidate;
  if (typeof aqi !== "number" || !Number.isSafeInteger(aqi) || aqi < 0) return null;
  if (typeof stamp !== "string" || !/^\d{4}-\d{2}-\d{2} ([01]\d|2[0-3]):[0-5]\d$/.test(stamp)) return null;
  return { aqi, stamp };
}

export function fresh(mode: Mode, values: Readings, id: string, now: number): Sample | null {
  if (mode !== "live" || !validStations.has(id)) return null;
  const row = values.get(id);
  if (!row || row.id !== id || isOutdated(row.date, row.time, now)) return null;
  return sample({ aqi: row.aqi, stamp: `${row.date} ${row.time}` });
}

export function loadWatch(): Watch | null {
  if (memoryOnly) return temporary;
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      !data ||
      typeof data !== "object" ||
      !("station" in data) ||
      typeof data.station !== "string" ||
      !validStations.has(data.station)
    )
      return null;
    return {
      station: data.station,
      browser: "browser" in data && data.browser === true,
      periodic: "periodic" in data && data.periodic === true,
      observed: "observed" in data ? sample(data.observed) : null,
      last: "last" in data ? sample(data.last) : null,
    };
  } catch {
    return temporary;
  }
}

export function saveWatch(value: Watch | null) {
  temporary = value;
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
  window.dispatchEvent(new Event(changed));
}

export function subscribe(fn: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) fn();
  };
  window.addEventListener(changed, fn);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(changed, fn);
    window.removeEventListener("storage", storage);
  };
}

// Pin the first valid reading as a baseline. Older data and repeated high readings never re-arm.
export function observe(watch: Watch, current: Sample): Watch | null {
  if (watch.observed && current.stamp < watch.observed.stamp) return null;
  if (watch.observed?.stamp === current.stamp && watch.observed.aqi === current.aqi) return null;
  // A station may correct the latest report without changing its timestamp.
  const crossed =
    watch.observed && watch.observed.aqi < 101 && current.aqi >= 101 && watch.last?.stamp !== current.stamp;
  return { ...watch, observed: current, last: crossed ? current : watch.last };
}

// A hidden tab may deliver only a device notification already authorized by its owner.
export function alertDelivery(
  visible: boolean,
  enrolled: boolean,
  ready: boolean,
  grant: NotificationPermission | null,
) {
  return { banner: visible, browser: enrolled && ready && grant === "granted" };
}
