import { useEffect, useRef, useState } from "react";
import type { Mode } from "../data";
import { loadWatch, observe, saveWatch, type Sample, type Watch } from "./monitor";

const tag = "doolae-family-air";
interface PeriodicManager {
  register(name: string, options: { minInterval: number }): Promise<void>;
  unregister(name: string): Promise<void>;
  getTags(): Promise<string[]>;
}
type Worker = ServiceWorkerRegistration | null | undefined;
function manager(worker: Worker) {
  return (worker as (ServiceWorkerRegistration & { periodicSync?: PeriodicManager }) | null)?.periodicSync;
}

async function supported(worker: Worker) {
  if (
    !manager(worker) ||
    !window.matchMedia("(display-mode: standalone)").matches ||
    !window.isSecureContext ||
    !("indexedDB" in window) ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  )
    return false;
  try {
    const grant = await navigator.permissions.query({ name: "periodic-background-sync" as PermissionName });
    return grant.state === "granted";
  } catch {
    return false;
  }
}

interface Enrollment {
  station: string;
  thai: boolean;
  enabled: true;
  mode: "live";
  observed: Sample;
}

// Atomic changes prevent a stale tab from restoring consent removed by a different tab.
function edit(change: (existing: Enrollment | null) => Enrollment | null) {
  return new Promise<Enrollment | null>((resolve, reject) => {
    const db = indexedDB.open("doolae-family-v1", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("settings");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const tx = db.result.transaction("settings", "readwrite");
      const store = tx.objectStore("settings");
      const get = store.get("air");
      let next: Enrollment | null = null;
      get.onsuccess = () => {
        next = change(get.result ?? null);
        if (next) store.put(next, "air");
        else store.delete("air");
      };
      tx.oncomplete = () => resolve(next);
      tx.onabort = () => reject(tx.error);
      db.result.close();
    };
  });
}

export async function stopBackground(worker?: Worker) {
  const remove = async () => {
    const current = worker ?? (await navigator.serviceWorker?.getRegistration());
    await manager(current)?.unregister(tag);
  };
  await Promise.allSettled([edit(() => null), remove()]);
}

export function useBackground(
  worker: Worker,
  mode: Mode,
  watch: Watch | null,
  thai: boolean,
  current: Sample | null,
  permission: NotificationPermission | null,
) {
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(!watch?.periodic);
  const attempt = useRef(0);
  const on = watch?.periodic === true;
  const station = watch?.station;

  useEffect(() => {
    let active = true;
    void supported(worker).then((value) => {
      if (active) setAvailable(value && permission === "granted");
    });
    return () => {
      active = false;
    };
  }, [worker, permission]);

  useEffect(() => {
    if (!on || !station) {
      setLoaded(true);
      return;
    }

    let active = true;
    void edit((entry) => entry)
      .then((entry) => {
        if (!active) return;
        const saved = loadWatch();
        if (saved?.periodic && entry?.station === saved.station && entry.observed) {
          const merged = observe(saved, entry.observed);
          if (merged) saveWatch(merged);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [on, station]);

  useEffect(() => {
    if (!loaded) return;
    if (mode !== "live" || !watch?.browser || permission !== "granted") {
      attempt.current++;
      if (watch?.periodic) {
        void stopBackground(worker);
        saveWatch({ ...watch, periodic: false });
      }
    } else if (on && loaded && watch.observed) {
      const observed = watch.observed;
      void edit((entry) =>
        entry?.station === watch.station && entry.enabled ? { ...entry, thai, observed } : entry,
      ).catch(() => setFailed(true));
    }
  }, [mode, worker, watch, permission, thai, on, loaded]);

  async function toggle() {
    const periodic = manager(worker);
    if (!watch || busy) return;
    const id = ++attempt.current;
    setFailed(false);
    setBusy(true);
    try {
      if (on) {
        saveWatch({ ...watch, periodic: false });
        await stopBackground(worker);
      } else if (current && mode === "live" && periodic && (await supported(worker))) {
        await periodic.register(tag, { minInterval: 60 * 60 * 1000 });
        if (!(await periodic.getTags()).includes(tag)) throw new Error("Registration unavailable");
        await edit(() => ({ station: watch.station, enabled: true, mode: "live", thai, observed: current }));
        const latest = loadWatch();
        if (
          id !== attempt.current ||
          latest?.station !== watch.station ||
          !latest.browser ||
          Notification.permission !== "granted"
        ) {
          await stopBackground(worker);
          return;
        }
        saveWatch({ ...latest, periodic: true });
      } else setFailed(true);
    } catch {
      await stopBackground(worker);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return { on, available, busy, failed, toggle, loaded };
}
