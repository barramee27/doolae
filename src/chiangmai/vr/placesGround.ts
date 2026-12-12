import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Surface = "lawn" | "road" | "sandstone" | "brick" | "clay" | "slate";

const surfaces = {
  lawn: [0x73935d, 0, 8],
  road: [0x60646a, 0, 6],
  sandstone: [0xd7c09d, 8, 6],
  brick: [0xb27659, 16, 4],
  clay: [0xc7855c, 8, 4.8],
  slate: [0x88796a, 8, 4.8],
} as const;

export function seedRandom(value: number) {
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function paving(key: Surface) {
  const [tone, rows] = surfaces[key];
  const mat = new T.MeshStandardMaterial({
    color: tone,
    roughness: key === "sandstone" ? 0.69 : 0.92,
  });
  if (typeof document === "undefined") return mat;
  const c = document.createElement("canvas");
  const n = 512;
  c.width = c.height = n;
  const g = c.getContext("2d");
  if (!g) return mat;
  const random = seedRandom(tone);
  const base = `#${tone.toString(16)}`;
  g.fillStyle = base;
  g.fillRect(0, 0, n, n);
  if (rows) {
    const height = n / rows,
      width = height * (key === "brick" ? 2 : 1);
    for (let r = 0; r < rows; r++)
      for (let j = -1; j < n / width; j++) {
        const x = j * width + (r % 2 && key === "brick" ? width / 2 : 0),
          y = r * height;
        g.fillStyle = "rgba(57,43,31,.55)";
        g.fillRect(x, y, width, height);
        g.fillStyle = base;
        g.fillRect(x + 1.25, y + 1.25, width - 1.5, height - 1.5);
        g.fillStyle = "rgba(255,244,215,.4)";
        g.fillRect(x + 1.25, y + 1.25, width - 1.5, 0.92);
        g.fillRect(x + 1.25, y + 1.25, 0.73, height - 1.5);
        g.fillStyle = random() > 0.5 ? "rgba(255,242,188,.065)" : "rgba(78,55,36,.047)";
        g.fillRect(x + 2, y + 2, width - 3, height - 3);
      }
  } else if (key === "lawn") {
    for (let i = 0; i < 19000; i++) {
      g.fillStyle = i % 2 ? "#d6ed6e54" : "#1c472463";
      g.fillRect(random() * n, random() * n, random() * 2, random() * 6);
    }
  }
  const image = g.getImageData(0, 0, n, n);
  const pixels = image.data;
  for (let z = 0; z < n; z++) {
    const ripple = Math.sin((z * Math.PI) / 64) * 1.9 + Math.cos((z * Math.PI) / 128) * 2.4;
    for (let x = 0; x < n; x++) {
      const i = (z * n + x) * 4;
      const fleck =
        (random() - 0.5) * (rows ? 13 : 31) +
        ripple * Math.sin((x * Math.PI) / 32 + Math.sin((z * Math.PI) / 64));
      for (let a = 0; a < 3; a++) pixels[i + a] += fleck;
    }
  }
  g.putImageData(image, 0, 0);
  const texture = new T.CanvasTexture(c);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 6;
  texture.colorSpace = T.SRGBColorSpace;
  mat.color.set(0xffffff);
  mat.map = texture;
  return mat;
}

// World-space UVs keep stone joints aligned where paths meet. Bake one draw per material.
export class Ground {
  private batches = new Map<Surface, T.BufferGeometry[]>();
  private add(key: Surface, g: T.BufferGeometry, x: number, y: number, z: number) {
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    const pos = g.getAttribute("position"),
      uv = g.getAttribute("uv");
    const repeat = surfaces[key][2];
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / repeat, pos.getZ(i) / repeat);
    const batch = this.batches.get(key);
    if (batch) batch.push(g);
    else this.batches.set(key, [g]);
  }
  pad(key: Surface, x: number, z: number, width: number, depth: number, y: number) {
    this.add(key, new T.PlaneGeometry(width, depth), x, y, z);
  }
  ring(key: Surface, x: number, z: number, inner: number, outer: number, y: number) {
    this.add(key, new T.RingGeometry(inner, outer, 128), x, y, z);
  }
  install(root: T.Group) {
    for (const [key, list] of this.batches) {
      const mesh = new T.Mesh(mergeGeometries(list), paving(key));
      mesh.receiveShadow = true;
      mesh.name = key;
      root.add(mesh);
    }
    this.batches.clear();
  }
}
