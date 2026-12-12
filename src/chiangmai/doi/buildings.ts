import * as T from "three";
import { type Geography, random, limit } from "./geo";

function windows() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = "#c4c9cf";
  ctx.fillRect(0, 1, 128, 4);
  for (const x of [9, 47, 86]) {
    ctx.fillStyle = "#839cae";
    ctx.fillRect(x, 15, 26, 30);
    ctx.fillStyle = "#526878";
    ctx.fillRect(x, 15, 26, 5);
    ctx.fillStyle = "#eae7e4";
    ctx.fillRect(x + 12, 16, 2, 29);
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

export function city(g: Geography) {
  const seed = random(986);
  const roofs = [
    0xa87964, 0x998475, 0xa0a9ae, 0xdbdad2, 0xbd6e53, 0xb55d44, 0x9e6a58, 0x8e9a9b, 0xa89a88, 0xb8b4a2,
    0xc1c5c4, 0xd09d77,
  ].map((v) => new T.Color(v));
  const walls = [0xf2e7d9, 0xe8e2cf, 0xded9cd, 0xf3f0dd, 0xd7d4c3, 0xd1c5b6, 0xb0c4c7].map(
    (v) => new T.Color(v),
  );
  const roofPos: number[] = [],
    roofColors: number[] = [],
    roofIndex: number[] = [];
  const wallPos: number[] = [],
    wallUv: number[] = [],
    wallColors: number[] = [],
    wallIndex: number[] = [];
  for (const [height, ...rings] of g.land.buildings) {
    const outline = rings[0];
    let x = 0,
      z = 0;
    const pts: T.Vector2[] = [];
    for (let i = 0; i < outline.length; i += 2) {
      const u = g.xpos(outline[i]),
        v = g.zpos(outline[i + 1]);
      pts.push(new T.Vector2(u, v));
      x += u;
      z += v;
    }
    if (pts.length < 3) continue;
    x /= pts.length;
    z /= pts.length;
    if (g.platforms.some((p) => Math.hypot(x - p.x, z - p.z) < p.inner)) continue;
    const area = Math.abs(T.ShapeUtils.area(pts));
    if (area < 23) continue;
    const holes = rings.slice(1).map((hole) => {
      const ring: T.Vector2[] = [];
      for (let i = 0; i < hole.length; i += 2)
        ring.push(new T.Vector2(g.xpos(hole[i]), g.zpos(hole[i + 1])));
      return ring;
    });
    const faces = T.ShapeUtils.triangulateShape(pts, holes);
    const top = g.y(x, z) + limit(height, 4, 110) * 1.42 + 1.5;
    const roof = roofs[(seed() * roofs.length) | 0];
    const wall = walls[(seed() * walls.length) | 0];
    const origin = roofPos.length / 3;
    const simple = pts.length === 4 && area < 1250 && holes.length === 0 && height < 13;
    for (const ring of [pts, ...holes]) {
      for (let j = 0; j < ring.length; j++) {
        const a = ring[j],
          b = ring[(j + 1) % ring.length];
        roofPos.push(a.x, top, a.y);
        roofColors.push(roof.r, roof.g, roof.b);
        const base = wallPos.length / 3;
        const floor = Math.min(top - 2, g.y(a.x, a.y) - 4, g.y(b.x, b.y) - 4);
        wallPos.push(a.x, floor, a.y, b.x, floor, b.y, b.x, top, b.y, a.x, top, a.y);
        const width = Math.max(1, Math.round(a.distanceTo(b) / 9)),
          rows = Math.max(1, Math.round((top - floor) / 5.4));
        wallUv.push(0, 0, width, 0, width, rows, 0, rows);
        for (const shade of [0.67, 0.67, 1, 1])
          wallColors.push(wall.r * shade, wall.g * shade, wall.b * shade);
        wallIndex.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    if (simple) {
      const rise = limit(Math.sqrt(area) * 0.19, 1.25, 5);
      for (let j = 0; j < 4; j++) {
        const a = pts[j],
          b = pts[(j + 1) % 4];
        const i = roofPos.length / 3;
        roofPos.push(a.x, top, a.y, x, top + rise, z, b.x, top, b.y);
        for (let k = 0; k < 3; k++) roofColors.push(roof.r, roof.g, roof.b);
        roofIndex.push(i, i + 1, i + 2);
      }
    } else {
      for (const [a, b, c] of faces) roofIndex.push(a + origin, c + origin, b + origin);
    }
  }
  const group = new T.Group();
  for (const [pos, colors, index, uv] of [
    [wallPos, wallColors, wallIndex, wallUv],
    [roofPos, roofColors, roofIndex, null],
  ] as const) {
    const geom = new T.BufferGeometry();
    geom.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geom.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    if (uv) geom.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geom.setIndex(index);
    geom.computeVertexNormals();
    const mesh = new T.Mesh(
      geom,
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, map: uv ? windows() : null }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
