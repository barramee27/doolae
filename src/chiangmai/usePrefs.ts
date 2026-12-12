import { useCallback, useEffect, useRef, useState } from "react";
import type { ConvexReactClient } from "convex/react";
import { api } from "../../convex/_generated/api";
import { activities, conditions, type Activity, type Condition } from "./rules";

export interface Preferences {
  thai: boolean;
  large: boolean;
  profile: Condition[];
  consent: boolean;
  activity: Activity;
  progress: number;
}

export type PreferenceStatus = "guest" | "syncing" | "synced" | "offline";

const defaults: Preferences = {
  thai: false,
  large: false,
  profile: [],
  consent: false,
  activity: "run",
  progress: 0,
};
const displayKey = "doolae.chiangmai.display.v1";
const accountKey = "doolae.chiangmai.keys.v1";
const endpoint = api.chiangMaiPrefs;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalize(data: unknown): Preferences {
  if (!isRecord(data)) return defaults;
  const valid = (entry: unknown): entry is Condition =>
    typeof entry === "string" && Object.hasOwn(conditions, entry);
  const profile: Condition[] =
    data.consent === true && Array.isArray(data.profile)
      ? Array.from(new Set<Condition>(data.profile.filter(valid)))
      : [];
  const activity = Object.keys(activities).find((item): item is Activity => item === data.activity);
  return {
    thai: data.thai === true,
    large: data.large === true,
    profile,
    consent: profile.length > 0,
    activity: activity ?? "run",
    progress:
      typeof data.progress === "number" &&
      Number.isInteger(data.progress) &&
      data.progress >= 0 &&
      data.progress <= 2
        ? data.progress
        : 0,
  };
}

function displayPrefs(): Preferences {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(displayKey) ?? "null");
    return { ...normalize(data), profile: [], consent: false };
  } catch {
    return defaults;
  }
}

function remember({ thai, large, activity, progress }: Preferences) {
  try {
    localStorage.setItem(displayKey, JSON.stringify({ thai, large, activity, progress }));
  } catch {
    // Private browsing can disable storage. In-memory updates still work.
  }
}

interface GuestKeys {
  token: string;
  secret: string;
}

function getKeys(key: string, rotate = false): GuestKeys | null {
  try {
    if (!window.crypto?.subtle) return null;
    let pair = localStorage.getItem(key);
    if (rotate || !pair || !/^[a-f0-9]{128}$/.test(pair)) {
      const bytes = crypto.getRandomValues(new Uint8Array(64));
      pair = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(key, pair);
    }
    return { token: pair.slice(0, 64), secret: pair.slice(64) };
  } catch {
    return null;
  }
}

async function keyFor(secret: string) {
  const raw = Uint8Array.from(secret.match(/../g) ?? [], (piece) => parseInt(piece, 16));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encrypt(prefs: Preferences, secret: string): Promise<ArrayBuffer> {
  // ASCII fields only. Constant-length envelopes avoid exposing how many conditions are set.
  const plaintext = new TextEncoder().encode(JSON.stringify(prefs).padEnd(256));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFor(secret), plaintext);
  const sealed = new Uint8Array(iv.length + cipher.byteLength);
  sealed.set(iv);
  sealed.set(new Uint8Array(cipher), iv.length);
  return sealed.buffer;
}

async function decrypt(sealed: ArrayBuffer, secret: string): Promise<Preferences> {
  const iv = new Uint8Array(sealed, 0, 12);
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    await keyFor(secret),
    sealed.slice(12),
  );
  return normalize(JSON.parse(new TextDecoder().decode(bytes)));
}

interface Session {
  change: (patch: Partial<Preferences>) => void;
  close: () => void;
  erase: () => void;
}

function connect(
  client: ConvexReactClient,
  store: string,
  { token, secret }: GuestKeys,
  apply: (value: Preferences) => void,
  status: (value: PreferenceStatus) => void,
): Session {
  let active = true;
  let loaded = false;
  let saving = false;
  let sequence = 0;
  let removing = false;
  let hasError = false;
  let pending: Partial<Preferences> | null = null;
  let latest = displayPrefs();
  const watch = client.watchQuery(endpoint.read, { token });

  function showStatus() {
    if (!active) return;
    const connected = client.connectionState().isWebSocketConnected;
    if (!connected || hasError) status("offline");
    else status(!loaded || saving || pending || removing ? "syncing" : "synced");
  }

  async function flush() {
    if (!loaded || saving || !pending || !active) return;
    saving = true;
    hasError = false;
    showStatus();
    try {
      while (pending && active) {
        pending = null;
        const sealed = await encrypt(latest, secret);
        if (active) await client.mutation(endpoint.save, { token, sealed });
      }
      saving = false;
      showStatus();
    } catch {
      saving = false;
      if (!active) return;
      pending = latest;
      hasError = true;
      status("offline");
    }
  }

  async function receive() {
    if (!active || saving) return;
    const current = ++sequence;
    try {
      const sealed = watch.localQueryResult();
      if (sealed === undefined) return;
      const remote = sealed ? await decrypt(sealed, secret) : loaded ? defaults : displayPrefs();
      const changed = sealed !== null || loaded || Boolean(pending);
      if (!active || sequence !== current || saving) return;
      latest = normalize({ ...remote, ...pending });
      loaded = true;
      hasError = false;
      if (changed) apply(latest);
      showStatus();
      void flush();
    } catch {
      if (active && sequence === current) {
        hasError = true;
        status("offline");
      }
    }
  }

  async function removePrevious() {
    const prefix = `${store}.erase.`;
    const receipts = Object.keys(localStorage).filter((key) => key.startsWith(prefix));
    if (!receipts.length) return;
    removing = true;
    try {
      for (const receipt of receipts) {
        const old = receipt.slice(prefix.length);
        if (!/^[a-f0-9]{64}$/.test(old) || old === token) continue;
        await client.mutation(endpoint.erase, { token: old });
        localStorage.removeItem(receipt);
      }
    } catch {
      hasError = true;
    } finally {
      removing = false;
      showStatus();
    }
  }

  status("syncing");
  void removePrevious();
  const stopWatching = watch.onUpdate(() => void receive());
  const stopConnection = client.subscribeToConnectionState((state) => {
    showStatus();
    if (state.isWebSocketConnected && pending && !saving) void flush();
  });
  void receive();
  const watchdog = window.setTimeout(() => {
    if (active && !loaded) status("offline");
  }, 6000);

  function close() {
    if (!active) return;
    active = false;
    stopWatching();
    stopConnection();
    window.clearTimeout(watchdog);
  }

  return {
    change(patch) {
      if (!active) return;
      latest = normalize({ ...latest, ...patch });
      pending = { ...pending, ...patch };
      void flush();
    },
    close,
    erase() {
      close();
      // One storage event prevents another tab from creating a competing replacement key.
      if (!getKeys(store, true)) localStorage.removeItem(store);
      // Keep only the deletion receipt while an offline mutation is awaiting confirmation.
      const receipt = `${store}.erase.${token}`;
      localStorage.setItem(receipt, "pending");
    },
  };
}

export function usePrefs(client?: ConvexReactClient | null) {
  const [prefs, setPrefs] = useState<Preferences>(displayPrefs);
  const [status, setStatus] = useState<PreferenceStatus>(client ? "syncing" : "guest");
  const restart = useRef<(() => void) | null>(null);
  const session = useRef<Session | null>(null);
  const state = useRef(prefs);
  const apply = useCallback((value: Preferences) => {
    state.current = value;
    setPrefs(value);
    remember(value);
  }, []);

  useEffect(() => {
    if (!client) {
      setStatus("guest");
      return;
    }
    const store = `${accountKey}.${client.url}`;
    const start = () => {
      session.current?.close();
      const keys = getKeys(store);
      session.current = keys ? connect(client, store, keys, apply, setStatus) : null;
      if (!keys) setStatus("guest");
    };
    start();
    restart.current = start;
    const storageChanged = (event: StorageEvent) => {
      if (event.key !== store && event.key !== null) return;
      state.current = displayPrefs();
      setPrefs(state.current);
      start();
    };
    window.addEventListener("storage", storageChanged);
    return () => {
      window.removeEventListener("storage", storageChanged);
      session.current?.close();
      session.current = null;
      restart.current = null;
    };
  }, [client, apply]);

  const forgetProfile = useCallback(() => {
    if (!session.current) return;
    try {
      session.current.erase();
      restart.current?.();
    } catch {
      setStatus("offline");
    }
  }, []);

  const update = useCallback(
    (patch: Partial<Preferences>) => {
      // A previous opt-in does not authorize newly selected conditions.
      const added = patch.profile?.some((condition) => !state.current.profile.includes(condition));
      const accepted =
        added && patch.consent !== true ? { ...patch, profile: state.current.profile } : patch;
      const next = normalize({ ...state.current, ...accepted });
      // Retire the old decryption key immediately, even if consent is withdrawn while offline.
      const removed =
        patch.consent === false || state.current.profile.some((p) => !next.profile.includes(p));
      apply(next);
      if (removed) forgetProfile();
      session.current?.change(removed ? next : accepted);
    },
    [apply, forgetProfile],
  );

  const reset = useCallback(() => {
    state.current = defaults;
    setPrefs(defaults);
    try {
      localStorage.removeItem(displayKey);
    } catch {
      setStatus("offline");
    }
    forgetProfile();
  }, [forgetProfile]);
  return { prefs, update, reset, status };
}
