import * as T from "three";
import { createCampus, createGate } from "../doi/models";
import { chedi, gallery, hall, roof } from "../doi/modelsLanna";
import {
  amber,
  bright,
  bronze,
  cream,
  gold,
  Model,
  type Point,
  red,
  stone,
  tau,
  timber,
} from "../doi/modelsMesh";
import { Ground, seedRandom } from "./placesGround";
import type { Place, Pose } from "./types";

const signs = [-1, 1];
const iron = 0x354244,
  slate = 0x675d59,
  wood = 0x9a5333,
  purple = 0x61398e;
const front = Math.PI / 2;

function woods(trees: Place["trees"], seed: number, x: number, z: number, minRadius: number) {
  const random = seedRandom(seed);
  for (let i = 0; i < 80; i++) {
    const a = random() * tau,
      r = minRadius + random() * (141 - minRadius);
    trees.push([x + Math.cos(a) * r, z + Math.sin(a) * r, 8 + random() * 17]);
  }
}

function bench(m: Model) {
  for (const s of signs) {
    m.box(iron, s * 0.81, 0.22, 0, 0.09, 0.44, 0.47);
    m.box(iron, s * 0.81, 0.62, -0.22, 0.067, 0.69, 0.077);
  }
  for (let i = -1; i <= 1; i++) {
    m.box(wood, 0, 0.489, 0.17 * i, 2.17, 0.08, 0.147);
    m.box(wood, 0, 0.803 + 0.139 * i, -0.191, 2.17, 0.111, 0.06);
  }
}

function lantern(m: Model) {
  m.disk(iron, 0, 0, 0, 0.19, 0.16, 8);
  m.pole(iron, 0, 0, 0.12, 3.2, 0.107, 0.047, 8);
  m.lathe(
    [
      [2.81, 0.124, bronze],
      [2.95, 0.114, amber],
      [3.1, 0.26, iron],
      [3.61, 0.34, 0xffefd3],
      [3.65, 0.43, amber],
      [3.86, 0.18, iron],
      [3.89, 0.21, gold],
      [4.36, 0, iron],
    ],
    6,
  );
  for (let j = 0; j < 6; j++) {
    const a = (tau * (j + 0.5)) / 6,
      c = Math.cos(a),
      s = Math.sin(a);
    m.beam(iron, [0.26 * s, 3.1, 0.26 * c], [0.34 * s, 3.61, 0.34 * c], 0.016, 0.016, 4);
  }
}

function faculty(m: Model, levels: number) {
  const h = levels * 3.6;
  m.box(0xcdba9d, 0, h / 2, 0, 31, h, 12);
  for (const dir of signs) {
    for (let row = 0; row < levels; row++) {
      const y = row * 3.6;
      m.box(0xffefcd, 0, y + 0.15, dir * 6.4, 32, 0.33, 2.9);
      m.box(0x997454, 0, y + 0.37, dir * 7.72, 32, 0.17, 0.15);
      m.box(0x34495c, 0, y + 1.96, dir * 6.04, 30, 2.44, 0.11);
      for (let j = -7; j <= 7; j++) {
        const x = 1.96 * j;
        m.box(j % 3 === 0 ? 0x729092 : 0x5d7983, x, y + 1.9, dir * 6.13, 1.89, 2.24, 0.04);
        m.box(0xfff4dc, x, y + 1.9, dir * 6.16, 0.055, 2.24, 0.04);
      }
      m.box(0xd7cfc1, 0, y + 1.36, dir * 7.61, 31, 0.1, 0.1);
    }
    for (let i = -4; i <= 4; i++) m.box(cream, i * 3.86, h / 2, dir * 7.4, 0.42, h, 0.45);
  }
  m.box(cream, 0, h, 0, 33, 0.45, 16.27);
  for (const s of signs) {
    m.quad(
      0xa9563d,
      [-16.65, h + 0.24, 8.38 * s],
      [16.65, h + 0.24, 8.38 * s],
      [11, h + 3.1, 0],
      [-11, h + 3.1, 0],
    );
    m.tri(0x8b4a37, [16.65 * s, h + 0.24, 8.38], [16.65 * s, h + 0.24, -8.38], [11 * s, h + 3.1, 0]);
  }
  m.box(0x743a2e, 0, h + 3.16, 0, 22.2, 0.23, 0.28);
}

function letters(m: Model) {
  // Freestanding block letters in CMU purple, backed by a narrow brass edge.
  m.box(slate, 0, 0.38, 0, 9.36, 0.76, 1.52);
  m.box(cream, 0, 0.819, 0, 9.44, 0.155, 1.6);
  for (const [color, pad, z] of [
    [amber, 0.095, 0],
    [purple, 0, 0.127],
  ]) {
    const block = (x: number, y: number, w: number, h: number) =>
      m.box(color, x, y + 0.91, z, w + pad, h + pad, 0.44);
    block(-3.95, 1, 0.435, 2);
    for (const y of [0.22, 1.78]) block(-2.97, y, 1.96, 0.44);
    for (const x of [-1.03, 1.03, 2.1, 3.95]) block(x, 1, 0.45, 2);
    block(3.01, 0.22, 1.89, 0.44);
    for (const side of signs) {
      m.beam(color, [side * 1, 2.75, z], [0, 1.64, z], 0.29 + pad, 0.29 + pad, 6);
    }
  }
}

function flag(m: Model, thai: boolean) {
  m.pole(iron, 0, 0, 0, 7.48, 0.083, 0.039);
  m.oval(gold, 0, 7.47, 0, 0.091, 0.127, 0.091);
  const colors = thai
    ? [0xb51f38, 0xfffaec, 0x25366c, 0x25366c, 0xfffaec, 0xb51f38]
    : [gold, purple, purple, purple, purple, gold];
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 7; j++) {
      const p = (x: number, y: number): Point => [
        x * 0.288,
        7.37 - y * 0.203 - x * 0.05,
        0.15 * Math.sin(x * 1.16),
      ];
      m.quad(colors[i], p(j, i), p(j + 1, i), p(j + 1, i + 1), p(j, i + 1));
    }
}

function campusGround(root: T.Group, m: Model) {
  const g = new Ground();
  g.pad("lawn", 0, 0, 320, 320, -0.048);
  g.pad("road", 7, -33, 238, 11, -0.024);
  g.pad("road", 7, -81, 11, 110, -0.0245);
  g.ring("road", 7, -33, 21.2, 29.8, -0.016);
  g.ring("slate", 7, -33, 12.56, 21.9, -0.011);
  g.ring("sandstone", 7, -33, 13.24, 21.45, -0.009);
  g.ring("brick", 7, -33, 14.22, 14.85, -0.008);
  g.ring("brick", 7, -33, 19.82, 20.48, -0.008);
  g.pad("sandstone", 0.4, 22, 9.4, 79, -0.005);
  g.pad("brick", 0.4, 22, 6.1, 79, -0.004);
  g.pad("sandstone", 0.4, 22, 5.52, 79, -0.002);
  g.pad("sandstone", 0, -12, 35, 15, -0.003);
  g.pad("brick", 0, -5.4, 35, 0.51, -0.001);
  g.pad("sandstone", 8.85, -6.5, 7.7, 13.55, -0.004);
  g.install(root);
  for (let i = 0; i < 96; i++) {
    const a = (i * tau) / 96;
    m.place(7, -0.008, -33, a, () => {
      if (i % 2 === 0) m.box(0xece3c0, 0, 0, 25.68, 1.71, 0.014, 0.11);
      m.box(0xebe5d9, 0, 0.048, 21.8, 1.44, 0.11, 0.31);
      if (Math.abs(Math.cos(a)) > 0.24) m.box(0xe5d9b8, 0, 0.04, 29.86, 1.97, 0.15, 0.34);
    });
  }
  for (let i = -10; i <= 10; i++) {
    if (Math.abs(i) > 2) m.box(0xf2e7bf, 7 + i * 12, -0.016, -33, 3.87, 0.02, 0.114);
  }
}

export function campus(): Place {
  const root = new T.Group(),
    m = new Model();
  root.name = "Chiang Mai University · garden walk";
  const trees: Place["trees"] = [],
    beds: Place["beds"] = [];
  campusGround(root, m);
  const gate = createGate(),
    clock = createCampus();
  gate.scale.setScalar(0.72);
  gate.position.set(-6.35, 0, -16.5);
  clock.position.set(7, -0.08, -33);
  root.add(clock, gate);
  m.place(7, 0.34, -22.08, 0, () => letters(m), 0.913);
  for (const s of signs) {
    m.place(-6.35 + s * 8.19, 0, -16.26, s < 0 ? 0 : Math.PI, () => flag(m, s < 0));
    m.place(7 + 46 * s, 0, -7, -s * front, () => faculty(m, s === 1 ? 3 : 4));
    m.place(7 + 47 * s, 0, -55, -s * front, () => faculty(m, 3));
    m.place(7 + s * 21, 0, -79, 0, () => faculty(m, 3));
    m.place(7 + s * 25, 0, 33, Math.PI, () => faculty(m, 2));
    for (let j = 0; j < 6; j++) {
      const z = -2.4 + j * 9.8;
      m.place(0.4 + s * 4.38, 0, z + 5.83, 0, () => lantern(m));
      m.place(0.4 + s * 4.08, 0, z + 2.96, -s * front, () => bench(m));
      trees.push([0.4 + s * 6.37, z + 2.36, 10 + ((j * 3) % 5)]);
      if (j < 3) for (let i = 0; i < 3; i++) beds.push([0.4 + s * 5.31, z + i * 3.12, 1.14]);
    }
    for (let j = 0; j < 5; j++) {
      trees.push([s * (19 + j * 3.5), -6 + (j % 2) * 3.1, 10 + j * 1.38]);
      trees.push([7 + s * 33.4, -18 + j * 7, 10 + 1.8 * (j % 3)]);
    }
  }
  const random = seedRandom(361);
  for (let i = 0; i < 23; i++) {
    const a = (tau * i) / 23,
      c = Math.cos(a),
      s = Math.sin(a);
    if (c > 0.65 || Math.abs(c) < 0.16) continue;
    trees.push([7 + 31.88 * s, -33 + 31.88 * c, 9 + random() * 6.2]);
    m.place(7 + 21.03 * s, 0, -33 + 21.03 * c, a, () => lantern(m));
  }
  for (let i = 0; i < 11; i++) {
    beds.push([-15.29 + i * 1.64, -13.12, 0.89]);
  }
  for (let j = 0; j < 18; j++) {
    const a = (tau * j) / 18;
    beds.push([7 + 12.28 * Math.sin(a), -33 + 12.28 * Math.cos(a), 0.76]);
  }
  for (let j = 0; j < 6; j++) {
    beds.push([13.74, -6 + j * 1.87, 0.84]);
    beds.push([-15.47, -6 + j * 1.87, 0.9]);
  }
  woods(trees, 510, -6, -32, 60);
  root.add(m.finish("Avenue, campus and clock garden"));
  const stops: Pose[] = [
    [0, 10, 0.046, 0.131],
    [1, -5, 0.571, 0.054],
    [9, -13, 0.194, 0.298],
    [20, -18, 0.716, 0.328],
    [26, -30, 1.415, 0.339],
  ];
  function walkable(x: number, z: number) {
    if (z > -3.95 && z < 28 && Math.abs(x - 0.4) < 3.25) return true;
    if (z >= -12 && z <= -1 && x > -13.55 && x < 12.52) return true;
    if (z > -15.5 && z < -8.9 && x > 3.8 && x < 12.5) return true;
    const radius = Math.hypot(x - 7, z + 33);
    return radius > 13.7 && radius < 20.7 && !(x < 3.7 && z > -20.3);
  }
  return { root, spawn: stops[0], walkable, stops, trees, beds };
}

// Low-relief lotus petals follow the eight flat faces of the gilded drum.
function lotusBands(m: Model) {
  for (let n = 0; n < 8; n++)
    m.place(0, 0, 0, (n * Math.PI) / 4, () => {
      for (const [y, z] of [
        [1.88, 5.017],
        [3.02, 4.953],
      ]) {
        for (let j = -5; j <= 5; j++) {
          const x = j * 0.365;
          const center: Point = [x, y + 0.22, z + 0.106];
          const top: Point = [x, y + 0.534, z];
          const bottom: Point = [x, y, z];
          const left: Point = [x - 0.171, y + 0.181, z];
          const right: Point = [x + 0.171, y + 0.181, z];
          m.tri(bright, left, center, top);
          m.tri(gold, center, right, top);
          m.tri(amber, bottom, right, center);
          m.tri(gold, left, bottom, center);
        }
      }
    });
}

function templeHall(m: Model, w: number, l: number, major: boolean) {
  hall(m, w, l, major);
  const eave = major ? 4.4 : 3.56,
    z = l / 2 + 1.184,
    r = major ? 1 : 0.81;
  // Carved fan and a pair of tall lattice panels flanking each entrance.
  m.place(
    0,
    eave,
    z,
    0,
    () => {
      for (let i = 0; i <= 18; i++) {
        const a = (i * Math.PI) / 18,
          dx = Math.cos(a),
          dy = Math.sin(a);
        const outer = 1.71 + 0.49 * dy;
        m.quad(
          i % 2 === 0 ? gold : bright,
          [dx * 0.37, 0.26 + dy * 0.37, 0.012],
          [dx * 1.26 - 0.126 * dy, 0.26 + 1.26 * dy + 0.126 * dx, 0.072],
          [dx * outer, 0.26 + dy * outer, 0.02],
          [dx * 1.26 + 0.126 * dy, 0.26 + dy * 1.26 - 0.126 * dx, 0.072],
        );
      }
      m.oval(bright, 0, 0.31, 0.025, 0.32, 0.32, 0.13, 10);
      for (const side of signs) {
        for (let i = 0; i < 5; i++) {
          const x = (2.07 + i * 0.55) * side,
            h = 1.53 - i * 0.254;
          m.quad(
            gold,
            [x - 0.22, h * 0.56, 0.012],
            [x, 0.136, 0.026],
            [x + 0.22, h * 0.56, 0.012],
            [x, h, 0.026],
          );
        }
      }
    },
    r,
  );
  for (const side of signs) {
    const x = side * w * 0.302,
      doorZ = l / 2 - 0.27;
    m.box(timber, x, 2.17, doorZ, 1.26, 2.33, 0.18);
    m.box(red, x, 2.16, doorZ + 0.095, 1.11, 2.14, 0.058);
    for (let i = -2; i <= 2; i++) m.box(gold, x + i * 0.22, 2.16, doorZ + 0.136, 0.048, 2.15, 0.05);
    for (const y of [1.06, 3.26]) m.box(gold, x, y, doorZ + 0.157, 1.47, 0.148, 0.076);
  }
}

function templeGround(root: T.Group) {
  const g = new Ground();
  g.pad("lawn", 0, 0, 320, 320, -0.055);
  g.pad("sandstone", 0, 0, 69, 68, -0.025);
  g.pad("clay", 0, 0, 49, 43, -0.021);
  g.pad("slate", 0, 0, 38.6, 30.6, -0.019);
  g.pad("sandstone", 0, 0, 38, 30, -0.017);
  g.pad("slate", 0, 17.5, 7.44, 20, -0.015);
  g.pad("sandstone", 0, 17, 7, 21, -0.012);
  g.pad("clay", 0, 17, 5.35, 21, -0.009);
  g.pad("sandstone", 0, 17, 4.97, 21, -0.007);
  g.pad("clay", 0, 0, 19.8, 19.8, -0.005);
  g.pad("slate", 0, 0, 18.94, 18.94, -0.003);
  g.pad("sandstone", 0, 0, 18.5, 18.5, -0.001);
  for (const s of signs) {
    g.pad("clay", s * 14.15, 0, 4.4, 29.95, -0.015);
    g.pad("sandstone", s * 14.15, 0, 3.96, 29.96, -0.013);
    g.pad("slate", s * 10, 20, 10.8, 8, -0.014);
    g.pad("lawn", s * 10, 20, 10.26, 7.52, -0.012);
  }
  g.install(root);
}

function bellHouse(m: Model) {
  m.box(stone, 0, 0.22, 0, 4.11, 0.44, 4.11);
  m.box(cream, 0, 0.49, 0, 4.19, 0.16, 4.19);
  for (const s of signs)
    for (const j of signs) {
      m.pole(timber, 1.54 * s, 1.54 * j, 0.45, 4.55, 0.205, 0.165);
      for (const y of [0.52, 1.05, 3.84, 4.13]) m.disk(gold, 1.54 * s, y, 1.54 * j, 0.232, 0.19);
    }
  m.box(timber, 0, 4.43, 0, 4.55, 0.39, 4.52);
  m.lathe(
    [
      [1.24, 0.14, bronze],
      [1.86, 0.074, bronze],
      [1.8, 0.72, bronze],
      [1.76, 0.86, amber],
      [1.91, 0.86, gold],
      [2.06, 0.699, bronze],
      [3.39, 0.519, bronze],
      [3.45, 0.53, amber],
      [3.72, 0.27, bronze],
      [3.89, 0.129, gold],
      [4.53, 0.096, timber],
    ],
    20,
  );
  for (const h of [2.21, 2.28, 3.14, 3.2]) m.disk(gold, 0, h, 0, 0.73 - (h - 2) * 0.137, 0.036, 20);
  roof(m, 5.29, 5.29, 4.24, 2.24, true);
  roof(m, 4.69, 3.64, 5.12, 2.04, true);
}

function votive(m: Model) {
  m.lathe(
    [
      [0, 0.27, bronze],
      [0.09, 0.34, amber],
      [0.14, 0.36, gold],
      [0.28, 0.21, bronze],
      [0.51, 0.42, amber],
      [0.76, 0.45, bronze],
      [0.83, 0.47, gold],
      [0.945, 0.34, amber],
      [1, 0.43, gold],
      [1.04, 0, bronze],
    ],
    10,
  );
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12,
      x = 0.24 * Math.sin(a),
      z = 0.24 * Math.cos(a);
    m.beam(0x487040, [x, 1, z], [2.85 * x, 1.53, 2.85 * z], 0.121, 0.006, 4);
    m.oval(i % 3 === 1 ? 0xffb10f : 0xee670b, x * 1.26, 1.26, z * 1.26, 0.175, 0.197, 0.175, 5);
  }
  m.oval(0xffc122, 0, 1.44, 0, 0.237, 0.242, 0.237, 6);
}

function streamer(m: Model, color: number) {
  m.disk(cream, 0, 0, 0, 0.32, 0.26, 8);
  m.pole(timber, 0, 0, 0.21, 5.85, 0.063, 0.038);
  m.oval(gold, 0, 5.86, 0, 0.085, 0.15, 0.085);
  m.beam(gold, [-0.15, 5.44, 0], [1, 5.44, 0], 0.036, 0.036, 6);
  for (let i = 0; i < 4; i++) {
    const y = 5.45 - 0.69 * i;
    m.box(color, 0.496, y - 0.345, 0, 0.62, 0.69, 0.029);
    for (const q of signs) {
      m.box(gold, 0.496 + 0.302 * q, y - 0.345, 0, 0.045, 0.69, 0.044);
      const bottom: Point = [0.496, y - 0.66, q * 0.024],
        top: Point = [0.496, y - 0.035, q * 0.024];
      m.quad(bright, top, [0.742, y - 0.345, q * 0.024], bottom, [0.25, y - 0.345, q * 0.024]);
      m.quad(
        color,
        [0.496, y - 0.168, q * 0.026],
        [0.627, y - 0.345, q * 0.026],
        [0.496, y - 0.524, q * 0.026],
        [0.365, y - 0.345, q * 0.026],
      );
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = 0.2 + i * 0.098;
    m.pole(i % 2 ? gold : color, x, 0, 2.16 + 0.119 * Math.abs(3 - i), 2.69, 0.019, 0.047, 5);
  }
}

function railing(m: Model) {
  m.box(cream, 0, 0.231, 0, 0.57, 0.462, 8.9);
  m.box(amber, 0, 0.476, 0, 0.614, 0.092, 8.98);
  m.box(cream, 0, 0.795, 0, 0.48, 0.55, 8.8);
  m.box(gold, 0, 1.11, 0, 0.58, 0.13, 8.9);
  for (let i = -4; i <= 4; i++) {
    m.box(red, 0, 0.791, i, 0.495, 0.48, 0.866);
    for (const q of signs) {
      const x = 0.252 * q;
      m.quad(bright, [x, 0.565, i], [x, 0.791, i + 0.336], [x, 1.02, i], [x, 0.791, i - 0.336]);
    }
    m.pole(gold, 0, i, 1.18, 1.46, 0.114, 0, 6);
  }
  for (const q of signs) {
    m.box(cream, 0, 0.67, 4.45 * q, 0.714, 1.34, 0.74);
    m.box(gold, 0, 1.39, 4.45 * q, 0.811, 0.12, 0.83);
    m.oval(amber, 0, 1.62, 4.45 * q, 0.217, 0.24, 0.217);
    m.pole(gold, 0, 4.45 * q, 1.74, 2.24, 0.178, 0);
  }
}

export function temple(): Place {
  const root = new T.Group(),
    m = new Model();
  root.name = "Wat Phra That Doi Suthep · chedi courtyard";
  const trees: Place["trees"] = [],
    beds: Place["beds"] = [];
  templeGround(root);
  chedi(m);
  lotusBands(m);
  for (const s of signs) {
    m.place(s * 32, 0, 0, s < 0 ? Math.PI : 0, () => gallery(m, 64));
    m.place(0, 0, s * 32, -s * front, () => gallery(m, 60));
    m.place(s * 27.38, 0, 0, -s * front, () => templeHall(m, 11.55, 13.52, true));
    m.place(s * 14, 0, 20.65, Math.PI, () => bellHouse(m));
    m.place(s * 16.23, 0, -20, 0, () => templeHall(m, 8.7, 10.4, false));
    m.place(s * 3.86, 0, 20, 0, () => railing(m));
    for (let i = 0; i < 3; i++) {
      m.place(s * 4.81, 0, 15.62 + i * 4.395, s > 0 ? 0 : Math.PI, () =>
        streamer(m, [red, 0x166481, 0xa82028][i]),
      );
    }
    for (let i = 0; i < 5; i++) beds.push([s * 6.28, 16.92 + i * 1.54, 1.08]);
    for (let i = 0; i < 4; i++) beds.push([s * (8.2 + 1.98 * i), 16.94, 1.13]);
    for (const [x, z, h] of [
      [9.69, 20.28, 11],
      [24, 17, 16],
      [23, -12.08, 10.8],
      [9.16, -19.38, 10.13],
      [26, -23, 16],
      [22, 25, 14],
    ])
      trees.push([s * x, z, h]);
    for (const q of signs) {
      m.place(s * 6.15, 0, q * 8.48, 0, () => votive(m));
      m.place(s * 8.48, 0, q * 6.15, 0, () => votive(m));
      m.place(s * 2.14, 0, q * 8.48, 0, () => votive(m));
      m.place(s * 8.48, 0, q * 2.14, 0, () => votive(m));
      m.place(s * 18.38, 0, q * 13.21, 0, () => lantern(m));
    }
  }
  m.place(0, 0, -22.24, 0, () => templeHall(m, 12, 14.29, true));
  m.place(0, 0, 29.05, Math.PI, () => templeHall(m, 7.5, 4.93, false));
  woods(trees, 438, 0, 0, 38);
  root.add(m.finish("Gilded chedi and Lanna cloisters"));
  const stops: Pose[] = [
    [0, 23, 0, 0.31],
    [0, 12, 0, 0.537],
    [9.7, 14.2, 0.599, 0.385],
    [17, 5, 1.26, 0.376],
    [17, -10, 2.105, 0.336],
  ];
  function walkable(x: number, z: number) {
    if (Math.abs(x) < 3.17 && z >= 14 && z < 24.2) return true;
    return (
      Math.abs(x) < 18.46 &&
      z > -12.57 &&
      z < 14.61 &&
      Math.max(Math.abs(x), Math.abs(z)) > 9.34 &&
      !(Math.abs(x) > 17.77 && z > 12.6)
    );
  }
  return { root, spawn: stops[0], walkable, stops, trees, beds };
}
