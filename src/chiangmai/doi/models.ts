import * as T from "three";
import {
  Model,
  type Point,
  tau,
  gold,
  bright,
  amber,
  bronze,
  timber,
  cream,
  stone,
  red,
} from "./modelsMesh";
import { chedi, gallery, hall, roof } from "./modelsLanna";

const sides = [-1, 1];
const plum = 0x5c356f,
  chalk = 0xfffcf0,
  lintel = 0xb3a38f,
  iron = 0x304455;

function urn(m: Model, x: number, z: number) {
  m.place(x, 0, z, 0, () => {
    m.lathe(
      [
        [0, 0.42, bronze],
        [0.13, 0.52, amber],
        [0.19, 0.38, gold],
        [0.41, 0.32, bronze],
        [0.69, 0.7, amber],
        [0.83, 0.71, gold],
        [0.87, 0, bronze],
      ],
      9,
    );
    m.oval(0x306243, 0, 1.08, 0, 0.62, 0.42, 0.59, 6);
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6;
      m.oval(
        i % 2 ? 0xe44b32 : 0xffc94f,
        0.43 * Math.cos(a),
        1.36,
        0.43 * Math.sin(a),
        0.16,
        0.13,
        0.16,
        4,
      );
    }
  });
}

function elephant(m: Model) {
  const ivory = 0xf4eadb;
  for (const s of sides) {
    for (const d of sides) {
      m.pole(ivory, s * 0.37, d * 0.57, 0, 1.01, 0.209, 0.17, 6);
      m.disk(amber, s * 0.37, 0.1, d * 0.57, 0.21, 0.075, 6);
    }
    m.oval(0xe6d7c5, s * 0.53, 1.31, 0.74, 0.28, 0.46, 0.16);
    m.beam(chalk, [s * 0.22, 1.1, 1.02], [s * 0.29, 0.97, 1.63], 0.079, 0, 6);
    m.oval(iron, s * 0.288, 1.48, 1.21, 0.055, 0.049, 0.05, 5);
  }
  m.oval(ivory, 0, 1.09, 0, 0.65, 0.66, 0.94, 10);
  m.oval(chalk, 0, 1.36, 0.86, 0.52, 0.54, 0.49, 8);
  m.beam(ivory, [0, 1.27, 1.13], [0, 0.49, 1.45], 0.219, 0.115, 7);
  m.beam(ivory, [0, 0.49, 1.45], [0, 0.38, 1.8], 0.125, 0.093, 7);
  m.beam(ivory, [0, 0.38, 1.8], [0, 0.59, 1.94], 0.096, 0.069, 6);
  m.oval(plum, 0, 1.5, -0.12, 0.63, 0.306, 0.5);
  m.box(gold, 0, 1.11, -0.15, 1.306, 0.154, 0.83);
  m.box(plum, 0, 1.33, -0.15, 1.312, 0.31, 0.83);
  m.oval(gold, 0, 1.7, 1.12, 0.11, 0.17, 0.16);
}

function steps(m: Model) {
  for (let j = 0; j < 9; j++) {
    const h = 0.2 * (j + 1);
    m.box(stone, 0, h / 2, 32.8 - j * 0.412, 7, h, 0.425);
    m.box(cream, 0, h, 32.87 - j * 0.412, 7, 0.047, 0.37);
  }
  for (const s of sides) {
    const x = s * 3.41;
    m.box(lintel, x, 0.55, 32.55, 1.02, 1.1, 1.06);
    m.box(cream, x, 1.18, 32.55, 1.13, 0.23, 1.17);
    m.beam(0x16564e, [x, 1.33, 32.7], [x, 2.72, 29.17], 0.226, 0.2, 8);
    m.beam(gold, [x, 1.51, 32.7], [x, 2.89, 29.17], 0.08, 0.09, 7);
    for (let k = -3; k <= 3; k++) {
      const tip = [x + 0.24 * k, 2.93 - 0.14 * Math.abs(k), 32.84 - 0.07 * Math.abs(k)] as Point;
      m.beam(0x298772, [x, 1.28, 32.59], tip, 0.13, 0.11, 6);
      m.beam(gold, [tip[0], tip[1] - 0.26, tip[2]], tip, 0.157, 0.17, 6);
      m.beam(bright, tip, [tip[0] + 0.04 * k, tip[1] + 0.46, tip[2] - 0.22], 0.13, 0);
      m.beam(amber, tip, [tip[0], tip[1] - 0.11, tip[2] + 0.35], 0.137, 0.075);
    }
  }
}

function topiary(m: Model, x: number, z: number, scale: number) {
  m.place(
    x,
    0,
    z,
    0,
    () => {
      m.disk(0xb08762, 0, 0.02, 0, 1.14, 0.27, 10);
      m.disk(cream, 0, 0.23, 0, 1.22, 0.23, 10);
      m.disk(0x6c5540, 0, 0.43, 0, 1.08, 0.1, 10);
      m.pole(0x6a4931, 0, 0, 0.51, 3.28, 0.166, 0.13);
      for (const i of sides) {
        m.beam(0x705038, [0, 1.51, 0], [i * 0.68, 2.28, i * 0.35], 0.12, 0.1);
        m.oval(0x2c6843, i * 0.69, 2.31, i * 0.38, 0.82, 0.69, 0.86);
        m.oval(0x55843e, i * 0.72, 2.59, i * 0.38, 0.76, 0.5, 0.76);
      }
      m.oval(0x427745, 0.01, 3.51, -0.07, 1.15, 0.82, 1.09);
      m.oval(0x739a4a, 0.02, 3.82, -0.05, 1.06, 0.61, 0.98);
    },
    scale,
  );
}

function offerings(m: Model) {
  for (const s of sides) {
    for (const t of sides) {
      const x = s * 4.53,
        z = 8.51 * t;
      m.box(bronze, x, 0.21, z, 3.43, 0.42, 0.88);
      m.box(red, x, 0.53, z, 3.23, 0.24, 0.81);
      m.box(gold, x, 0.71, z, 3.45, 0.14, 0.94);
      for (let n = -3; n <= 3; n++) {
        const u = x + n * 0.435;
        m.pole(n % 2 === 0 ? gold : bright, u, z, 0.75, 1.17, 0.14, 0.19, 6);
        m.oval(n % 3 === 0 ? 0xc04427 : 0xffbe31, u, 1.26, z, 0.24, 0.29, 0.26, 5);
      }
    }
    for (const x of [-17.41, 17.41]) {
      m.box(stone, x, 0.28, s * 19.25, 4.52, 0.56, 2.4);
      m.box(0x68824d, x, 0.63, s * 19.25, 4.29, 0.17, 2.11);
      for (const d of sides) {
        m.pole(0x504030, x + d * 1.77, s * 19.25, 0.66, 3.34, 0.081, 0.071, 6);
        m.pole(gold, x + d * 1.77, s * 19.25, 3.23, 3.72, 0.19, 0.31, 6);
        m.pole(amber, x + d * 1.77, s * 19.25, 3.71, 4.06, 0.33, 0, 6);
      }
      m.disk(bronze, x, 0.68, s * 19.25, 1.07, 0.34, 10);
      m.disk(gold, x, 1, s * 19.25, 0.94, 0.23, 10);
      m.oval(bright, x, 1.79, s * 19.25, 0.63, 0.74, 0.63);
      m.pole(gold, x, s * 19.25, 2.38, 3.24, 0.32, 0);
    }
  }
}

function terrace(m: Model) {
  m.box(0x917963, 0, -2.75, -1.8, 73.92, 5.2, 62.28);
  m.box(lintel, 0, 0.25, -1.8, 74, 1.4, 62.4);
  m.box(stone, 0, 1.18, -1.8, 73.5, 0.5, 62.14);
  m.box(cream, 0, 1.58, -1.8, 74, 0.42, 62.6);
  m.box(0xd8b58d, 0, 1.816, -1.8, 72, 0.074, 60.35);
  m.box(0xffdbb3, 0, 1.868, 0, 54, 0.06, 46);
  for (let i = -6; i <= 6; i++) {
    m.box(0xe3bd93, 0, 1.898, i * 3.6, 50, 0.014, 0.035);
    m.box(0xe3bd93, i * 3.8, 1.899, 0, 0.035, 0.014, 44);
  }
  steps(m);
  for (const sign of sides) {
    {
      const x = sign * 36.25;
      m.box(cream, x, 2.13, -1.7, 0.42, 0.63, 61);
      m.box(amber, x, 2.51, -1.7, 0.51, 0.15, 61);
      for (let j = -8; j <= 7; j++) {
        m.box(cream, x, 2.39, j * 3.8, 0.69, 1.05, 0.72);
        m.pole(gold, x, j * 3.8, 2.91, 3.44, 0.26, 0, 5);
      }
    }
    m.box(cream, sign * 20, 2.16, 29, 31.94, 0.7, 0.5);
    m.box(amber, sign * 20, 2.56, 29, 31.94, 0.13, 0.58);
  }
  for (const x of [-23.3, -13.3, 13.3, 23.3]) {
    m.box(cream, x, 2.26, -29.4, 8.74, 0.91, 3.8);
    m.box(0x437354, x, 2.78, -29.4, 8.44, 0.37, 3.52);
    for (let k = -3; k <= 3; k++)
      m.oval(k % 2 === 0 ? 0x5b8e44 : 0x748f3b, x + k * 1.16, 3, -29.36, 0.87, 0.73, 1.41, 6);
  }
  m.box(cream, 0, 2.23, -32.4, 72.5, 0.86, 0.51);
  m.box(amber, 0, 2.69, -32.4, 72.5, 0.16, 0.59);
}

export function createTemple(): T.Group {
  const m = new Model();
  terrace(m);
  m.place(0, 1.9, 0, 0, () => {
    chedi(m);
    offerings(m);
    for (const q of sides) {
      topiary(m, 32.94 * q, 20.16, 1.21);
      topiary(m, 32.94 * q, 11.64, 0.97);
      topiary(m, 32.94 * q, -13.58, 1.02);
      topiary(m, 32.94 * q, -18.66, 0.82);
      m.box(cream, q * 6.19, 0.43, 27.65, 2.29, 0.96, 2.27);
      m.box(amber, q * 6.19, 0.99, 27.65, 2.38, 0.16, 2.32);
      m.place(q * 6.19, 1.08, 27.57, -q * 0.32, () => elephant(m), 1.11);
    }
    for (const sign of sides) {
      m.place(24 * sign, 0, 0, (sign * Math.PI) / 2, () => hall(m, 10.2, 17, true));
      m.place(0, 0, sign * 20.7, sign === 1 ? 0 : Math.PI, () => hall(m, 8.12, 11.38, false));
      for (const side of sides) {
        m.place(28 * sign, 0, side * 15.25, sign === 1 ? 0 : Math.PI, () => gallery(m, 16.8));
        m.place(side * 16.9, 0, 24 * sign, (-sign * Math.PI) / 2, () => gallery(m, 22.8));
        m.place(8.9 * sign, 0, 8.9 * side, 0, () => urn(m, 0, 0), 0.87);
        m.place(sign * 11.53, 0, side * 11.53, Math.PI / 4, () => {
          m.box(stone, 0, 0.28, 0, 3.56, 0.56, 3.56);
          for (const dx of sides)
            for (const dz of sides) m.pole(gold, dx * 1.29, dz * 1.29, 0.51, 2.88, 0.164, 0.123);
          roof(m, 4.35, 3.9, 2.86, 1.87, false);
          m.pole(bright, 0, 0, 4.8, 5.9, 0.17, 0, 6);
          m.disk(amber, 0, 0.6, 0, 0.72, 0.27, 8);
          m.oval(gold, 0, 1.36, 0, 0.44, 0.57, 0.44);
        });
      }
      for (const x of [10.6, 17.8, 25.6, 31]) urn(m, x * sign, 27.96);
      m.place(sign * 31.91, 0, -26.44, 0, () => {
        m.box(cream, 0, 0.32, 0, 4.51, 0.64, 4.51);
        for (const dx of sides)
          for (const dz of sides) m.pole(red, dx * 1.52, dz * 1.52, 0.61, 5, 0.26, 0.22);
        m.pole(bronze, 0, 0, 2.21, 4.35, 1.09, 0.4, 12);
        m.disk(gold, 0, 2.04, 0, 1.12, 0.2, 12);
        roof(m, 5.51, 5.17, 5, 2, false);
        roof(m, 4.1, 3.66, 6.17, 1.91, false);
        m.pole(gold, 0, 0, 8.11, 9.82, 0.22, 0);
      });
    }
  });
  return m.finish("Wat Phra That Doi Suthep");
}

function clockFace(m: Model) {
  m.box(0xa5998a, 0, 0, 0, 3.99, 3.99, 0.17);
  m.box(chalk, 0, 0, 0.12, 3.76, 3.76, 0.13);
  m.beam(iron, [0, 0, 0.173], [0, 0, 0.257], 1.69, 1.69, 40);
  m.beam(0xddd8cf, [0, 0, 0.256], [0, 0, 0.296], 1.694, 1.56, 40);
  for (let i = 0; i < 60; i++) {
    const a = (tau * i) / 60;
    const p = (r: number, z: number): Point => [r * Math.sin(a), r * Math.cos(a), z];
    m.tri(0xfff7de, [0, 0, 0.296], p(1.57, 0.296), [
      1.57 * Math.sin(a + tau / 60),
      1.57 * Math.cos(a + tau / 60),
      0.296,
    ]);
    const major = i % 5 === 0;
    if (major) m.beam(iron, p(1.1, 0.329), p(1.444, 0.329), 0.061, 0.087, 4);
    else
      m.tri(iron, p(1.35, 0.32), p(1.464, 0.32), [
        1.46 * Math.sin(a + 0.03),
        1.46 * Math.cos(a + 0.03),
        0.32,
      ]);
  }
  m.beam(iron, [0.12, -0.084, 0.4], [-0.733, 0.47, 0.4], 0.126, 0.081, 6);
  m.beam(iron, [-0.12, -0.084, 0.41], [1.01, 0.62, 0.41], 0.098, 0.063, 6);
  m.oval(bronze, 0, 0, 0.48, 0.166, 0.166, 0.075);
}

export function createCampus(): T.Group {
  const m = new Model();
  m.disk(0xbcc2bd, 0, -0.2, 0, 13, 0.57, 64);
  m.disk(0x47854d, 0, 0.35, 0, 12.56, 0.21, 64);
  m.disk(cream, 0, 0.52, 0, 8.34, 0.34, 48);
  m.disk(0x385f3a, 0, 0.82, 0, 8.06, 0.12, 48);
  for (let i = 0; i < 64; i++) {
    const a = (i * tau) / 64,
      x = Math.sin(a),
      z = Math.cos(a);
    m.oval(i % 8 < 4 ? 0x2c6747 : 0x669647, x * 7, 1.05, z * 7, 0.97, 0.56, 0.97, 6);
    for (let j = 0; j < 2; j++)
      m.oval(
        (Math.floor(i / 4) + j) % 2 ? 0xae69b3 : 0xffc54c,
        x * (7.7 - j * 0.78),
        1.47 + j * 0.1,
        z * (7.7 - j * 0.78),
        0.426,
        0.285,
        0.409,
        5,
      );
    if (i % 4 === 0) m.place(10 * x, 0, 10 * z, a, () => m.box(0xf2ede2, 0, 0.555, 0, 1.4, 0.046, 3.75));
  }
  m.disk(0xd8d1c8, 0, 0.91, 0, 5.34, 0.4, 32);
  m.disk(chalk, 0, 1.3, 0, 4.94, 0.33, 32);
  m.box(lintel, 0, 2.03, 0, 5.18, 0.85, 5.18);
  m.box(cream, 0, 2.55, 0, 5.73, 0.27, 5.73);
  m.box(0xdad5d0, 0, 7.5, 0, 2.56, 11.72, 2.56);
  for (let f = 0; f < 4; f++)
    m.place(0, 0, 0, (f * Math.PI) / 2, () => {
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.48;
        const z = 1.53 - 0.17 * Math.cos(i * 0.81);
        m.box(chalk, x, 8.13, z, 0.321, 11.66, 0.48);
        m.beam(cream, [x, 4.31, z], [x * 1.45, 2.64, z * 1.36], 0.23, 0.32, 5);
        m.beam(chalk, [x, 12.81, z], [x * 1.41, 14.65, z * 1.36], 0.19, 0.298, 5);
      }
      m.place(0, 16.8, 2.04, 0, () => clockFace(m));
    });
  m.box(chalk, 0, 14.46, 0, 4.98, 0.29, 4.98);
  m.box(0xc5c3bb, 0, 16.72, 0, 4.02, 4.43, 4.02);
  m.box(0xa29891, 0, 18.97, 0, 4.39, 0.16, 4.39);
  m.box(chalk, 0, 19.15, 0, 4.99, 0.24, 4.99);
  m.box(chalk, 0, 19.44, 0, 4.12, 0.34, 4.12);
  return m.finish("clock");
}

function inscription(root: T.Group) {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const lettering = new T.CanvasTexture(canvas);
  lettering.colorSpace = T.SRGBColorSpace;
  lettering.anisotropy = 4;
  const paint = () => {
    ctx.fillStyle = "#4b275f";
    ctx.fillRect(0, 0, 1536, 384);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#2d1634";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 5;
    ctx.font = '700 136px "Noto Sans Thai Variable", Tahoma, sans-serif';
    ctx.fillStyle = "#ffe398";
    ctx.fillText("มหาวิทยาลัยเชียงใหม่", 768, 141, 1430);
    ctx.font = '700 83px "DM Sans Variable", sans-serif';
    ctx.fillStyle = "#ffdb72";
    ctx.fillText("CHIANG MAI UNIVERSITY", 768, 290, 1370);
    lettering.needsUpdate = true;
  };
  paint();
  if (document.fonts?.status === "loading") document.fonts.ready.then(paint);
  const plaque = new T.Mesh(
    new T.BoxGeometry(15.3, 3.64, 0.065),
    new T.MeshStandardMaterial({ map: lettering, roughness: 0.57 }),
  );
  plaque.position.set(0, 3.16, 0.74);
  plaque.name = "CMU inscription";
  plaque.castShadow = true;
  plaque.receiveShadow = true;
  root.add(plaque);
}

export function createGate(): T.Group {
  const m = new Model();
  m.box(lintel, 0, 0.21, 0, 25, 0.81, 7.65);
  m.box(stone, 0, 0.66, 0, 24, 0.31, 7.26);
  m.box(0x62365e, 0, 3.05, 0, 16.29, 4.52, 1.37);
  m.box(gold, 0, 5.21, 0, 16.54, 0.17, 1.74);
  m.box(amber, 0, 1.15, 0, 16.58, 0.2, 1.81);
  m.box(0x803b37, 0, 5.47, 0, 17.04, 0.41, 2.2);
  m.box(gold, 0, 5.74, 0, 17.15, 0.15, 2.23);
  for (const s of sides) {
    m.box(cream, 8.33 * s, 3.31, 0, 1.1, 4.9, 2.22);
    for (const y of [1.21, 5.39]) m.box(amber, 8.33 * s, y, 0, 1.28, 0.24, 2.45);
    m.box(gold, s * 7.81, 3.18, 0.78, 0.19, 3.9, 0.14);
    m.box(cream, s * 10.16, 1.34, 0, 2.52, 1.17, 3);
    m.box(amber, s * 10.16, 1.92, 0, 2.79, 0.19, 3.13);
    m.place(s * 10.16, 2, 0, -s * 0.38, () => elephant(m), 1.22);
    m.pole(amber, s * 8.3, 0, 5.86, 6.69, 0.44, 0.13);
    m.pole(bright, s * 8.3, 0, 6.69, 7.25, 0.17, 0);
    for (const z of [-2.44, 2.45]) {
      m.box(0x466541, s * 7.19, 1.01, z, 8.92, 0.47, 1.26);
      for (let k = 0; k < 15; k++) {
        const x = s * (3.04 + k * 0.593);
        m.oval(0x417a40, x, 1.31, z, 0.55, 0.46, 0.57, 6);
        m.oval(k % 4 < 2 ? 0xf5b124 : 0xb85db3, x, 1.65, z, 0.37, 0.251, 0.42, 5);
      }
    }
  }
  m.box(0xac9682, 0, 0.91, 2.53, 5.53, 0.32, 2.05);
  m.box(0x6abeb6, 0, 1.091, 2.55, 5.17, 0.094, 1.83);
  for (const x of [-1.3, 0, 1.3]) {
    m.pole(0xcfefec, x, 2.53, 1.12, x === 0 ? 2.12 : 1.87, 0.09, 0.034);
  }
  m.place(0, 5.68, 0, 0, () => roof(m, 3.77, 1.76, 0.74, 1.25, false));
  m.box(plum, 0, 6.43, 0, 1.69, 1.63, 1.46);
  m.oval(gold, 0, 6.51, 0.74, 0.86, 0.86, 0.16, 14);
  m.oval(plum, 0, 6.51, 0.81, 0.73, 0.73, 0.17, 14);
  m.oval(chalk, 0, 6.51, 0.905, 0.44, 0.38, 0.17, 9);
  m.beam(chalk, [0, 6.5, 1.02], [0.19, 5.98, 1.09], 0.14, 0.08, 6);
  const root = m.finish("gate");
  inscription(root);
  return root;
}

export function createPavilion(): T.Group {
  const m = new Model();
  m.box(timber, 0, 0.24, 0, 40, 0.53, 3.13);
  for (let i = -49; i <= 49; i++)
    m.box(i % 4 === 0 ? 0xb57546 : 0xbf8252, i * 0.402, 0.536, 0, 0.386, 0.085, 3.16);
  for (const s of sides)
    for (const sign of sides) {
      for (let i = 0; i <= 10; i++) {
        const x = s * (4.6 + 1.49 * i);
        m.box(timber, x, 1.08, sign * 1.48, 0.13, 1.13, 0.13);
        if (i % 5 === 0) {
          m.pole(iron, x, sign * 1.48, 0.43, 2.93, 0.087, 0.06, 6);
          m.pole(bronze, x, sign * 1.48, 2.83, 3.02, 0.19, 0.25, 4);
          m.pole(0xffdfa3, x, sign * 1.48, 3, 3.51, 0.21, 0.27, 4);
          m.pole(iron, x, sign * 1.48, 3.51, 3.86, 0.38, 0.06, 4);
          m.pole(gold, x, sign * 1.48, 3.8, 4.04, 0.05, 0);
        }
        if (i % 2 === 0) m.box(0x59473f, x, -0.41, sign * 1.15, 0.38, 1.47, 0.38);
      }
      for (const y of [0.81, 1.24, 1.61])
        m.box(y === 1.61 ? 0x9b6036 : timber, s * 12.07, y, sign * 1.48, 15.1, 0.101, 0.13);
    }
  m.box(0x765440, 0, 0.23, 0, 8.42, 0.66, 7.8);
  for (let i = -10; i <= 10; i++)
    m.box(i % 3 === 0 ? 0xb27a53 : 0xab6b42, i * 0.394, 0.61, 0, 0.375, 0.11, 7.83);
  for (const z of [-3.19, 3.19]) {
    for (const x of [-3.48, 0, 3.48]) {
      m.pole(timber, x, z, -1.4, 5.29, 0.218, 0.184);
      m.disk(amber, x, 0.65, z, 0.32, 0.24, 8);
      m.disk(gold, x, 4.45, z, 0.265, 0.23, 8);
      for (const sign of sides)
        m.beam(timber, [x, 3.88, z], [x + sign * 0.89, 4.98, z], 0.101, 0.142, 5);
    }
    m.box(timber, 0, 1.31, z, 7.62, 0.22, 0.85);
    for (let i = -8; i <= 8; i++) m.box(red, i * 0.414, 1.16, z, 0.062, 1.07, 0.11);
  }
  roof(m, 9.8, 8.55, 4.84, 2.85, true);
  roof(m, 7.21, 7.17, 6.15, 2.66, true);
  return m.finish("Ang Kaew lantern walk");
}
