import * as T from "three";

type Plant = [number, number, number];
type Random = () => number;
const TAU = Math.PI * 2;
const up = new T.Vector3(0, 1, 0);

function texture(size: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Cannot draw foliage textures");
  ctx.scale(size / 512, size / 512);
  paint(ctx);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

function stroke(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  u: number,
  v: number,
  w: number,
  color: string,
) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}

function bark(c: CanvasRenderingContext2D, rand: Random) {
  c.fillStyle = "#9b8771";
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2200; i++) {
    const x = rand() * 512,
      y = rand() * 590 - 78;
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(
      x + rand() * 9 - 4,
      y + 11,
      x + rand() * 5 - 3,
      y + 24,
      x + rand() * 7 - 3,
      y + 28 + rand() * 52,
    );
    c.lineWidth = 0.8 + rand() ** 3 * 7;
    c.strokeStyle = rand() > 0.53 ? "rgba(255,238,178,.17)" : "rgba(45,34,26,.23)";
    c.stroke();
  }
  for (let i = 0; i < 3700; i++) {
    c.fillStyle = i % 2 ? "#e9d9b63b" : "#362a264e";
    c.fillRect(rand() * 512, rand() * 512, rand() * 3, rand() * 8);
  }
}

// Draw a hierarchy of branches, compound leaf sprays and two-tone folded leaflets.
function canopy(c: CanvasRenderingContext2D, rand: Random) {
  const leaf = (x: number, y: number, angle: number, size: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(size, size);
    c.fillStyle = ["#77996a", "#91aa72", "#a8bc7c", "#b1ca89", "#859e6c"][Math.floor(rand() * 5)];
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-0.41, -0.3, -0.34, -0.74, 0.05, -1);
    c.bezierCurveTo(0.38, -0.7, 0.31, -0.26, 0, 0);
    c.fill();
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(0.04, -0.66, 0.05, -1);
    c.bezierCurveTo(0.38, -0.7, 0.31, -0.26, 0, 0);
    c.fillStyle = rand() < 0.5 ? "#ffffbd52" : "#3859354f";
    c.fill();
    c.restore();
  };
  for (let j = 0; j < 13; j++) {
    const a = (j - 6) / 6;
    let x = 256,
      y = 504;
    const endX = 250 + a * 197 + rand() * 22,
      endY = 65 + Math.abs(a) * 204 + rand() * 48;
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      const u = 256 + (endX - 256) * (1 - (1 - t) ** 1.7),
        v = 504 + (endY - 504) * t;
      stroke(c, x, y, u, v, 6 - 5 * t, "#807650");
      x = u;
      y = v;
      if (k < 2) continue;
      const dir = (k % 2 ? 1 : -1) * (0.15 + rand() * 0.96) + a * 0.3;
      const rad = 46 + rand() * 34;
      const dx = rad * Math.sin(dir),
        dy = -rad * Math.cos(dir);
      stroke(c, x, y, x + dx, y + dy, 1.7, "#91a672");
      for (let n = 1; n <= 4; n++)
        for (const sign of [-1, 1]) {
          leaf(
            x + (n * dx) / 4,
            y + (n * dy) / 4,
            dir + sign * (0.65 + rand() * 0.68),
            19 + rand() * 18,
          );
        }
      leaf(x + dx, y + dy, dir, 31);
    }
  }
  c.globalCompositeOperation = "source-atop";
  const shade = c.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, "#fff98d26");
  shade.addColorStop(0.5, "#16362117");
  shade.addColorStop(1, "#102c20a8");
  c.fillStyle = shade;
  c.fillRect(0, 0, 512, 512);
}

function palm(c: CanvasRenderingContext2D, rand: Random) {
  stroke(c, 256, 512, 256, 3, 11, "#839557");
  stroke(c, 252, 512, 255, 20, 3, "#dbe495");
  for (const side of [-1, 1])
    for (let i = 0; i < 43; i++) {
      const t = i / 43,
        y = 455 - t * 420;
      const x = side * (0.78 + rand() * 0.21) * 240 * Math.sin((0.11 + 0.87 * t) * Math.PI) ** 0.75;
      const endY = y - Math.min(y * 0.9, 47 + rand() * 76);
      c.beginPath();
      c.moveTo(256, y - 10);
      c.quadraticCurveTo(256 + x * 0.32, y - 14, 256 + x, endY);
      c.quadraticCurveTo(256 + x * 0.35, y + 14, 256, y + 9);
      c.fillStyle = i % 3 === 0 ? "#86a956" : i % 3 === 1 ? "#a6c470" : "#92b457";
      c.fill();
      stroke(c, 256, y, 256 + x * 0.72, y + (endY - y) * 0.63, 1, "#c7db7e");
    }
}

function flowers(c: CanvasRenderingContext2D, rand: Random) {
  for (let i = 0; i < 23; i++) {
    const a = i * 2.4;
    const r = 147 * Math.sqrt(1 - i / 23);
    const x = 256 + Math.cos(a) * r,
      y = 233 + Math.sin(a) * r;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    for (let j = 0; j < 5; j++) {
      c.rotate(TAU / 5);
      const paint = c.createLinearGradient(0, 0, 0, -59);
      paint.addColorStop(0, "#9f706b");
      paint.addColorStop(1, rand() < 0.5 ? "#fffef4" : "#f5e3eb");
      c.fillStyle = paint;
      c.beginPath();
      c.ellipse(0, -32, 25, 33, 0.2, 0, TAU);
      c.fill();
      stroke(c, 0, -7, 0, -39, 1.8, "#ffffffaa");
    }
    c.fillStyle = "#fff1af";
    c.beginPath();
    c.arc(0, 0, 9, 0, TAU);
    c.fill();
    c.restore();
  }
}

// The curved rachis rises from the stem then bends down. Width also folds
// across the midrib so the leaf has depth from low viewing angles.
function blade(isPalm: boolean) {
  const rows = isPalm ? 7 : 4,
    shape = new T.BufferGeometry();
  const vertices: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    colors: number[] = [];
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const width = isPalm ? 0.5 : 0.5 * (Math.sin(t * Math.PI) ** 0.67 + 0.003);
    for (let i = -1; i <= 1; i++) {
      const ridge = i === 0 ? 0 : width * (isPalm ? 0.28 : 0.34);
      const rise = Math.sin(t * Math.PI * 0.88) * (isPalm ? 0.55 : 0.68);
      vertices.push(width * i, rise - ridge + (isPalm ? -0.66 : 0.34) * t, t);
      const shade = 0.38 + 0.62 * t ** 0.55;
      colors.push(shade * (i === 0 ? 1.15 : 0.87), shade, shade * 0.92);
      uv.push((i + 1) / 2, t);
      if (row > 0 && i < 1) {
        const n = (row - 1) * 3 + i + 1;
        index.push(n, n + 3, n + 1, n + 1, n + 3, n + 4);
      }
    }
  }
  shape.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  shape.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  shape.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

class Batch {
  private matrices: T.Matrix4[] = [];
  private colors: T.Color[] = [];
  constructor(
    readonly geometry: T.BufferGeometry,
    readonly material: T.Material,
  ) {}
  add(origin: T.Vector3, rotation: T.Quaternion, size: T.Vector3, tint: T.Color) {
    this.matrices.push(new T.Matrix4().compose(origin, rotation, size));
    this.colors.push(tint);
  }
  build(group: T.Group, name: string, cast: boolean) {
    if (!this.matrices.length) {
      this.geometry.dispose();
      this.material.dispose();
      return;
    }
    const mesh = new T.InstancedMesh(this.geometry, this.material, this.matrices.length);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    this.matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, this.colors[i]);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
}

function cutouts(map: T.Texture, vertexColors = false) {
  return new T.MeshLambertMaterial({
    map,
    vertexColors,
    alphaTest: 0.35,
    side: T.DoubleSide,
  });
}
const turn = (yaw: number, pitch = 0, roll = 0) =>
  new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, roll, "YXZ"));
const offset = (p: T.Vector3, a: number, r: number, h: number) =>
  new T.Vector3(p.x + Math.sin(a) * r, p.y + h, p.z + Math.cos(a) * r);

export function greenery(trees: readonly Plant[], beds: readonly Plant[], mobile: boolean): T.Group {
  const group = new T.Group();
  group.name = "Ang Kaew gardens";
  if (!trees.length && !beds.length) return group;
  let seed = 813541;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const timber = new T.CylinderGeometry(0.69, 1, 1, mobile ? 7 : 10, 1, true).translate(0, 0.5, 0);
  const wood = new Batch(timber, new T.MeshLambertMaterial({ map: texture(256, (c) => bark(c, rand)) }));
  const spray = new T.PlaneGeometry(1, 1, 2, 2).translate(0, 0.5, 0);
  const verts = spray.getAttribute("position");
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i),
      y = verts.getY(i);
    verts.setZ(i, (0.5 - y) * x * 0.31 + 0.12 * Math.sin(Math.PI * y) - 0.19 * x * x);
  }
  spray.computeVertexNormals();
  const leaves = new Batch(spray, cutouts(texture(mobile ? 384 : 512, (c) => canopy(c, rand))));
  const fronds = new Batch(
    blade(true),
    cutouts(
      texture(512, (c) => palm(c, rand)),
      true,
    ),
  );
  const shrubs = new Batch(
    blade(false),
    new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
  );
  const blossom = new Batch(new T.PlaneGeometry(1, 1), cutouts(texture(256, (c) => flowers(c, rand))));
  function stem(a: T.Vector3, b: T.Vector3, r: number, tint: T.Color) {
    const delta = b.clone().sub(a);
    const length = delta.length();
    const rot = new T.Quaternion().setFromUnitVectors(up, delta.normalize());
    wood.add(
      a.clone().addScaledVector(delta, -r * 0.24),
      rot,
      new T.Vector3(r, length + r * 0.62, r),
      tint,
    );
  }
  function tuft(p: T.Vector3, size: number, angle: number, tint: T.Color, number: number) {
    for (let i = 0; i < number; i++) {
      const a = angle + i * 2.4;
      const sy = size * (0.8 + rand() * 0.43);
      leaves.add(
        p,
        turn(a, 0.18 + rand() * 0.98, rand() * 0.4 - 0.2),
        new T.Vector3(size * (1.18 + rand() * 0.42), sy, size),
        tint.clone().multiplyScalar(0.74 + rand() * 0.44),
      );
    }
  }
  for (const [x, z, h] of trees) {
    if (!(h > 0)) continue;
    const base = new T.Vector3(x, 0, z);
    const isPalm = h >= 4 && rand() < 0.16;
    const a = rand() * TAU;
    const radius = h * (isPalm ? 0.016 : 0.026 + rand() * 0.009);
    const color = new T.Color(isPalm ? 0xe7dbbf : 0xc4baaf).multiplyScalar(0.66 + rand() * 0.33);
    const green = new T.Color([0xb3cb8e, 0x9ac497, 0xbad889, 0xcddb8c][Math.floor(rand() * 4)]);
    // Sparse outer groves use one trunk and a crown of wider sprays.
    if (Math.hypot(x, z) > (mobile ? 44 : 63)) {
      const hub = offset(base, a, h * 0.03, h * 0.56);
      stem(base, hub, h * 0.031, color);
      for (let i = 0; i < 5; i++) {
        const dir = a + i * 2.399;
        const fork = offset(hub, dir, h * 0.155, h * (0.04 + rand() * 0.1));
        stem(hub, fork, h * 0.013, color);
        tuft(fork, h * 0.37, dir, green, mobile ? 2 : 3);
      }
      continue;
    }
    const elbow = offset(base, a, h * 0.022, h * (isPalm ? 0.46 : 0.19));
    const split = offset(elbow, a + 0.35, h * 0.018, h * (isPalm ? 0.43 : 0.21));
    stem(base, elbow, radius * 1.2, color);
    stem(elbow, split, radius * 0.93, color);
    if (isPalm) {
      for (let n = 0; n < (mobile ? 15 : 22); n++) {
        const t = n / (mobile ? 15 : 22);
        const size = h * (0.26 + rand() * 0.16) * (1 - 0.36 * t);
        fronds.add(
          split,
          turn(a + n * 2.399, t * 1.24 - 0.27, rand() * 0.38 - 0.19),
          new T.Vector3(size * 0.37, size * 0.57, size),
          new T.Color(0xa2bc75).multiplyScalar(0.64 + t * 0.56),
        );
      }
      continue;
    }
    for (let i = 0; i < 6; i++) {
      const dir = a + i * 2.399;
      stem(
        offset(base, dir, radius * (1.65 + rand() * 0.65), -0.02),
        offset(base, a, h * 0.009, radius * 3.8),
        radius * 0.61,
        color,
      );
    }
    const wide = rand() > 0.47;
    const reach = h * (wide ? 0.245 : 0.163);
    const n = mobile ? 5 : 6;
    for (let i = 0; i < n; i++) {
      const dir = a + i * 2.399 + rand() * 0.22;
      const branch = offset(split, dir, reach * (0.4 + rand() * 0.35), h * (0.105 + rand() * 0.128));
      const fork = split.clone().lerp(elbow, rand() * 0.57);
      stem(fork, branch, radius * (0.46 + rand() * 0.23), color);
      const ends = 3;
      for (let j = 0; j < ends; j++) {
        const angle = dir + (j - (ends - 1) / 2) * 0.88;
        const tip = offset(branch, angle, reach * (0.47 + rand() * 0.62), h * (0.06 + rand() * 0.124));
        stem(branch, tip, radius * 0.31, color);
        tuft(tip, h * (0.227 + rand() * 0.079), angle, green, mobile ? 3 : 4);
      }
    }
    const apex = offset(split, a + 2, h * 0.025, h * 0.318);
    stem(split, apex, radius * 0.58, color);
    tuft(apex, h * 0.265, a, green, 7);
  }
  for (const [x, z, r] of beds) {
    if (!(r > 0)) continue;
    const base = new T.Vector3(x, 0, z);
    const clusters = Math.min(mobile ? 7 : 12, Math.max(3, Math.ceil(r * 6)));
    const flower = rand() < 0.35;
    const petal = new T.Color([0xff8ba2, 0xffb3cd, 0xd9baff, 0xffd86a][Math.floor(rand() * 4)]);
    for (let j = 0; j < clusters; j++) {
      const angle = j * 2.399 + x;
      const p = offset(base, angle, 0.76 * r * Math.sqrt(j / clusters), 0.007);
      const size = Math.min(0.77, r * (0.48 + rand() * 0.28)) * (j === 0 ? 1.18 : 0.84);
      const count = mobile ? 9 : 14;
      const tone = new T.Color(
        [0x4d954d, 0x759f3a, 0x338156, 0x94b754, 0x6fa951][Math.floor(rand() * 5)],
      );
      for (let i = 0; i < count; i++) {
        const len = size * (0.65 + rand() * 0.42);
        shrubs.add(
          p,
          turn(angle + i * 2.399, (0.56 * i) / count - 0.2, rand() * 0.58 - 0.29),
          new T.Vector3(len * (0.21 + rand() * 0.18), len * 0.87, len),
          tone.clone().multiplyScalar(0.64 + rand() * 0.42),
        );
      }
      if (j % 3 === 0) tuft(p, size, angle, new T.Color(0xacd387), 4);
      if (flower && j % 2 === 0) {
        const flowerPoint = offset(p, angle, size * 0.18, size * 0.975);
        stem(p, flowerPoint, 0.008, new T.Color(0x9bea72));
        for (let k = 0; k < 3; k++)
          blossom.add(
            flowerPoint,
            turn(angle + k * 2.1, -0.5, k * 0.6),
            new T.Vector3(size * 0.48, size * 0.43, 1),
            petal,
          );
      }
    }
  }
  wood.build(group, "Bark and branches", true);
  leaves.build(group, "Rain tree leaflets", true);
  fronds.build(group, "Palm crowns", true);
  shrubs.build(group, "Broad-leaf borders", !mobile);
  blossom.build(group, "Flower clusters", false);
  return group;
}
