import { test } from "node:test";
import assert from "node:assert/strict";
import { airCache, stationRows } from "../server/air.ts";
import { stations, saved, districtAQI, parseLive } from "../src/chiangmai/data.ts";
import { plan, isOutdated } from "../src/chiangmai/rules.ts";
const payload = {
  stations: stations.map((st) => ({
    stationID: st.id,
    nameTH: st.name_th,
    AQILast: {
      date: "2026-12-12",
      time: "11:00",
      PM25: { value: "23.6", aqi: "111" },
      AQI: { aqi: "48" },
    },
  })),
};
test("coalesces requests and expires after five minutes", async () => {
  let now = 0,
    calls = 0;
  const read = airCache(
    async () => {
      calls++;
      return payload;
    },
    () => now,
  );
  const pair = await Promise.all([read(), read()]);
  assert.equal(pair[0].length, 6);
  assert.equal(calls, 1);
  now = 299999;
  await read();
  assert.equal(calls, 1);
  now = 300000;
  await read();
  assert.equal(calls, 2);
});
test("filters mismatched names and uses overall Thai index", () => {
  const rows = stationRows({
    stations: [...payload.stations.slice(0, 3), { ...payload.stations[3], nameTH: "Moved" }],
  });
  assert.equal(rows.length, 3);
  assert.equal(parseLive(rows).get("35t")?.aqi, 48);
});
test("never assigns values to unmonitored districts and omits hill station from city mean", () => {
  const data = saved("snapshot");
  assert.equal(districtAQI("5001", data), 47.5);
  assert.equal(districtAQI("5002", data), null);
  assert.equal(districtAQI("5001", saved("sim")), 134);
});
test("stale readings and profiles", () => {
  const now = Date.parse("2026-12-12T06:00:01Z");
  assert.ok(isOutdated("2026-12-12", "11:00", now));
  assert.equal(plan(3, "run", []).headline, "Shorten your outdoor run");
  assert.equal(plan(3, "run", ["older", "asthma"]).headline, "Move your run indoors");
});

import { dayICT, earn } from "../src/chiangmai/rewards.ts";
test("only one star per task per Bangkok day, tours never earn a real walk", () => {
  const start = Date.parse("2026-12-12T16:59:59Z");
  const initial = earn({ day: dayICT(start), completed: [] }, "tour", start);
  assert.deepEqual(earn(initial, "tour", start).completed, ["tour"]);
  assert.deepEqual(earn(initial, "family", start).completed, ["tour", "family"]);
  assert.deepEqual(earn(initial, "family", start + 1000).completed, ["family"]);
});
