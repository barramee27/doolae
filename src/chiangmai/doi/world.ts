import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { city } from "./buildings";
import { terrain } from "./terrain";
import { geography, directory, sites, type Site, type View, type Land, limit, smooth } from "./geo";
import { createCampus, createGate, createPavilion, createTemple } from "./models";

export interface World {
  jump: (view: View, instant?: boolean) => void;
  zoom: (factor: number) => void;
  spin: () => void;
  labels: () => void;
  dispose: () => void;
}
export async function landscape(
  host: HTMLElement,
  signal: AbortSignal,
  onError: () => void,
): Promise<World> {
  async function get(name: string) {
    const response = await fetch(directory + name, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw Error("Map data unavailable");
    return response;
  }
  async function loadGround() {
    const blob = await get("ground.webp").then((r) => r.blob());
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const [close, far, land, atlas, grove] = await Promise.all([
    get("doi.bin").then((r) => r.arrayBuffer()),
    get("basin.bin").then((r) => r.arrayBuffer()),
    get("land.json").then((r) => r.json() as Promise<Land>),
    loadGround(),
    get("grove.bin").then((r) => r.arrayBuffer()),
  ]);
  signal.throwIfAborted();
  const g = geography(close, far, land);
  const phone = host.clientWidth < 640;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, 1, 3, 33000);
  scene.background = new T.Color(0xd5e8ef);
  scene.fog = new T.FogExp2(0xd5e8ef, 0.000095);
  const sky = new T.Mesh(
    new T.SphereGeometry(26000, 32, 20),
    new T.ShaderMaterial({
      vertexShader:
        "varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: `varying vec3 v;
    void main(){
     vec3 n=normalize(v);
     float t=pow(clamp(n.y*1.85,0.,1.),.66);
     vec3 sky=mix(vec3(.672,.81,.864), vec3(.12,.47,.82),t);
     float m=max(dot(n,normalize(vec3(-.72,.25,-.68))),0.);
     gl_FragColor=vec4(mix(sky,vec3(1.,.952,.845),pow(m,12.)*.63),1.);
     #include <colorspace_fragment>
    }`,
      side: T.BackSide,
      depthWrite: false,
    }),
  );
  sky.renderOrder = -1000;
  scene.add(sky);
  const meshTerrain = terrain(g, phone, atlas, grove);
  const urban = city(g);
  scene.add(meshTerrain, urban);
  const placement = [
    [createTemple(), sites.temple, 2.7, 0.12],
    [createCampus(), sites.campus, 2.65, 0],
    [createGate(), sites.gate, 2.1, Math.PI * 0.68],
    [createPavilion(), sites.sala, 1.85, 0.24],
  ] as const;
  for (const [model, [x, z], size, yaw] of placement) {
    model.position.set(x, g.y(x, z) + 0.72, z);
    model.rotation.y = yaw;
    model.scale.setScalar(size);
    scene.add(model);
  }
  const light = new T.DirectionalLight(0xffedce, 2.25);
  light.position.set(2350, 4450, 1950);
  scene.add(light, new T.HemisphereLight(0xfffefa, 0xb9cfc6, 1.76));
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
  });
  const dpr = Math.min(devicePixelRatio || 1, phone ? 1.6 : 1.45);
  renderer.setPixelRatio(dpr);
  const canvas = renderer.domElement;
  const labels = host.querySelector(".dt-labels");
  host.insertBefore(canvas, labels);
  canvas.addEventListener("webglcontextlost", onError);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.135;
  controls.minDistance = 110;
  controls.maxDistance = 11600;
  controls.minPolarAngle = 0.1;
  controls.maxPolarAngle = 1.455;
  controls.screenSpacePanning = false;
  controls.panSpeed = 0.68;
  controls.rotateSpeed = 0.68;
  controls.zoomSpeed = 0.82;
  const tagSlots = (["temple", "lake", "campus"] as const).map((k) => {
    const [x, z] = sites[k];
    return {
      site: k,
      el: host.querySelector<HTMLButtonElement>(`[data-site="${k}"]`),
      p: new T.Vector3(x, g.y(x, z) + (k === "temple" ? 92 : k === "campus" ? 64 : 3), z),
    };
  });
  const p = new T.Vector3();
  function position(site: Site | View) {
    const portrait = camera.aspect < 1.06;
    const adj = limit(1.38 / camera.aspect, 1, 1.6);
    if (site === "view") {
      const focus = new T.Vector3(-140, 467, 46);
      const distance = portrait ? 6470 : 4350 * adj;
      const unit = (
        portrait ? new T.Vector3(0.76, 0.47, 0.42) : new T.Vector3(0.38, 0.48, 0.79)
      ).normalize();
      return { focus, eye: focus.clone().addScaledVector(unit, distance) };
    }
    const [x, z] = sites[site];
    const focus = new T.Vector3(x, g.y(x, z) + (site === "temple" ? 20 : site === "campus" ? 18 : 0), z);
    const unit =
      site === "temple"
        ? new T.Vector3(121, 131, 219)
        : site === "campus"
          ? new T.Vector3(215, 129, 181)
          : new T.Vector3(638, 254, 207);
    return { focus, eye: focus.clone().addScaledVector(unit, adj) };
  }
  let chosen: View | null = "view";
  let waking = 0;
  let holding = false;
  let disposed = false;
  let motion: {
    from: T.Vector3;
    to: T.Vector3;
    start: T.Vector3;
    end: T.Vector3;
    since: number;
    duration: number;
    lift: number;
  } | null = null;
  const reduce = window.matchMedia("(prefers-reduced-motion:reduce)").matches;
  function updateTags() {
    const w = host.clientWidth,
      h = host.clientHeight;
    const occupied: { x: number; y: number }[] = [];
    for (const { site, p: point, el } of tagSlots) {
      if (!el) continue;
      p.copy(point).project(camera);
      const x = ((p.x + 1) * w) / 2;
      const y = ((1 - p.y) * h) / 2;
      const small = w < 570;
      const skip = chosen === site || p.z <= 0 || p.z >= 1 || x < 8 || x > w - 6 || y < 12 || y > h - 10;
      if (skip || (x > w - 54 && y < 253)) {
        el.hidden = true;
        continue;
      }
      const rightInset = y < 290 ? (small ? 104 : 136) : small ? 55 : 73;
      const left = limit(x, small ? 52 : 75, w - rightInset);
      let top = limit(y - 29, 31, h - 34);
      if (
        occupied.some(
          (other) => Math.abs(left - other.x) < (small ? 98 : 126) && Math.abs(top - other.y) < 43,
        )
      )
        top = Math.min(h - 30, top + 48);
      occupied.push({ x: left, y: top });
      el.hidden = false;
      el.style.transform = `translate3d(${left}px,${top}px,0) translate(-50%,-50%)`;
      el.style.setProperty("--dx", `${x - left}px`);
      el.style.setProperty("--dy", `${y - top}px`);
    }
  }
  function render() {
    if (disposed) return;
    sky.position.copy(camera.position);
    renderer.render(scene, camera);
    updateTags();
  }
  function wake() {
    if (!waking && !disposed) waking = requestAnimationFrame(frame);
  }
  function frame(time: number) {
    waking = 0;
    if (disposed || document.hidden) return;
    if (motion) {
      const t = limit((time - motion.since) / motion.duration, 0, 1);
      const s = smooth(0, 1, t);
      camera.position.lerpVectors(motion.from, motion.to, s);
      camera.position.y += Math.sin(Math.PI * s) * motion.lift;
      controls.target.lerpVectors(motion.start, motion.end, s);
      if (t >= 1) motion = null;
    }
    const changed = controls.update();
    const c = camera.position;
    const minimum = g.y(c.x, c.z) + 54;
    if (c.y < minimum) {
      c.y = minimum;
      camera.lookAt(controls.target);
    }
    if (!motion) {
      const t = controls.target;
      t.x = limit(t.x, g.near.left + 300, g.near.right - 300);
      t.z = limit(t.z, g.near.top + 300, g.near.bottom - 300);
      if (!chosen) t.y = limit(t.y, g.y(t.x, t.z) - 25, g.y(t.x, t.z) + 440);
    }
    render();
    if (motion || holding || changed) wake();
  }
  function fly(eye: T.Vector3, focus: T.Vector3, duration: number, lift = 0) {
    if (reduce || duration === 0) {
      motion = null;
      camera.position.copy(eye);
      controls.target.copy(focus);
      controls.update();
      render();
    } else {
      motion = {
        from: camera.position.clone(),
        to: eye,
        start: controls.target.clone(),
        end: focus,
        since: performance.now(),
        duration,
        lift,
      };
      wake();
    }
  }
  function jump(site: View, instant = false) {
    chosen = site;
    const { eye, focus } = position(site);
    const distance = camera.position.distanceTo(eye);
    fly(eye, focus, instant ? 0 : limit(distance * 0.34, 720, 1680), Math.min(1350, distance * 0.25));
  }
  const begin = () => {
    motion = null;
    holding = true;
    chosen = null;
    wake();
  };
  const end = () => {
    holding = false;
    wake();
  };
  controls.addEventListener("start", begin);
  controls.addEventListener("change", wake);
  controls.addEventListener("end", end);
  const size = () => {
    if (disposed) return;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.fov = w < h ? 48 : 39;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (chosen) jump(chosen, true);
    else wake();
  };
  const observer = new ResizeObserver(size);
  observer.observe(host);
  document.addEventListener("visibilitychange", wake);
  size();
  return {
    labels: wake,
    jump,
    zoom(factor) {
      const t = controls.target;
      const offset = camera.position.clone().sub(t).multiplyScalar(factor);
      const distance = limit(offset.length(), controls.minDistance, controls.maxDistance);
      fly(offset.setLength(distance).add(t), t.clone(), 280);
    },
    spin() {
      const focus = controls.target.clone();
      const p = camera.position
        .clone()
        .sub(focus)
        .applyAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 4)
        .add(focus);
      fly(p, focus, 610);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(waking);
      observer.disconnect();
      document.removeEventListener("visibilitychange", wake);
      controls.dispose();
      canvas.removeEventListener("webglcontextlost", onError);
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          if (obj instanceof T.InstancedMesh) obj.dispose();
          obj.geometry.dispose();
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of materials) {
            m.map?.dispose();
            m.dispose();
          }
        }
      });

      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
