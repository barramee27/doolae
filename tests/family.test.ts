import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, observe, type Watch } from "../src/chiangmai/alerts/monitor.ts";
import { saved } from "../src/chiangmai/data.ts";
import { allowsDistance } from "../src/chiangmai/walk/distance.ts";
test("Only current live air may trigger family monitoring", () => {
  const now = Date.parse("2026-12-12T05:00:00Z");
  const values = saved("snapshot");
  assert.ok(fresh("live", values, "35t", now));
  assert.equal(fresh("live", values, "35t", now + 3600001), null);
  assert.equal(fresh("snapshot", values, "35t", now), null);
  assert.equal(fresh("sim", saved("sim"), "35t", now), null);
});
test("Crossing 101 alerts once even if corrected in the same hour", () => {
  const start: Watch = { station: "35t", browser: true, last: null, observed: null };
  const initial = { aqi: 100, stamp: "2026-12-12 11:00" };
  const low = observe(start, initial);
  assert.ok(low);
  const high = { aqi: 101, stamp: "2026-12-12 12:00" };
  const alert = observe(low, high);
  assert.ok(alert);
  assert.deepEqual(alert.last, high);
  assert.equal(observe(alert, high), null);
  assert.equal(observe(alert, initial), null);
  const correction = observe(alert, { ...high, aqi: 103 });
  assert.equal(correction?.last?.aqi, 101);
});
test("AR distance mode is unavailable for expired, missing, high or simulated data", () => {
  for (const level of [null, 3, 4, -1]) assert.ok(!allowsDistance(level, false));
  for (const level of [0, 1, 2]) {
    assert.ok(allowsDistance(level, false));
    assert.ok(!allowsDistance(level, true));
  }
});
