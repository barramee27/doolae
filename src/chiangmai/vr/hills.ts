import * as T from "three";
import { field, closeBounds, sites, limit, smooth, random } from "../doi/geo";
import type { Zone } from "./types";

export async function getRelief(signal: AbortSignal) {
  const res = await fetch(`${import.meta.env.BASE_URL}doi/doi.bin`, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!res.ok) throw Error("Missing elevation grid");
  return field(await res.arrayBuffer(), 513, 401, closeBounds);
}

function sky() {
  const mesh = new T.Mesh(
    new T.SphereGeometry(9900, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 pos;
 void main(){
  pos=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
      fragmentShader: `varying vec3 pos;
 float hash(vec2 p){
   vec3 p3=fract(vec3(p.xyx)*.1031);
   p3+=dot(p3,p3.yzx+33.33);
   return fract((p3.x+p3.y)*p3.z);
 }
 float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 void main(){
   vec3 d=normalize(pos);
   float a=max(.0,d.y);
   float sun=clamp(dot(d,normalize(vec3(-.85,.52,.25))),0.,1.);
   vec3 c=mix(vec3(.94,.893,.713), vec3(.168,.546,.85),smoothstep(-.06,.45,a));
   c=mix(c,vec3(.032,.255,.637),smoothstep(.18,1.,a));
   vec2 p=d.xz*1.2/(a+.04);
   float clouds=noise(p)*.54+noise(p*2.3)*.27+noise(p*4.9)*.125+noise(p*10.8)*.055;
   float cloud=smoothstep(.51,.68,clouds)*smoothstep(.02,.26,a);
   c=mix(c,mix(vec3(.72,.797,.84),vec3(1.,.982,.91),smoothstep(.49,.74,clouds)),cloud*.86);
   c+=vec3(1.,.709,.359)*(.32*pow(sun,6.)+.47*pow(sun,68.)+.48*pow(sun,560.));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }`,
    }),
  );
  mesh.renderOrder = -100;
  return mesh;
}

// The near shore and grounds are a stage set. The skyline samples Chiang Mai's elevation grid.
export function landscape(zone: Zone, dem: Awaited<ReturnType<typeof getRelief>>) {
  const group = new T.Group();
  group.add(sky());
  const [cx, cz] = sites[zone];
  const base = dem.elevation(cx, cz);
  const seed = random(164);
  const count = 320,
    layers = 63;
  const v: number[] = [],
    rgb: number[] = [],
    ix: number[] = [];
  const fog = new T.Color(0xbfdae4);
  const sun = new T.Vector3(-0.52, 0.72, 0.6).normalize();
  for (let j = 0; j <= layers; j++) {
    const r = 100 + (j / layers) ** 1.72 * 6520;
    for (let i = 0; i < count; i++) {
      const theta = (2 * Math.PI * i) / count;
      const x = r * Math.cos(theta),
        z = r * Math.sin(theta);
      const dx = cx + x,
        dz = cz + z;
      const h = dem.elevation(dx, dz) - base;
      const edge = limit((r - 115) / 480, 0, 1);
      const terrain = zone === "temple" ? h : h * 1.22;
      const tree =
        6 + 8 * Math.sin(3 * theta + 1) + 6 * Math.cos(6 * theta + 0.6) + 2 * Math.sin(19 * theta);
      let y = terrain * edge + Math.max(1, tree) * (1 - edge) + seed() * Math.min(10, 2 + r / 270);
      if (zone === "temple") y = Math.max(y, -r * 0.16);
      if (j === 0) y = -22;
      if (j === layers) y = -1100;
      v.push(x, y, z);
      const nx = dem.elevation(dx - 48, dz) - dem.elevation(dx + 48, dz);
      const nz = dem.elevation(dx, dz - 48) - dem.elevation(dx, dz + 48);
      const n = new T.Vector3(nx, 89, nz).normalize();
      const light = limit(n.dot(sun), 0, 1);
      const c = new T.Color(0x154c49).lerp(new T.Color(0x85a955), light * light);
      c.multiplyScalar(0.69 + seed() * 0.27);
      c.lerp(fog, 0.04 + 0.63 * smooth(0, 5650, r));
      rgb.push(c.r, c.g, c.b);
      const u = j * count + i,
        w = j * count + ((i + 1) % count);
      if (j > 0) ix.push(u - count, u, w, w, w - count, u - count);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  geo.setIndex(ix);
  const hills = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, fog: false }),
  );
  group.add(hills);
  const skyline = forest();
  group.add(skyline);
  return group;
}

// Overlapping crowns provide a continuous tree line with one draw call.
function forest() {
  const el = document.createElement("canvas");
  el.width = 2048;
  el.height = 384;
  const pen = el.getContext("2d");
  if (!pen) throw Error("No canvas context");
  const seed = random(901);
  for (let j = 0; j < 3; j++) {
    for (let i = -120; i < 2150; i += 9 + seed() * 19) {
      const r = 34 + seed() * 64;
      const y = 178 + Math.sin(i * 0.006) * 27 + Math.sin(i * 0.015) * 17 + seed() * 56 + j * 37;
      const c = new T.Color([0x568560, 0x376e52, 0x285c49][j]).multiplyScalar(0.7 + seed() * 0.7);
      pen.fillStyle = c.getStyle();
      pen.fillRect(i - r * 0.62, y, r * 1.3, 384 - y);
      for (let k = 0; k < 130; k++) {
        const a = seed() * Math.PI * 2,
          l = r * Math.sqrt(seed()),
          xx = i + Math.cos(a) * l,
          yy = y + Math.sin(a) * l * 0.9;
        for (const x of [xx, xx < 1024 ? xx + 2048 : xx - 2048]) {
          if (x < -30 || x > 2078) continue;
          pen.beginPath();
          pen.arc(x, yy, 2 + seed() * 10, 0, Math.PI * 2);
          pen.fill();
        }
      }
    }
  }
  const tex = new T.CanvasTexture(el);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.repeat.x = 6;
  const geo = new T.CylinderGeometry(131, 131, 32, 96, 1, true);
  const line = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: T.BackSide }));
  line.position.y = 10;
  return line;
}
