import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { alertDelivery } from "../src/chiangmai/alerts/monitor.ts";

const source = readFileSync(new URL("../public/doolae-sw.js", import.meta.url), "utf8");
const familyTag = "doolae-family-air";
const now = Date.parse("2026-12-12T12:00:00+07:00");
function fixture() {
  let calls = 0;
  const notices: string[] = [];
  const env = {
    record: {
      enabled: true,
      mode: "live",
      station: "35t",
      thai: false,
      observed: { aqi: 87, stamp: "2026-12-12 10:00" },
    },
    grant: "granted",
    hasWindow: false,
    duringFetch: () => {},
    row: { id: "35t", aqi: 101, date: "2026-12-12", time: "11:00" },
  };
  type Handler = (event: { tag: string; waitUntil: (promise: Promise<void>) => void }) => void;
  const events = new Map<string, Handler>();
  const self = {
    Notification: { permission: "granted" },
    registration: {
      scope: "https://local.invalid/",
      periodicSync: { getTags: async () => [familyTag] },
      showNotification: async (title: string, options: { body: string }) =>
        notices.push(title + options.body),
    },
    navigator: { onLine: true, permissions: { query: async () => ({ state: env.grant }) } },
    clients: { matchAll: async () => (env.hasWindow ? [{ url: "https://local.invalid/#home" }] : []) },
    addEventListener: (name: string, handler: Handler) => events.set(name, handler),
  };
  const sandbox = {
    self,
    URL,
    AbortSignal,
    Date: class extends Date {
      static now() {
        return now;
      }
    },
    fetch: async (url: URL, options: RequestInit) => {
      calls++;
      assert.equal(url.href, "https://local.invalid/api/air");
      assert.equal(options.cache, "no-store");
      assert.equal(options.credentials, "omit");
      env.duringFetch();
      return Response.json([env.row]);
    },
    mockStore: async (update?: (value: typeof env.record) => typeof env.record | null) => {
      if (!update) return env.record;
      const result = update(env.record);
      if (result) env.record = result;
      return result;
    },
  };
  runInNewContext(`${source}\nfamilyRecord = mockStore;`, sandbox);
  async function tick() {
    let done: Promise<void> | undefined;
    events.get("periodicsync")?.({
      tag: familyTag,
      waitUntil: (promise) => {
        done = promise;
      },
    });
    await done;
  }
  return { env, self, tick, notices, calls: () => calls };
}

test("Mock periodic check uses fresh live data only once per crossing", async () => {
  const { env, tick, notices } = fixture();
  await tick();
  await tick();
  assert.equal(notices.length, 1);
  assert.match(notices[0], /Thai AQI 101/);
  assert.doesNotMatch(notices[0], /35t/);
  env.row.aqi = 70;
  env.row.time = "11:15";
  await tick();
  env.row.aqi = 101;
  env.row.time = "11:30";
  await tick();
  assert.equal(notices.length, 2);
});

test("Unsupported, offline, denied, unselected, open pages and non-live modes cannot poll", async () => {
  const { env, self, tick, notices, calls } = fixture();
  env.grant = "denied";
  await tick();
  env.grant = "granted";
  env.hasWindow = true;
  await tick();
  env.hasWindow = false;
  self.navigator.onLine = false;
  await tick();
  self.navigator.onLine = true;
  env.record.enabled = false;
  await tick();
  env.record.enabled = true;
  env.record.mode = "sim";
  await tick();
  env.record.mode = "snapshot";
  await tick();
  env.record.mode = "live";
  self.Notification.permission = "denied";
  await tick();
  self.Notification.permission = "granted";
  Reflect.deleteProperty(self.registration, "periodicSync");
  await tick();
  assert.equal(calls(), 0);
  assert.equal(notices.length, 0);
});

test("Late revocation, stale or mismatched station and open-during-fetch suppress notifications", async () => {
  const { env, tick, notices } = fixture();
  env.row.time = "09:59";
  await tick();
  env.row.time = "12:01";
  await tick();
  env.row.time = "11:00";
  env.row.id = "36t";
  await tick();
  env.row.id = "35t";
  env.duringFetch = () => {
    env.hasWindow = true;
  };
  await tick();
  env.hasWindow = false;
  env.duringFetch = () => {
    env.record.enabled = false;
  };
  await tick();
  assert.equal(notices.length, 0);
});

test("A hidden tab delivers only explicitly granted browser alerts, never banners", () => {
  assert.deepEqual(alertDelivery(false, true, true, "granted"), { banner: false, browser: true });
  assert.deepEqual(alertDelivery(true, false, false, "denied"), { banner: true, browser: false });
  assert.equal(alertDelivery(false, true, false, "granted").browser, false);
  assert.equal(alertDelivery(false, false, true, "granted").browser, false);
  assert.equal(alertDelivery(false, true, true, "denied").browser, false);
});
