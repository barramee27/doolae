import * as T from "three";

export type Point = [number, number, number];
export const tau = 2 * Math.PI;
export const gold = 0xffba29,
  bright = 0xffdf68,
  amber = 0xd78419,
  bronze = 0xa1591a;
export const cream = 0xfff1d5,
  stone = 0xe6cfaa,
  timber = 0x592c27,
  red = 0xb6331e;
const metals = new Set([gold, bright, amber, bronze]);
const colors = new Map<number, T.Color>();

class Batch {
  positions: number[] = [];
  rgb: number[] = [];
  face(color: number, a: Point, b: Point, c: Point) {
    let shade = colors.get(color);
    if (!shade) {
      shade = new T.Color(color);
      colors.set(color, shade);
    }
    const { r, g, b: blue } = shade;
    this.positions.push(...a, ...b, ...c);
    this.rgb.push(r, g, blue, r, g, blue, r, g, blue);
  }
  create(gilded: boolean) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new T.Float32BufferAttribute(this.rgb, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      shadowSide: T.DoubleSide,
      metalness: gilded ? 0.32 : 0.02,
      roughness: gilded ? 0.29 : 0.83,
      emissive: gilded ? 0x5b2803 : 0x000000,
      emissiveIntensity: 0.6,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.name = gilded ? "Burnished brass and gold leaf" : "Stone, wood and tile";
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

// Authored in local coordinates, then baked into two opaque draw calls per landmark.
export class Model {
  private readonly plain = new Batch();
  private readonly metal = new Batch();
  finish(name: string) {
    const root = new T.Group();
    root.name = name;
    for (const b of [this.plain, this.metal])
      if (b.positions.length) root.add(b.create(b === this.metal));
    return root;
  }
  place(x: number, y: number, z: number, yaw: number, draw: () => void, scale = 1) {
    const plain = this.plain.positions.length,
      metal = this.metal.positions.length;
    draw();
    const s = scale * Math.sin(yaw),
      c = scale * Math.cos(yaw);
    for (const batch of [this.plain, this.metal]) {
      const a = batch.positions;
      for (let i = batch === this.plain ? plain : metal; i < a.length; i += 3) {
        const xx = a[i],
          zz = a[i + 2];
        a[i] = x + c * xx + s * zz;
        a[i + 1] = y + a[i + 1] * scale;
        a[i + 2] = z + c * zz - s * xx;
      }
    }
  }
  tri(color: number, a: Point, b: Point, c: Point) {
    const batch = metals.has(color) ? this.metal : this.plain;
    batch.face(color, a, b, c);
  }
  quad(color: number, a: Point, b: Point, c: Point, d: Point) {
    this.tri(color, a, b, c);
    this.tri(color, a, c, d);
  }
  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z + d / 2,
      b = z - d / 2,
      t = y + h / 2,
      u = y - h / 2;
    this.quad(color, [l, u, f], [r, u, f], [r, t, f], [l, t, f]);
    this.quad(color, [r, u, b], [l, u, b], [l, t, b], [r, t, b]);
    this.quad(color, [l, u, b], [l, u, f], [l, t, f], [l, t, b]);
    this.quad(color, [r, u, f], [r, u, b], [r, t, b], [r, t, f]);
    this.quad(color, [l, t, f], [r, t, f], [r, t, b], [l, t, b]);
    this.quad(color, [l, u, b], [r, u, b], [r, u, f], [l, u, f]);
  }
  beam(color: number, a: Point, b: Point, r: number, t = r, n = 5) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.0001) return;
    const flat = Math.hypot(dx, dz);
    const ux = flat ? -dz / flat : 1,
      uz = flat ? dx / flat : 0;
    const vx = (dy * uz) / len,
      vy = (dz * ux - dx * uz) / len,
      vz = (-dy * ux) / len;
    const vertex = (p: Point, radius: number, k: number): Point => {
      const angle = (tau * k) / n,
        m = radius * Math.cos(angle),
        s = radius * Math.sin(angle);
      return [p[0] + m * ux + s * vx, p[1] + s * vy, p[2] + m * uz + s * vz];
    };
    let c = vertex(a, r, 0),
      d = vertex(b, t, 0);
    for (let k = 1; k <= n; k++) {
      const e = vertex(a, r, k),
        f = vertex(b, t, k);
      if (t === 0) this.tri(color, c, e, b);
      else this.quad(color, c, e, f, d);
      c = e;
      d = f;
    }
  }
  pole(color: number, x: number, z: number, start: number, end: number, r: number, t = r, n = 8) {
    this.beam(color, [x, start, z], [x, end, z], r, t, n);
  }
  lathe(points: [number, number, number][], sides = 12, phase = Math.PI / sides, facets = false) {
    const pt = (i: number, p: [number, number, number]): Point => {
      const a = phase + (tau * i) / sides;
      return [p[1] * Math.sin(a), p[0], p[1] * Math.cos(a)];
    };
    for (let j = 1; j < points.length; j++) {
      const lo = points[j - 1],
        hi = points[j];
      for (let i = 0; i < sides; i++) {
        const color = facets && hi[2] === gold && i % 4 === 0 ? bright : hi[2];
        const a = pt(i, lo),
          b = pt(i + 1, lo),
          c = pt(i + 1, hi),
          d = pt(i, hi);
        if (hi[1] === 0) this.tri(color, a, b, c);
        else if (lo[1] === 0) this.tri(color, a, c, d);
        else this.quad(color, a, b, c, d);
      }
    }
  }
  disk(color: number, x: number, y: number, z: number, r: number, h: number, n = 16) {
    this.place(x, y, z, 0, () =>
      this.lathe(
        [
          [0, r, color],
          [h, r, color],
          [h, 0, color],
        ],
        n,
      ),
    );
  }
  oval(color: number, x: number, y: number, z: number, w: number, h: number, d: number, n = 7) {
    const vertex = (i: number, j: number): Point => {
      const a = (tau * i) / n,
        c = Math.cos((j * Math.PI) / 4);
      return [x + w * Math.sin(a) * c, y + h * Math.sin((j * Math.PI) / 4), z + d * Math.cos(a) * c];
    };
    for (let i = 0; i < n; i++) {
      this.tri(color, [x, y - h, z], vertex(i + 1, -1), vertex(i, -1));
      this.quad(color, vertex(i, -1), vertex(i + 1, -1), vertex(i + 1, 0), vertex(i, 0));
      this.quad(color, vertex(i, 0), vertex(i + 1, 0), vertex(i + 1, 1), vertex(i, 1));
      this.tri(color, vertex(i, 1), vertex(i + 1, 1), [x, y + h, z]);
    }
  }
}
