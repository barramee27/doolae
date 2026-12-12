import {
  gold,
  bright,
  amber,
  bronze,
  timber,
  red,
  cream,
  stone,
  tau,
  type Model,
  type Point,
} from "./modelsMesh";

const tile = 0xd54922,
  dark = 0x812c1f,
  pine = 0x236052;
const sides = [-1, 1];

function chofa(m: Model, z: number, y: number, end: number, scale: number) {
  m.place(
    0,
    y,
    z,
    end === 1 ? 0 : Math.PI,
    () => {
      m.beam(gold, [0, -0.16, 0], [0, 0.63, 0.38], 0.21, 0.132, 6);
      m.beam(bright, [0, 0.58, 0.34], [0, 1.3, 0.3], 0.15, 0.09, 6);
      m.beam(gold, [0, 1.21, 0.3], [0, 1.79, 0.58], 0.1, 0, 6);
      m.beam(amber, [0, 0.86, 0.32], [0, 1.13, 0.84], 0.12, 0);
      for (const s of sides)
        m.tri(gold, [s * 0.036, -0.12, -0.9], [s * 0.036, 0.83, 0.14], [s * 0.036, 0.36, 0.37]);
    },
    scale,
  );
}

// A concave tiled roof, a raised ridge with chofa and a deep decorated bargeboard.
export function roof(m: Model, w: number, length: number, eave: number, rise: number, detail: boolean) {
  const half = w / 2,
    front = length / 2;
  const edge = (t: number, s: number, end: number, dy = 0): Point => [
    s * half * t,
    eave + rise * (1 - t) * (1 - 0.38 * t) + dy,
    end * (front + 0.34 * t),
  ];
  const color = detail ? tile : red;
  for (const s of sides) {
    const count = detail ? 12 : 6;
    for (let i = 0; i < count; i++) {
      const t = i / count,
        u = (i + 1) / count;
      m.quad(
        i === count - 1 ? dark : i % 3 ? color : 0xca3b1e,
        edge(t, s, -1),
        edge(t, s, 1),
        edge(u, s, 1),
        edge(u, s, -1),
      );
      if (detail) {
        const ribs = Math.floor(length / 1.25);
        for (let j = 1; j < ribs; j++) {
          const offset = (2 * j) / ribs - 1;
          m.quad(
            0xb2351e,
            edge(t, s, offset, 0.027),
            edge(u, s, offset, 0.027),
            edge(u, s, offset + 0.013, 0.027),
            edge(t, s, offset + 0.013, 0.027),
          );
        }
        m.quad(
          0xe97334,
          edge(u - 0.013, s, -1, 0.013),
          edge(u - 0.013, s, 1, 0.013),
          edge(u, s, 1, 0.016),
          edge(u, s, -1, 0.016),
        );
      }
      for (const end of sides) {
        m.quad(amber, edge(t, s, end), edge(u, s, end), edge(u, s, end, -0.29), edge(t, s, end, -0.29));
        if (!detail) continue;
        m.beam(gold, edge(t, s, end, 0.075), edge(u, s, end, 0.075), 0.108, 0.108, 4);
        if (i > 1) {
          const p = edge(t, s, end, 0.06);
          m.beam(bright, p, [p[0] + s * 0.035, p[1] + 0.36, p[2] + end * 0.14], 0.095, 0, 4);
        }
      }
    }
    m.box(timber, s * half, eave - 0.24, 0, 0.2, 0.35, length + 0.68);
    m.box(gold, s * half, eave - 0.046, 0, 0.235, 0.098, length + 0.71);
    m.box(amber, s * half, eave - 0.38, 0, 0.235, 0.083, length + 0.72);
    for (const end of sides) {
      const z = (front + 0.34) * end;
      m.beam(gold, [s * half, eave, z], [s * (half + 0.16), eave + 0.43, z + 0.22 * end], 0.165, 0.1);
      m.beam(
        bright,
        [s * (half + 0.16), eave + 0.43, z + 0.22 * end],
        [s * (half + 0.09), eave + 0.89, z + 0.29 * end],
        0.126,
        0,
      );
    }
  }
  m.box(dark, 0, eave - 0.29, 0, w, 0.13, length + 0.25);
  m.box(amber, 0, eave + rise, 0, 0.34, 0.22, length + 0.19);
  m.box(bright, 0, eave + rise + 0.13, 0, 0.12, 0.11, length + 0.24);
  for (const end of sides) {
    const z = end * (front - 0.2);
    m.tri(
      detail ? 0x771d17 : dark,
      [-half * 0.94, eave - 0.28, z],
      [half * 0.94, eave - 0.28, z],
      [0, eave + rise - 0.07, z],
    );
    m.box(gold, 0, eave - 0.09, z, w * 0.96, 0.16, 0.34);
    if (!detail) continue;
    chofa(m, end * front, eave + rise, end, 1);
    const z1 = z + end * 0.12,
      y = eave + rise * 0.36;
    for (const s of sides) {
      m.beam(gold, [0, eave + rise - 0.14, z1], [s * half * 0.88, eave - 0.13, z1], 0.105, 0.105, 4);
      m.beam(amber, [s * half * 0.54, eave, z1], [0, eave + rise * 0.74, z1], 0.075, 0.075, 4);
      m.beam(bright, [0, eave + 0.25, z1], [s * half * 0.26, eave + 0.55, z1], 0.12, 0.05);
      m.tri(gold, [0, eave + 0.12, z1], [s * half * 0.14, y, z1], [0, eave + rise * 0.71, z1]);
    }
    m.oval(pine, 0, y, z1 + end * 0.04, 0.22, 0.29, 0.12);
  }
}

export function hall(m: Model, w: number, length: number, major: boolean) {
  const hw = w / 2,
    l = length / 2,
    h = major ? 4.2 : 3.36;
  m.box(stone, 0, 0.25, 0, w + 0.8, 0.5, length + 0.8);
  m.box(cream, 0, 0.67, 0, w + 0.55, 0.34, length + 0.58);
  m.box(0xffebc5, 0, 0.8 + h / 2, 0, w - 0.7, h, length - 0.65);
  for (const sign of sides) {
    for (const z of [-l * 0.71, -l * 0.25, l * 0.25, l * 0.71]) {
      m.box(timber, sign * (hw - 0.31), 2.45, z, 0.18, 2.36, 1.24);
      m.box(red, sign * (hw - 0.18), 2.45, z, 0.16, 2.01, 0.9);
      m.box(gold, sign * (hw - 0.08), 2.45, z, 0.06, 1.97, 0.075);
      m.box(gold, sign * (hw - 0.23), 3.59, z, 0.32, 0.16, 1.37);
    }
    for (let i = 0; i <= 5; i++) {
      const z = -l + (i * length) / 5;
      m.box(cream, sign * hw, h * 0.5 + 0.63, z, 0.49, h + 0.48, 0.49);
      m.box(amber, sign * hw, h + 0.32, z, 0.61, 0.29, 0.62);
      m.box(red, sign * hw, 1.06, z, 0.55, 0.38, 0.56);
    }
    m.box(amber, 0, 2.32, l * sign, 2.6, 3.3, 0.25);
    m.box(timber, 0, 2.22, (l + 0.17) * sign, 2.13, 3, 0.3);
    m.box(gold, 0, 2.25, (l + 0.34) * sign, 0.1, 2.92, 0.085);
    for (let j = 0; j < 4; j++)
      m.box(cream, 0, 0.11 + j * 0.19, sign * (l + 1.54 - 0.33 * j), 3.87, 0.23, 0.43);
    for (const side of sides) {
      m.box(gold, side * 1.25, 2.32, (l + 0.2) * sign, 0.19, 3.28, 0.27);
      m.beam(bright, [0, 4.51, sign * (l + 0.18)], [side * 1.53, 3.6, sign * (l + 0.22)], 0.16, 0.1);
    }
  }
  roof(m, w + 2.75, length + 2.7, h + 0.2, major ? 3.59 : 2.82, false);
  roof(m, w + 0.68, length + 1, h + 1.34, major ? 3.56 : 3, true);
  if (major) roof(m, w - 0.27, length - 3.6, h + 2.6, 3.85, true);
}

export function gallery(m: Model, length: number) {
  m.box(cream, 0, 0.23, 0, 4.15, 0.46, length);
  m.box(cream, 1.75, 1.65, 0, 0.45, 2.96, length);
  m.box(gold, 1.75, 2.76, 0, 0.52, 0.18, length);
  const n = Math.round(length / 2.35);
  for (let i = 0; i <= n; i++) {
    const z = (i / n - 0.5) * length;
    m.box(cream, -1.61, 1.71, z, 0.31, 2.97, 0.31);
    m.box(amber, -1.61, 2.77, z, 0.51, 0.24, 0.51);
    m.box(stone, -1.61, 0.65, z, 0.51, 0.6, 0.51);
    if (i === n) continue;
    const pos = z + length / n / 2;
    m.box(0x962d1d, 1.5, 1.73, pos, 0.26, 1.5, 1.1);
    m.disk(bronze, 0.35, 0.46, pos, 0.59, 0.25, 8);
    m.oval(gold, 0.35, 0.89, pos, 0.34, 0.39, 0.46, 5);
    m.oval(bright, 0.35, 1.4, pos, 0.2, 0.24, 0.21, 5);
    m.pole(gold, 0.35, pos, 1.53, 1.91, 0.12, 0, 5);
  }
  roof(m, 5.28, length, 3.17, 1.76, false);
}

function parasol(m: Model, x: number, z: number) {
  m.place(x, 0, z, 0, () => {
    m.disk(amber, 0, 0, 0, 0.59, 0.63, 8);
    m.pole(gold, 0, 0, 0.55, 6.4, 0.126, 0.09);
    m.lathe(
      [
        [5.44, 0, gold],
        [5.41, 1.33, amber],
        [5.59, 1.34, gold],
        [5.79, 0.83, bright],
        [5.85, 0.86, amber],
        [6.05, 0.51, gold],
        [6.14, 0.54, bright],
        [6.47, 0.14, gold],
        [7.17, 0, bright],
      ],
      14,
    );
    for (let i = 0; i < 14; i++) {
      const a = (tau * i) / 14;
      m.pole(gold, 1.31 * Math.cos(a), 1.31 * Math.sin(a), 5.11, 5.46, 0.034, 0.077, 4);
    }
  });
}

export function chedi(m: Model) {
  // The tall octagonal bell and stepped base are modeled separately from the chatra.
  m.box(amber, 0, 0.34, 0, 12, 0.68, 12);
  m.box(gold, 0, 0.73, 0, 11.83, 0.18, 11.83);
  m.box(bright, 0, 0.94, 0, 11.27, 0.22, 11.27);
  m.lathe(
    [
      [1, 5.98, amber],
      [1.27, 6.04, gold],
      [1.47, 5.73, bright],
      [1.6, 5.86, gold],
      [1.86, 5.43, amber],
      [2.51, 5.42, gold],
      [2.61, 5.72, bright],
      [2.79, 5.65, amber],
      [3, 5.37, gold],
      [3.58, 5.32, gold],
      [3.73, 5.54, bright],
      [3.92, 5.35, amber],
      [4.33, 4.73, gold],
      [4.48, 4.88, bright],
      [4.61, 4.85, gold],
      [4.72, 4.51, amber],
      [5.01, 4.39, gold],
      [5.16, 4.61, bright],
      [5.33, 4.49, amber],
      [5.64, 4.1, gold],
      [5.8, 4.32, bright],
      [5.98, 4.17, gold],
      [6.33, 3.78, amber],
      [6.51, 3.98, bright],
      [6.78, 3.84, gold],
      [7, 3.44, amber],
      [7.27, 3.54, gold],
      [7.48, 3.63, bright],
      [7.7, 3.53, amber],
      [8.15, 3.31, gold],
      [9.08, 3.07, gold],
      [10.12, 2.8, gold],
      [10.84, 2.42, gold],
      [11.43, 1.92, gold],
      [11.78, 1.46, gold],
      [11.92, 1.43, amber],
      [12.09, 1.68, bright],
      [12.43, 1.64, gold],
      [12.59, 1.79, bright],
      [12.77, 1.46, amber],
      [12.95, 1.44, gold],
      [13.16, 1.21, bright],
      [13.28, 0, gold],
    ],
    8,
    Math.PI / 8,
    true,
  );
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * tau) / 8;
    const point = (r: number, y: number): Point => [r * Math.cos(a), y, r * Math.sin(a)];
    m.beam(bright, point(3.55, 7.7), point(2.83, 10.12), 0.047, 0.04, 4);
    m.beam(bright, point(2.83, 10.12), point(1.44, 11.78), 0.04, 0.04, 4);
  }
  const spire: [number, number, number][] = [[13, 1.14, gold]];
  for (let k = 0; k < 15; k++) {
    const r = 1.19 - k * 0.067,
      y = 13.14 + 0.402 * k;
    spire.push([y, r + 0.14, bright], [y + 0.13, r + 0.11, gold], [y + 0.32, r - 0.033, amber]);
  }
  spire.push([19.35, 0.15, gold], [19.54, 0.43, bright], [19.93, 0.13, gold], [20.67, 0.08, gold]);
  m.lathe(spire, 14);
  for (let j = 0; j < 5; j++) {
    const y = 20.05 + 0.44 * j,
      r = 0.99 - j * 0.15;
    m.lathe(
      [
        [y, 0.05, amber],
        [y, r, gold],
        [y + 0.086, r, bright],
        [y + 0.32, 0.08, gold],
        [y + 0.48, 0.065, amber],
      ],
      12,
    );
  }
  m.pole(bright, 0, 0, 22.22, 23.21, 0.152, 0, 8);
  for (const s of sides) for (const q of sides) parasol(m, s * 6.58, q * 6.58);
  for (let side = 0; side < 4; side++)
    m.place(0, 0, 0, (side * Math.PI) / 2, () => {
      for (const h of [0.24, 0.95]) m.box(gold, 0, h, 7.55, 15.2, 0.13, 0.16);
      m.box(bronze, 0, 0.1, 7.55, 15.2, 0.2, 0.29);
      for (let i = -20; i <= 20; i++) {
        const x = i * 0.3775,
          large = i % 5 === 0;
        m.box(gold, x, 0.58, 7.55, large ? 0.147 : 0.061, large ? 1.04 : 0.71, 0.09);
        if (large) m.pole(bright, x, 7.55, 1.05, 1.36, 0.12, 0, 5);
      }
    });
}
