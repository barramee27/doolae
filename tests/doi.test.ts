import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Land } from "../src/chiangmai/doi/geo.ts";

const asset = (file: string) => readFileSync(new URL(`../public/doi/${file}`, import.meta.url));
const near = [98.893, 18.773, 98.984, 18.841] as const;
const outer = [98.75, 18.682, 99.074, 18.94] as const;

test("Doi Suthep and basin grids are north-first little-endian decimetres", () => {
  for (const [file, cols, rows, bounds] of [
    ["doi.bin", 513, 401, near],
    ["basin.bin", 449, 353, outer],
  ] as const) {
    const bytes = asset(file);
    assert.equal(bytes.length, cols * rows * 2, file);
    const [west, south, east, north] = bounds;
    function metres(lon: number, lat: number) {
      const col = Math.round(((lon - west) / (east - west)) * (cols - 1));
      const row = Math.round(((north - lat) / (north - south)) * (rows - 1));
      return bytes.readUInt16LE(2 * (row * cols + col)) / 10;
    }
    const temple = metres(98.921593, 18.804956);
    const campus = metres(98.953304, 18.796507);
    assert.ok(temple > 950 && temple < 1150, `${file} temple elevation`);
    assert.ok(campus > 300 && campus < 400, `${file} campus elevation`);
  }
});

test("Canopy records contain in-bounds x/z offsets and positive crown radii", () => {
  const bytes = asset("grove.bin");
  assert.ok(bytes.length > 0 && bytes.length % 6 === 0);
  const width = (near[2] - near[0]) * 105390;
  const depth = (near[3] - near[1]) * 110700;
  for (let i = 0; i < bytes.length; i += 6) {
    assert.ok(bytes.readUInt16LE(i) <= Math.round(width * 5));
    assert.ok(bytes.readUInt16LE(i + 2) <= Math.round(depth * 5));
    assert.ok(bytes.readUInt16LE(i + 4) > 0);
  }
});

test("Land vectors use southwest microdegree offsets and drawable geometry", () => {
  const land: Land = JSON.parse(asset("land.json").toString("utf8"));
  assert.deepEqual(land.bbox, near);
  assert.deepEqual(land.origin, near.slice(0, 2));
  assert.equal(land.scale, 1_000_000);
  for (const layer of [land.buildings, land.water, land.roads, land.landuse]) {
    assert.ok(layer.length > 0);
  }
  function checkPath(path: number[], polygon: boolean) {
    assert.ok(path.length % 2 === 0 && path.length >= (polygon ? 6 : 4));
    let area = 0;
    for (let i = 0; i < path.length; i += 2) {
      const x = path[i],
        y = path[i + 1],
        j = (i + 2) % path.length;
      assert.ok(Number.isInteger(x) && x >= 0 && x <= 91000);
      assert.ok(Number.isInteger(y) && y >= 0 && y <= 68000);
      area += x * path[j + 1] - y * path[j];
    }
    if (polygon) assert.notEqual(area, 0);
  }
  function rings(paths: number[][]) {
    assert.ok(paths.length > 0);
    for (const path of paths) checkPath(path, true);
  }
  for (const [height, ...paths] of land.buildings) {
    assert.ok(Number.isFinite(height) && height > 0);
    rings(paths);
  }
  for (const paths of land.water) rings(paths);
  for (const [kind, ...paths] of land.landuse) {
    assert.ok(typeof kind === "string" && kind.length > 0);
    rings(paths);
  }
  for (const [kind, path] of land.roads) {
    assert.ok(typeof kind === "string" && kind.length > 0);
    checkPath(path, false);
  }
});
