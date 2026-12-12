import { useEffect, useState } from "react";
import { requestLive, saved, type Mode, type Readings } from "./data";
import { band, isOutdated } from "./rules";

const snapshot = saved("snapshot");
const simulation = saved("sim");
export function useAir() {
  const [target, setTarget] = useState<Mode>("live");
  const [live, setLive] = useState<Readings | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, retry] = useState(0);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 10000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: incrementing attempt also replaces an in-flight request.
  useEffect(() => {
    if (target !== "live") return;
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      setLoading(true);
      const timer = setTimeout(() => controller.abort("timeout"), 11500);
      try {
        const result = await requestLive(signal);
        if (!signal.aborted) setLive(result);
      } catch {
        if (!signal.aborted || signal.reason === "timeout") setLive(null);
      } finally {
        clearTimeout(timer);
        if (!signal.aborted || signal.reason === "timeout") {
          setLoading(false);
          setNow(Date.now());
        }
      }
    };
    void load();
    const reload = () => retry((n) => n + 1);
    const refresh = window.setInterval(reload, 300000);
    window.addEventListener("online", reload);
    return () => {
      controller.abort();
      clearInterval(refresh);
      window.removeEventListener("online", reload);
    };
  }, [target, attempt]);
  const mode = target === "live" && !live ? "snapshot" : target;
  const values = mode === "sim" ? simulation : mode === "live" && live ? live : snapshot;
  return {
    mode,
    values,
    now,
    target,
    loading: target === "live" && loading,
    choose: (newMode: Mode) => {
      if (newMode === "live") {
        setLoading(true);
        retry((n) => n + 1);
      } else setLive(null);
      setTarget(newMode);
    },
  };
}

export function recommendationLevel(mode: Mode, values: Readings, selected: string, now: number) {
  const value = values.get(selected);
  const level = band(value?.aqi ?? null);
  if (
    !value ||
    level < 0 ||
    mode === "snapshot" ||
    (mode === "live" && isOutdated(value.date, value.time, now))
  )
    return null;
  return level;
}

interface Weather {
  temp: number;
  humidity: number;
  time: string;
}
export function useWeather(id: string) {
  const [weather, setWeather] = useState<Weather | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setWeather(null);
    const load = async () => {
      try {
        const r = await fetch(`/api/weather?station=${encodeURIComponent(id)}`, {
          signal: controller.signal,
          credentials: "omit",
        });
        if (!r.ok) throw Error("Weather unavailable");
        const data = await r.json();
        if (
          !controller.signal.aborted &&
          Number.isFinite(data.temp) &&
          Number.isFinite(data.humidity) &&
          typeof data.time === "string"
        )
          setWeather(data);
      } catch {
        if (!controller.signal.aborted) setWeather(null);
      }
    };
    void load();
    const timer = window.setInterval(load, 900000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [id]);
  return weather;
}
