export type XY = readonly [number, number];
export interface Land {
  bbox: [number, number, number, number];
  origin: XY;
  scale: number;
  buildings: [number, number[], ...number[][]][];
  water: number[][][];
  roads: [string, number[]][];
  landuse: [string, number[], ...number[][]][];
}
export const world = (lon: number, lat: number): XY => [(lon - 98.94) * 105390, (18.804 - lat) * 110700];
export const sites = {
  temple: world(98.921593, 18.804956),
  lake: world(98.950446, 18.80729),
  campus: world(98.953304, 18.796507),
  gate: world(98.954737, 18.808183),
  sala: world(98.953031, 18.806802),
};
export type Site = "campus" | "temple" | "lake";
export type View = Site | "view";
export const closeBounds = [98.893, 18.773, 98.984, 18.841] as const;
export const farBounds = [98.75, 18.682, 99.074, 18.94] as const;
export const directory = `${import.meta.env.BASE_URL}doi/`;
export const limit = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
export const smooth = (a: number, b: number, x: number) => {
  const t = limit((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function field(buffer: ArrayBuffer, cols: number, rows: number, box: readonly number[]) {
  const data = new Uint16Array(buffer);
  if (data.length !== cols * rows) throw Error("Elevation data unavailable");
  const [left, top] = world(box[0], box[3]);
  const [right, bottom] = world(box[2], box[1]);
  const width = right - left,
    depth = bottom - top;
  function elevation(x: number, z: number) {
    const fx = limit(((x - left) / width) * (cols - 1), 0, cols - 1.00001);
    const fz = limit(((z - top) / depth) * (rows - 1), 0, rows - 1.00001);
    const ix = Math.floor(fx),
      iz = Math.floor(fz),
      dx = fx - ix,
      dz = fz - iz;
    const i = iz * cols + ix;
    const a = data[i] * (1 - dx) + data[i + 1] * dx;
    const b = data[i + cols] * (1 - dx) + data[i + cols + 1] * dx;
    return ((a + (b - a) * dz) * 0.1 - 300) * 1.4;
  }
  return { left, top, right, bottom, width, depth, elevation };
}
export function geography(close: ArrayBuffer, far: ArrayBuffer, land: Land) {
  const near = field(close, 513, 401, closeBounds);
  const outer = field(far, 449, 353, farBounds);
  const [ox, oz] = world(...land.origin);
  const xpos = (u: number) => ox + (u * 105390) / land.scale;
  const zpos = (v: number) => oz - (v * 110700) / land.scale;
  const flat: [XY, number, number][] = [
    [sites.temple, 115, 208],
    [sites.campus, 55, 90],
    [sites.gate, 33, 65],
    [sites.sala, 32, 63],
  ];
  const platforms = flat.map(([[x, z], inner, end]) => ({
    x,
    z,
    inner,
    end,
    h: near.elevation(x, z) + 1,
  }));
  function y(x: number, z: number) {
    const edge = Math.min(x - near.left, near.right - x, z - near.top, near.bottom - z);
    if (edge <= 0) return outer.elevation(x, z);
    const h = near.elevation(x, z);
    if (edge < 200) {
      const a = outer.elevation(x, z);
      return a + (h - a) * smooth(0, 200, edge);
    }
    for (const p of platforms) {
      if (Math.abs(x - p.x) > p.end || Math.abs(z - p.z) > p.end) continue;
      return p.h + (h - p.h) * smooth(p.inner, p.end, Math.hypot(x - p.x, z - p.z));
    }
    return h;
  }
  return { near, outer, land, xpos, zpos, y, platforms };
}
export type Geography = ReturnType<typeof geography>;
