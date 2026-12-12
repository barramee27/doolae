import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Building2,
  Compass,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Mountain,
  Plus,
  RotateCw,
  Waves,
} from "lucide-react";
import { useI18n } from "../lib/i18n";

type LandmarkId = "overview" | "doi" | "cmu" | "lake";

interface PresetConfig {
  id: LandmarkId;
  titleEn: string;
  titleTh: string;
  chipEn: string;
  chipTh: string;
  anchor?: [number, number, number];
  cameraPos: [number, number, number];
  target: [number, number, number];
}

const PRESETS: readonly PresetConfig[] = [
  {
    id: "overview",
    titleEn: "Doi Suthep & Chiang Mai University",
    titleTh: "ดอยสุเทพ และมหาวิทยาลัยเชียงใหม่",
    chipEn: "Overview",
    chipTh: "ภาพรวม",
    cameraPos: [148, 86, 154],
    target: [-6, 18, 4],
  },
  {
    id: "doi",
    titleEn: "Wat Phra That Doi Suthep",
    titleTh: "วัดพระธาตุดอยสุเทพราชวรวิหาร",
    chipEn: "Doi Suthep",
    chipTh: "ดอยสุเทพ",
    anchor: [-68, 72, -46],
    cameraPos: [-32, 92, -6],
    target: [-68, 66, -46],
  },
  {
    id: "cmu",
    titleEn: "Chiang Mai University (CMU)",
    titleTh: "มหาวิทยาลัยเชียงใหม่ (มช.)",
    chipEn: "CMU",
    chipTh: "มช.",
    anchor: [46, 14, 42],
    cameraPos: [84, 34, 78],
    target: [46, 8, 42],
  },
  {
    id: "lake",
    titleEn: "Ang Kaew Reservoir",
    titleTh: "อ่างแก้ว มหาวิทยาลัยเชียงใหม่",
    chipEn: "Ang Kaew",
    chipTh: "อ่างแก้ว",
    anchor: [24, 10, 6],
    cameraPos: [62, 26, 36],
    target: [24, 6, 6],
  },
];

/**
 * Deterministic elevation field modeling Doi Suthep rising in the northwest
 * down toward Ang Kaew Reservoir and the Chiang Mai University basin in the east.
 */
function sampleElevation(x: number, z: number): number {
  // Primary Doi Suthep ridge peak near (-72, -48)
  const dPeak = Math.hypot((x + 72) * 0.95, (z + 48) * 1.05);
  const mainPeak = 68 * Math.exp(-(dPeak * dPeak) / 4800);

  // Secondary Doi Pui ridge further west/north (-115, -80)
  const dPui = Math.hypot(x + 112, z + 78);
  const puiPeak = 54 * Math.exp(-(dPui * dPui) / 6200);

  // Foothill spur behind Ang Kaew (-16, -24)
  const dSpur = Math.hypot((x + 18) * 1.1, z + 20);
  const spur = 22 * Math.exp(-(dSpur * dSpur) / 1600);

  // Subtle organic ridgelines
  const ripples =
    Math.sin(x * 0.055) * Math.cos(z * 0.05) * 3.2 +
    Math.sin((x + z) * 0.09) * 1.4;

  // Valley floor transitions smoothly to flat urban basin in the east/south
  const valleyMask = THREE.MathUtils.smoothstep(x + z * 0.35, -30, 55);
  let h = (mainPeak + puiPeak + spur + ripples) * (1 - valleyMask * 0.88) + 4;

  // Flatten Wat Phra That Doi Suthep temple terrace at (-68, -46)
  const dTemple = Math.hypot(x + 68, z + 46);
  if (dTemple < 17) {
    const blend = 1 - THREE.MathUtils.smoothstep(dTemple, 9, 17);
    h = THREE.MathUtils.lerp(h, 64, blend);
  }

  // Carve Ang Kaew Reservoir basin around (24, 6)
  const dLake = Math.hypot((x - 24) * 0.85, (z - 6) * 1.15);
  if (dLake < 18) {
    const blend = 1 - THREE.MathUtils.smoothstep(dLake, 9, 18);
    h = THREE.MathUtils.lerp(h, 2.2, blend);
  }

  // Flatten CMU campus plain around (46, 42)
  const dCmu = Math.hypot(x - 46, z - 42);
  if (dCmu < 26) {
    const blend = 1 - THREE.MathUtils.smoothstep(dCmu, 16, 26);
    h = THREE.MathUtils.lerp(h, 4.6, blend);
  }

  return Math.max(1.8, h);
}

function buildWatPhraThatDoiSuthep(): THREE.Group {
  const group = new THREE.Group();

  // Cream sandstone base terrace
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xf7ebd2,
    roughness: 0.78,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(20, 2.2, 18), baseMat);
  base.position.y = 1.1;
  group.add(base);

  // Inner courtyard floor
  const court = new THREE.Mesh(
    new THREE.BoxGeometry(17.6, 0.3, 15.6),
    new THREE.MeshStandardMaterial({ color: 0xfbe9be, roughness: 0.7 }),
  );
  court.position.y = 2.3;
  group.add(court);

  // Golden multi-tiered Chedi spire
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5b82e,
    metalness: 0.62,
    roughness: 0.28,
  });
  const chediBase = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.8, 5.6),
    goldMat,
  );
  chediBase.position.y = 3.2;
  group.add(chediBase);

  const chediTier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.7, 2.2, 8),
    goldMat,
  );
  chediTier2.position.y = 5.0;
  group.add(chediTier2);

  const chediBell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 2.0, 4.2, 12),
    goldMat,
  );
  chediBell.position.y = 8.0;
  group.add(chediBell);

  const chediSpire = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 4.8, 12),
    goldMat,
  );
  chediSpire.position.y = 12.2;
  group.add(chediSpire);

  // Terracotta Lanna cloister roofs around perimeter
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e5,
    roughness: 0.8,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xb54b2c,
    roughness: 0.65,
  });

  const sides: Array<[number, number, number, number]> = [
    [0, -7.2, 17, 1.8],
    [0, 7.2, 17, 1.8],
    [-7.8, 0, 1.8, 13.4],
    [7.8, 0, 1.8, 13.4],
  ];
  for (const [sx, sz, w, d] of sides) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.8, d), wallMat);
    wall.position.set(sx, 3.2, sz);
    group.add(wall);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.7, d + 0.5),
      roofMat,
    );
    roof.position.set(sx, 4.35, sz);
    group.add(roof);
  }

  // Main Viharn hall with pitched terracotta roof
  const hall = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 7.2), wallMat);
  hall.position.set(4.8, 3.5, 0);
  group.add(hall);
  const hallRoof = new THREE.Mesh(
    new THREE.ConeGeometry(4.4, 2.5, 4),
    roofMat,
  );
  hallRoof.rotation.y = Math.PI / 4;
  hallRoof.scale.set(0.85, 1, 1.3);
  hallRoof.position.set(4.8, 5.8, 0);
  group.add(hallRoof);

  // Naga staircase facing the valley
  const stairs = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 6.2), baseMat);
  stairs.position.set(11.4, 0.5, 2.2);
  stairs.rotation.z = -0.25;
  group.add(stairs);

  return group;
}

function buildCmuCampus(): THREE.Group {
  const group = new THREE.Group();

  // CMU Purple-and-Gold Entrance Gate
  const purpleMat = new THREE.MeshStandardMaterial({
    color: 0x5c2d79,
    roughness: 0.55,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xebb434,
    metalness: 0.45,
    roughness: 0.35,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xfaf7f0,
    roughness: 0.75,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xb25438,
    roughness: 0.65,
  });

  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 1.4), purpleMat);
  pillarL.position.set(-4.5, 2.6, 8);
  const pillarR = pillarL.clone();
  pillarR.position.x = 4.5;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.5, 1.8), purpleMat);
  beam.position.set(0, 5.4, 8);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.35, 2.0), goldMat);
  trim.position.set(0, 6.3, 8);
  group.add(pillarL, pillarR, beam, trim);

  // Clock Tower
  const tower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 11.5, 2.4), creamMat);
  tower.position.set(0, 5.75, -1);
  const towerTop = new THREE.Mesh(new THREE.ConeGeometry(2.0, 3.2, 4), purpleMat);
  towerTop.rotation.y = Math.PI / 4;
  towerTop.position.set(0, 13.0, -1);
  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 2.55, 16),
    goldMat,
  );
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(0, 9.6, -1);
  group.add(tower, towerTop, clockFace);

  // Surrounding academic buildings
  const halls: Array<[number, number, number, number, number]> = [
    [-11, -3, 7.5, 4.4, 4.2],
    [11, -2, 8.2, 4.0, 4.6],
    [-8, -12, 9.0, 3.8, 4.2],
    [9, -11, 7.2, 4.8, 4.4],
  ];
  for (const [bx, bz, w, h, d] of halls) {
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), creamMat);
    bldg.position.set(bx, h / 2, bz);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.8, d + 0.5),
      roofMat,
    );
    roof.position.set(bx, h + 0.4, bz);
    group.add(bldg, roof);
  }

  return group;
}

function buildAngKaewSala(): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a2b,
    roughness: 0.78,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.62,
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.6, 5.2), woodMat);
  deck.position.y = 0.6;
  group.add(deck);

  for (const px of [-2.4, 2.4]) {
    for (const pz of [-1.9, 1.9]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 3.2, 8),
        woodMat,
      );
      post.position.set(px, 2.3, pz);
      group.add(post);
    }
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.4, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.9;
  group.add(roof);

  return group;
}

interface Props {
  liveAqi?: number | null;
  onSwitchToDustMap: () => void;
}

export function DoiSuthep3DLandmarks({ liveAqi, onSwitchToDustMap }: Props) {
  const { isThai, t } = useI18n();
  const [activePreset, setActivePreset] = useState<LandmarkId>("overview");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [webglError, setWebglError] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const labelsRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const animGoalRef = useRef<{
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    startTime: number;
    duration: number;
  } | null>(null);

  const flyToPreset = useCallback((id: LandmarkId) => {
    setActivePreset(id);
    const preset = PRESETS.find((p) => p.id === id);
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!preset || !camera || !controls) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const endPos = new THREE.Vector3(...preset.cameraPos);
    const endTarget = new THREE.Vector3(...preset.target);

    if (prefersReduced) {
      camera.position.copy(endPos);
      controls.target.copy(endTarget);
      controls.update();
      animGoalRef.current = null;
      return;
    }

    animGoalRef.current = {
      startPos: camera.position.clone(),
      endPos,
      startTarget: controls.target.clone(),
      endTarget,
      startTime: performance.now(),
      duration: 1050,
    };
  }, []);

  // Close fullscreen with Escape
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  // Build Three.js Doi Suthep + CMU + Ang Kaew WebGL Scene
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const hazeFactor =
      liveAqi !== null && liveAqi !== undefined
        ? THREE.MathUtils.clamp((liveAqi - 25) / 180, 0, 1)
        : 0.15;
    const skyColor = new THREE.Color(0xd5e8ef).lerp(
      new THREE.Color(0xe6dcc8),
      hazeFactor * 0.55,
    );
    scene.background = skyColor;
    scene.fog = new THREE.FogExp2(
      skyColor.getHex(),
      0.0014 + hazeFactor * 0.0016,
    );

    const camera = new THREE.PerspectiveCamera(
      width < height ? 48 : 39,
      width / height,
      1,
      1400,
    );
    camera.position.set(...PRESETS[0].cameraPos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.minDistance = 24;
    controls.maxDistance = 320;
    controls.maxPolarAngle = 1.42;
    controls.minPolarAngle = 0.15;
    controls.target.set(...PRESETS[0].target);
    controls.update();
    controlsRef.current = controls;

    // Cancel camera tween if user drags manually
    controls.addEventListener("start", () => {
      animGoalRef.current = null;
    });

    // Warm Chiang Mai sunlight + sky hemisphere light
    const sunLight = new THREE.DirectionalLight(0xffeece, 2.2);
    sunLight.position.set(110, 160, 75);
    scene.add(sunLight);
    scene.add(new THREE.HemisphereLight(0xd9f2ff, 0x3b6656, 1.5));

    // Sky gradient dome
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(720, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x2a7ec9) },
          bottomColor: { value: skyColor.clone() },
        },
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          varying vec3 vPos;
          void main() {
            float h = normalize(vPos).y;
            float t = clamp(pow(max(h, 0.0), 0.6), 0.0, 1.0);
            gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
          }
        `,
      }),
    );
    scene.add(skyDome);

    // Sculpted Doi Suthep & Chiang Mai basin terrain mesh
    const terrainSize = 360;
    const segments = 128;
    const terrainGeo = new THREE.PlaneGeometry(
      terrainSize,
      terrainSize,
      segments,
      segments,
    );
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;
    const colors: number[] = [];
    const cLowUrban = new THREE.Color(0xcfd9c6);
    const cMeadow = new THREE.Color(0x639c73);
    const cForest = new THREE.Color(0x2d7356);
    const cRidge = new THREE.Color(0x225c49);
    const cLakeBed = new THREE.Color(0x69b5b8);
    const tmpColor = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleElevation(x, z);
      pos.setY(i, y);

      const dLake = Math.hypot((x - 24) * 0.85, (z - 6) * 1.15);
      if (dLake < 14.5) {
        tmpColor.copy(cLakeBed);
      } else if (y < 7.5 && x > 10) {
        tmpColor.copy(cLowUrban).lerp(cMeadow, THREE.MathUtils.clamp((y - 4) / 5, 0, 1));
      } else if (y < 28) {
        tmpColor.copy(cMeadow).lerp(cForest, THREE.MathUtils.clamp((y - 7.5) / 20, 0, 1));
      } else {
        tmpColor.copy(cForest).lerp(cRidge, THREE.MathUtils.clamp((y - 28) / 40, 0, 1));
      }
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }

    terrainGeo.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(colors, 3),
    );
    terrainGeo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
      }),
    );
    scene.add(terrainMesh);

    // Ang Kaew Reservoir reflective water plane
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(14.5, 32),
      new THREE.MeshStandardMaterial({
        color: 0x45b3b8,
        roughness: 0.18,
        metalness: 0.25,
        transparent: true,
        opacity: 0.92,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.scale.set(1.15, 0.88, 1);
    water.position.set(24, 3.6, 6);
    scene.add(water);

    // Winding Doi Suthep mountain road spline
    const roadPoints = [
      [56, 48],
      [34, 34],
      [12, 22],
      [-6, 12],
      [-18, -4],
      [-34, -20],
      [-46, -12],
      [-54, -30],
      [-60, -42],
    ].map(([rx, rz]) => new THREE.Vector3(rx, sampleElevation(rx, rz) + 0.35, rz));
    const roadCurve = new THREE.CatmullRomCurve3(roadPoints);
    const roadMesh = new THREE.Mesh(
      new THREE.TubeGeometry(roadCurve, 64, 0.75, 6, false),
      new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.92 }),
    );
    scene.add(roadMesh);

    // Place the 3 procedural landmarks
    const temple = buildWatPhraThatDoiSuthep();
    temple.position.set(-68, sampleElevation(-68, -46) - 0.3, -46);
    scene.add(temple);

    const cmu = buildCmuCampus();
    cmu.position.set(46, sampleElevation(46, 42) - 0.1, 42);
    scene.add(cmu);

    const sala = buildAngKaewSala();
    sala.position.set(35, sampleElevation(35, 13) - 0.1, 13);
    sala.scale.setScalar(0.85);
    scene.add(sala);

    // Instanced low-poly Doi Suthep mountain forest canopies
    const treeCount = 650;
    const treeGeo = new THREE.IcosahedronGeometry(1.75, 0);
    const treeMat = new THREE.MeshStandardMaterial({
      roughness: 0.88,
      flatShading: true,
    });
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, treeCount);
    const dummy = new THREE.Object3D();
    const greens = [0x1f6246, 0x2b7a57, 0x3a8d62, 0x4b9963, 0x256b4d];
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    let tIdx = 0;
    for (let attempt = 0; attempt < 1800 && tIdx < treeCount; attempt++) {
      const tx = (rand() - 0.54) * 260;
      const tz = (rand() - 0.52) * 260;
      const ty = sampleElevation(tx, tz);
      // Avoid water, temple courtyard, and dense CMU center
      if (Math.hypot((tx - 24) * 0.85, (tz - 6) * 1.15) < 16) continue;
      if (Math.hypot(tx + 68, tz + 46) < 15) continue;
      if (Math.hypot(tx - 46, tz - 42) < 19) continue;
      if (tx > 55 && tz > 15 && rand() > 0.25) continue;

      const s = 0.75 + rand() * 1.15;
      dummy.position.set(tx, ty + s * 1.1, tz);
      dummy.scale.set(s, s * (0.9 + rand() * 0.4), s);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.updateMatrix();
      trees.setMatrixAt(tIdx, dummy.matrix);
      trees.setColorAt(
        tIdx,
        new THREE.Color(greens[Math.floor(rand() * greens.length)]),
      );
      tIdx++;
    }
    trees.count = tIdx;
    trees.instanceMatrix.needsUpdate = true;
    if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
    scene.add(trees);

    // Instanced Chiang Mai valley buildings on the eastern plain
    const bldgCount = 190;
    const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
    const bldgMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
    const buildings = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);
    const facades = [0xf2ede4, 0xe7dfd1, 0xdce4ea, 0xead5c5, 0xf6f0e4];
    let bIdx = 0;
    for (let attempt = 0; attempt < 700 && bIdx < bldgCount; attempt++) {
      const bx = 26 + rand() * 115;
      const bz = -68 + rand() * 185;
      const by = sampleElevation(bx, bz);
      if (by > 10) continue;
      if (Math.hypot(bx - 24, bz - 6) < 18) continue;
      if (Math.hypot(bx - 46, bz - 42) < 22) continue;
      const w = 2.6 + rand() * 4.5;
      const d = 2.6 + rand() * 4.5;
      const h = 2.2 + rand() * 5.8;
      dummy.position.set(bx, by + h / 2, bz);
      dummy.scale.set(w, h, d);
      dummy.rotation.set(0, (Math.floor(rand() * 4) * Math.PI) / 8, 0);
      dummy.updateMatrix();
      buildings.setMatrixAt(bIdx, dummy.matrix);
      buildings.setColorAt(
        bIdx,
        new THREE.Color(facades[Math.floor(rand() * facades.length)]),
      );
      bIdx++;
    }
    buildings.count = bIdx;
    buildings.instanceMatrix.needsUpdate = true;
    if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
    scene.add(buildings);

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      camera.fov = w < h ? 48 : 39;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop + projected landmark floating labels
    const projVec = new THREE.Vector3();
    let rafId = 0;
    const renderLoop = (now: number) => {
      rafId = window.requestAnimationFrame(renderLoop);

      const goal = animGoalRef.current;
      if (goal) {
        const rawT = Math.min(1, (now - goal.startTime) / goal.duration);
        const ease = 1 - Math.pow(1 - rawT, 3);
        camera.position.lerpVectors(goal.startPos, goal.endPos, ease);
        // Gentle vertical lift arc during flight
        camera.position.y += Math.sin(rawT * Math.PI) * 14;
        controls.target.lerpVectors(goal.startTarget, goal.endTarget, ease);
        if (rawT >= 1) animGoalRef.current = null;
      }

      controls.update();
      renderer.render(scene, camera);

      // Update floating landmark labels
      const labelRoot = labelsRef.current;
      if (labelRoot) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        for (const preset of PRESETS) {
          if (!preset.anchor) continue;
          const btn = labelRoot.querySelector<HTMLButtonElement>(
            `[data-dt-label="${preset.id}"]`,
          );
          if (!btn) continue;
          projVec.set(...preset.anchor).project(camera);
          const visible = projVec.z < 1 && projVec.z > -1;
          const sx = (projVec.x * 0.5 + 0.5) * w;
          const sy = (-projVec.y * 0.5 + 0.5) * h;
          const inBounds = sx > 40 && sx < w - 40 && sy > 36 && sy < h - 64;
          btn.hidden = !(visible && inBounds);
          if (!btn.hidden) {
            btn.style.transform = `translate(${sx.toFixed(1)}px, ${(sy - 34).toFixed(1)}px) translate(-50%, -50%)`;
            btn.style.setProperty("--dx", "0px");
            btn.style.setProperty("--dy", "34px");
          }
        }
      }
    };
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, [liveAqi]);

  const handleZoom = (factor: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const dir = camera.position.clone().sub(controls.target);
    dir.multiplyScalar(factor);
    const len = THREE.MathUtils.clamp(dir.length(), 28, 300);
    dir.setLength(len);
    camera.position.copy(controls.target).add(dir);
    controls.update();
  };

  const handleRotate = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const offset = camera.position.clone().sub(controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  };

  const currentPreset =
    PRESETS.find((p) => p.id === activePreset) ?? PRESETS[0];

  const presetIcon = (id: LandmarkId) => {
    if (id === "overview") return <Layers size={16} aria-hidden="true" />;
    if (id === "doi") return <Mountain size={16} aria-hidden="true" />;
    if (id === "cmu") return <Building2 size={16} aria-hidden="true" />;
    return <Waves size={16} aria-hidden="true" />;
  };

  return (
    <section
      className="da-card dt-card"
      data-full={isFullscreen ? "true" : "false"}
      aria-label={t("Chiang Mai 3D landmarks", "ชมเมือง 3D ดอยสุเทพและเชียงใหม่")}
    >
      <div className="dt-buttons">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={activePreset === p.id}
            onClick={() => flyToPreset(p.id)}
          >
            {presetIcon(p.id)}
            {isThai ? p.chipTh : p.chipEn}
          </button>
        ))}
      </div>

      <div className="dt-stage">
        {webglError ? (
          <div className="dt-loading">
            <p>
              {t(
                "WebGL 3D view could not initialize on this device.",
                "ไม่สามารถเปิดมุมมอง 3D WebGL บนอุปกรณ์นี้ได้",
              )}
            </p>
            <button type="button" onClick={onSwitchToDustMap}>
              {t("Open Air Quality Map", "เปิดแผนที่ฝุ่น 6 สถานี")}
            </button>
          </div>
        ) : (
          <>
            <div ref={viewportRef} className="dt-viewport" />

            <div ref={labelsRef} className="dt-labels">
              {PRESETS.filter((p) => p.anchor).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-dt-label={p.id}
                  hidden
                  onClick={() => flyToPreset(p.id)}
                >
                  <i aria-hidden="true" />
                  {isThai ? p.chipTh : p.chipEn} ›
                </button>
              ))}
            </div>

            <div className="dt-side">
              <button
                type="button"
                onClick={() => setIsFullscreen((f) => !f)}
                aria-label={t("Toggle fullscreen", "ขยายเต็มหน้าจอ")}
                title={t("Fullscreen", "เต็มหน้าจอ")}
              >
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
              <button
                type="button"
                onClick={() => handleZoom(0.78)}
                aria-label={t("Zoom in", "ขยาย")}
              >
                <Plus size={18} />
              </button>
              <button
                type="button"
                onClick={() => handleZoom(1.25)}
                aria-label={t("Zoom out", "ย่อ")}
              >
                <Minus size={18} />
              </button>
              <button
                type="button"
                onClick={handleRotate}
                aria-label={t("Rotate 45°", "หมุน 45°")}
              >
                <RotateCw size={18} />
              </button>
              <button
                type="button"
                onClick={() => flyToPreset("overview")}
                aria-label={t("Recenter overview", "กลับมุมมองเริ่มต้น")}
              >
                <Compass size={18} />
              </button>
            </div>

            <div className="dt-caption">
              <h2>
                {isThai ? currentPreset.titleTh : currentPreset.titleEn}
              </h2>
              <p>
                {t(
                  "Drag to orbit · Pinch or scroll to zoom",
                  "ลากเพื่อหมุนมุมมอง · จีบนิ้วหรือเลื่อนลูกกลิ้งเพื่อซูม",
                )}
                {liveAqi !== null && liveAqi !== undefined
                  ? ` · ${t("Atmospheric haze synced to AQI", "ความฟุ้งของหมอกจำลองตามค่า AQI")} ${liveAqi}`
                  : ""}
              </p>
            </div>
          </>
        )}
      </div>

      <div className="dt-notes">
        <span>
          {t(
            "Interactive 3D Doi Suthep–CMU basin · Illustrative landmarks & live-AQI atmospheric visibility",
            "โมเดล 3D แอ่งดอยสุเทพ–มช. · แลนด์มาร์กจำลองพร้อมระดับหมอกควันตามค่า AQI จริง",
          )}
        </span>
      </div>
    </section>
  );
}
