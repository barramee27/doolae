import * as T from "three";
import { type Geography, limit, random, smooth } from "./geo";

export function terrain(g: Geography, phone: boolean, atlas: HTMLImageElement, grove: ArrayBuffer) {
  const group = new T.Group();
  const { near, outer, y } = g;

  const seed = random(83731);
  const trees: number[] = [];
  const foreground: number[] = [];
  const colors = [
    0x2a6244, 0x477645, 0x639241, 0x205b48, 0x397653, 0x538647, 0x346537, 0x709350, 0x779b50, 0x4e7943,
  ].map((n) => new T.Color(n));
  // The grove stores x/z offsets in fifths of a metre followed by the crown radius in cm.
  const points = new Uint16Array(grove);
  if (!points.length || points.length % 3 !== 0) throw Error("Canopy data unavailable");
  const step = phone ? 9 : 6;
  for (let i = 0; i < points.length; i += step) {
    const x = near.left + points[i] * 0.2,
      z = near.top + points[i + 1] * 0.2;
    const r = points[i + 2] * 0.01;
    const nearSite = g.platforms.some((p) => Math.abs(p.x - x) < 360 && Math.abs(p.z - z) < 360);
    const batch = nearSite ? foreground : trees;
    batch.push(x, y(x, z) + (nearSite ? 1.18 : 0.76) * r, z, r);
  }
  // Keep the extra foliage and trunks only near the four close-up views.
  function plant(batch: number[], detail: boolean) {
    const crown = new T.IcosahedronGeometry(1, detail ? 1 : 0);
    const pos = crown.getAttribute("position");
    crown.setAttribute("normal", pos.clone());
    const tones = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      const noise = detail ? Math.sin(49 * pos.getX(i) + 17 * pos.getY(i) - 29 * pos.getZ(i)) : 0;
      const light = 0.73 + pos.getY(i) * 0.49 + noise * 0.08;
      if (detail) {
        const n = 1 + noise * 0.17;
        pos.setXYZ(i, pos.getX(i) * n, pos.getY(i) * n, pos.getZ(i) * n);
      }
      tones.setXYZ(i, light, light, light * 0.88);
    }
    crown.setAttribute("color", tones);
    const canopy = new T.InstancedMesh(
      crown,
      new T.MeshLambertMaterial({ vertexColors: true }),
      batch.length / 4,
    );
    const trunks = detail
      ? new T.InstancedMesh(
          new T.CylinderGeometry(0.073, 0.125, 1.85, 5, 1, true),
          new T.MeshLambertMaterial({ color: 0x684930 }),
          batch.length / 4,
        )
      : null;
    const mat = new T.Matrix4();
    for (let i = 0; i < batch.length; i += 4) {
      const r = batch[i + 3];
      if (trunks) {
        mat.makeScale(r, r, r);
        mat.setPosition(batch[i], batch[i + 1] - r * 0.74, batch[i + 2]);
        trunks.setMatrixAt(i / 4, mat);
      }
      mat.makeRotationY(seed() * Math.PI);
      mat.scale(new T.Vector3(r, r * (0.87 + seed() * 0.39), r * (0.87 + seed() * 0.3)));
      mat.setPosition(batch[i], batch[i + 1], batch[i + 2]);
      canopy.setMatrixAt(i / 4, mat);
      canopy.setColorAt(i / 4, colors[Math.floor(seed() * colors.length)]);
    }

    canopy.castShadow = detail;
    group.add(canopy);
    if (trunks) group.add(trunks);
  }
  plant(trees, false);
  plant(foreground, true);
  const texture = new T.Texture(atlas);
  texture.needsUpdate = true;
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  function ground(core: boolean) {
    const bounds = core ? near : outer;
    const sw = core ? (phone ? 175 : 253) : 208;
    const sh = core ? (phone ? 138 : 198) : 162;
    const geom = new T.PlaneGeometry(bounds.width, bounds.depth, sw, sh);
    geom.rotateX(-Math.PI / 2);
    geom.translate(bounds.left + bounds.width / 2, 0, bounds.top + bounds.depth / 2);
    const pos = geom.getAttribute("position");
    const col = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      const h = y(x, z);
      const inner =
        x > near.left + 40 && x < near.right - 40 && z > near.top + 40 && z < near.bottom - 40;
      pos.setY(i, core ? h : h - (inner ? 60 : 6));
      if (!core) {
        const c = new T.Color(0x889977).lerp(new T.Color(0x39684c), smooth(40, 310, h));
        const f = 0.85 + seed() * 0.22;
        col.setXYZ(i, c.r * f, c.g * f, c.b * f);
      } else {
        const dx = (y(x + 24, z) - y(x - 24, z)) / 48,
          dz = (y(x, z + 24) - y(x, z - 24)) / 48;
        const n = limit(0.97 - 0.16 * (dx + dz) + seed() * 0.09, 0.68, 1.2);
        col.setXYZ(i, n, n, n);
      }
    }
    geom.setAttribute("color", col);
    geom.computeVertexNormals();
    const mesh = new T.Mesh(
      geom,
      new T.MeshLambertMaterial({ map: core ? texture : null, vertexColors: true }),
    );

    mesh.receiveShadow = core;
    return mesh;
  }
  group.add(ground(false), ground(true));
  return group;
}
