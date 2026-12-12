import * as T from "three";
import { limit } from "../doi/geo";
import { greenery } from "./greenery";
import { headset } from "./headset";
import { getRelief, landscape } from "./hills";
import { lake } from "./lake";
import { campus, temple } from "./places";
import type { Place, Pose, Zone } from "./types";
import { eyeHeight, move, onPath, walkingSpeed } from "./motion";

interface Options {
  status: (s: State) => void;
  compass: (yaw: number) => void;
  xr: (ready: boolean) => void;
  failure: (kind: "vr" | "map") => void;
}
export interface State {
  zone: Zone;
  index: number;
  total: number;
  meters: number;
  auto: boolean;
  immersive: boolean;
}
export const initial: State = {
  zone: "lake",
  index: 0,
  total: 0,
  meters: 0,
  auto: false,
  immersive: false,
};
function dispose(root: T.Object3D) {
  const assets = new Set<T.BufferGeometry | T.Texture | T.Material>();
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return;
    if (mesh instanceof T.InstancedMesh) mesh.dispose();
    if ("getRenderTarget" in mesh && typeof mesh.getRenderTarget === "function")
      mesh.getRenderTarget().dispose();
    assets.add(mesh.geometry);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of materials) {
      if (m.map) assets.add(m.map);
      assets.add(m);
    }
  });
  for (const resource of assets) resource.dispose();
}

export async function walker(host: HTMLElement, signal: AbortSignal, options: Options) {
  const grid = await getRelief(signal);
  signal.throwIfAborted();
  const mobile = host.clientWidth < 820 || navigator.maxTouchPoints > 1;
  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.4 : 1.35));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "3D · WASD");
  host.append(canvas);
  const scene = new T.Scene();
  scene.background = new T.Color(0xc3e0ec);
  scene.fog = new T.FogExp2(0xc5dfe4, 0.0035);
  const camera = new T.PerspectiveCamera(65, 1, 0.062, 11200);
  const rig = new T.Group();
  camera.position.y = eyeHeight;
  rig.add(camera);
  const light = new T.DirectionalLight(0xffedcd, 2.28);
  light.position.set(-28, 48, 32);
  light.castShadow = true;
  light.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  Object.assign(light.shadow.camera, {
    left: -48,
    right: 48,
    top: 48,
    bottom: -48,
    near: 0.6,
    far: 147,
  });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias = -0.00022;
  light.shadow.normalBias = 0.036;
  light.shadow.radius = 2;
  scene.add(rig, light, light.target, new T.HemisphereLight(0xfffdf8, 0xb2c7ad, 1.72));
  const state = { ...initial };
  let area: Place;
  let route = 0,
    wait = 0,
    walked = 0,
    lastYaw = Infinity;
  let stickX = 0,
    stickZ = 0,
    time = 0,
    prev = 0;
  let tap: T.Vector3 | null = null;
  let dirty = true,
    paused = false,
    dead = false;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const keys = new Set<string>();
  const notify = () => {
    if (!dead) options.status({ ...state });
  };
  function look(yaw: number, pitch: number) {
    rig.rotation.y = yaw;
    if (!state.immersive) camera.rotation.x = limit(pitch, -1.17, 1.34);
    dirty = true;
  }
  function at(pose: Pose) {
    rig.position.set(pose[0], 0, pose[1]);
    look(pose[2], pose[3]);
  }
  function stop() {
    keys.clear();
    stickX = stickZ = 0;
    tap = null;
    if (state.auto) {
      state.auto = false;
      notify();
    }
  }
  function jump(i: number) {
    stop();
    state.index = (i + area.stops.length) % area.stops.length;
    at(area.stops[state.index]);
    route = 0;
    wait = 0;
    notify();
  }
  function visit(zone: Zone) {
    stop();
    if (area && state.zone === zone) {
      jump(0);
      return;
    }
    const next = zone === "lake" ? lake(mobile) : zone === "campus" ? campus() : temple();
    next.root.add(landscape(zone, grid), greenery(next.trees, next.beds, mobile));
    if (area) {
      scene.remove(area.root);
      dispose(area.root);
    }
    area = next;
    scene.add(area.root);
    state.zone = zone;
    state.total = area.stops.length;
    renderer.shadowMap.needsUpdate = true;
    jump(0);
  }
  function step(x: number, z: number) {
    const d = move(rig.position, x, z, area.walkable);
    if (d > 0) {
      walked += d;
      dirty = true;
    }
    return d;
  }
  function tour() {
    if (state.immersive) return;
    const enabled = !state.auto;
    stop();
    if (enabled) {
      const j = state.index;
      if (j === area.stops.length - 1) jump(0);
      else {
        const here = onPath(area.stops[j], area.stops[j + 1], route);
        if (Math.hypot(here[0] - rig.position.x, here[1] - rig.position.z) > 0.16) jump(j);
      }
      state.auto = true;
    }
    notify();
  }
  function size() {
    if (dead || state.immersive || !host.clientWidth || !host.clientHeight) return;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.fov = camera.aspect < 0.82 ? 83 : camera.aspect > 2.2 ? 57 : 66;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    dirty = true;
  }
  function disposeWorld() {
    if (dead) return;
    dead = true;
    renderer.setAnimationLoop(null);
    if (area) dispose(area.root);
    light.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  try {
    visit("lake");
  } catch (e) {
    disposeWorld();
    throw e;
  }
  const vr = headset(renderer, rig, camera, {
    available: options.xr,
    step,
    next: () => jump(state.index + 1),
    switchPlace: () =>
      visit(state.zone === "lake" ? "campus" : state.zone === "campus" ? "temple" : "lake"),
    active: (on) => {
      stop();
      state.immersive = on;
      notify();
      if (!on) {
        camera.rotation.x = area.stops[state.index][3];
        size();
      }
      dirty = true;
    },
    error: () => options.failure("vr"),
  });
  function advance(dt: number) {
    const a = area.stops[state.index],
      b = area.stops[state.index + 1];
    if (!b) {
      stop();
      return;
    }
    if (wait > 0) {
      wait -= dt;
      return;
    }
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const speed = Math.min(1, route + (dt * walkingSpeed) / Math.max(0.05, dist));
    const dest = onPath(a, b, speed);
    if (!area.walkable(dest[0], dest[1])) {
      stop();
      return;
    }
    walked += (speed - route) * dist;
    route = speed;
    at(dest);
    if (route === 1) {
      state.index++;
      route = 0;
      wait = 1.3;
      if (state.index === area.stops.length - 1) state.auto = false;
      notify();
    }
  }
  function manual(dt: number) {
    const hit = (...names: string[]) => (names.some((k) => keys.has(k)) ? 1 : 0);
    const yaw = hit("ArrowLeft", "KeyQ") - hit("ArrowRight", "KeyE");
    const pitch = hit("PageUp") - hit("PageDown");
    if (yaw || pitch) look(rig.rotation.y + yaw * dt * 1.53, camera.rotation.x + pitch * dt);
    const forward = hit("KeyW", "ArrowUp") - hit("KeyS", "ArrowDown") - stickZ;
    const side = hit("KeyD") - hit("KeyA") + stickX;
    const scale = (walkingSpeed * dt) / Math.max(1, Math.hypot(forward, side));
    if (forward || side) {
      const s = Math.sin(rig.rotation.y),
        c = Math.cos(rig.rotation.y);
      step((side * c - forward * s) * scale, (-forward * c - side * s) * scale);
    } else if (tap) {
      const dx = tap.x - rig.position.x,
        dz = tap.z - rig.position.z;
      const dist = Math.hypot(dx, dz);
      const amount = Math.min(1, scale / Math.max(0.01, dist));
      if (dist < 0.036 || step(dx * amount, dz * amount) < 0.001) tap = null;
    }
  }
  let rendered = -100;
  function frame(now: number) {
    if (dead) return;
    const dt = Math.max(0, Math.min(0.055, (now - prev) * 0.001));
    prev = now;
    if (!state.immersive && (document.hidden || paused)) return;
    time += dt;
    if (state.immersive) vr.update(dt);
    else if (state.auto) advance(dt);
    else manual(dt);
    if (Math.floor(walked) !== state.meters) {
      state.meters = Math.floor(walked);
      notify();
    }
    if (lastYaw !== rig.rotation.y) {
      lastYaw = rig.rotation.y;
      options.compass(lastYaw);
    }
    if (!dirty && !state.immersive && (!area.animate || reduce || now - rendered < 48)) return;
    if (!reduce) area.animate?.(time);
    renderer.render(scene, camera);
    rendered = now;
    dirty = false;
  }
  let pointer = -1,
    startX = 0,
    startY = 0,
    drag = false,
    yaw = 0,
    pitch = 0;
  const ray = new T.Raycaster();
  const floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (pointer !== -1 || e.button !== 0) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      pointer = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      drag = false;
      yaw = rig.rotation.y;
      pitch = camera.rotation.x;
      if (state.auto) stop();
      tap = null;
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== pointer) return;
      const x = e.clientX - startX,
        y = e.clientY - startY;
      if (Math.hypot(x, y) > 4) drag = true;
      if (drag)
        look(
          yaw - (x * 3.4) / Math.max(420, canvas.clientWidth),
          pitch - (y * 2.2) / canvas.clientHeight,
        );
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerId !== pointer) return;
      pointer = -1;
      if (drag) return;
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new T.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          1 - ((e.clientY - r.top) / r.height) * 2,
        ),
        camera,
      );
      const target = ray.ray.intersectPlane(floor, new T.Vector3());
      if (target && area.walkable(target.x, target.z)) tap = target;
    },
    { signal },
  );
  canvas.addEventListener(
    "lostpointercapture",
    () => {
      pointer = -1;
    },
    { signal },
  );
  const valid = new Set([
    "KeyW",
    "KeyS",
    "KeyA",
    "KeyD",
    "KeyQ",
    "KeyE",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "PageUp",
    "PageDown",
  ]);
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || paused || state.immersive) return;
      if (valid.has(e.code)) {
        e.preventDefault();
        if (state.auto) stop();
        tap = null;
        keys.add(e.code);
      }
      if (!e.repeat && e.code === "KeyR") jump(0);
    },
    { signal },
  );
  window.addEventListener("keyup", (e) => keys.delete(e.code), { signal });
  window.addEventListener("blur", stop, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) stop();
      dirty = true;
    },
    { signal },
  );
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      if (!dead) options.failure("map");
    },
    { signal },
  );
  const observer = new ResizeObserver(size);
  observer.observe(host);
  size();
  renderer.setAnimationLoop(frame);
  return {
    visit,
    jump,
    tour,
    stick(x: number, z: number) {
      if (state.auto) stop();
      tap = null;
      stickX = x;
      stickZ = z;
    },
    enter: () => vr.enter(),
    end: () => vr.end(),
    pause(on: boolean) {
      paused = on;
      if (on) stop();
      dirty = true;
    },
    dispose() {
      observer.disconnect();
      vr.dispose();
      disposeWorld();
    },
  };
}
export type Walker = Awaited<ReturnType<typeof walker>>;
