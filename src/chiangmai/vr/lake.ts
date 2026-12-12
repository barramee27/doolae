import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { createPavilion } from "../doi/models";
import { Model, tau, timber } from "../doi/modelsMesh";
import { random } from "../doi/geo";
import type { Place, Pose } from "./types";

function reservoir(mobile: boolean) {
  const water = new Reflector(new T.PlaneGeometry(410, 410), {
    textureWidth: mobile ? 384 : 800,
    textureHeight: mobile ? 256 : 450,
    multisample: 0,
    shader: {
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        clock: { value: 0 },
        mirror: { value: 0 },
      },
      vertexShader: `uniform mat4 textureMatrix;
      varying vec4 ref;
      varying vec3 p;
      void main(){
       ref=textureMatrix*vec4(position,1.);
       p=(modelMatrix*vec4(position,1.)).xyz;
       gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `uniform sampler2D tDiffuse;
      uniform float clock,mirror;
      varying vec4 ref;
      varying vec3 p;
      void main(){
       vec2 q=p.xz;
       float a=sin(q.y*6.+q.x*1.8+clock*1.38)+sin(q.x*6.+q.y*3.-clock*1.1);
       float b=sin(q.y*19.-q.x*3.+a*1.6+clock*1.3)+cos(dot(q,vec2(3.,13.))-clock*.7);
       vec3 v=normalize(cameraPosition-p);
       float f=pow(1.-max(v.y,0.),3.);
       vec3 refl=mix(vec3(.042,.22,.18),vec3(.46,.72,.93),1.-smoothstep(.62,.925,f));
       if(mirror>.5) refl=texture2D(tDiffuse,ref.xy/ref.w+vec2(.0016*b,.004*a+.002*b)).rgb;
       float l=clamp(.44+.055*a+.026*b,0.,1.);
       vec3 c=mix(vec3(.013,.196,.17),vec3(.126,.46,.397),l);
       c=mix(c,refl,.22+f*.53);
       c+=vec3(.5,.81,.85)*smoothstep(1.84,2.,b)*.124;
       gl_FragColor=vec4(c,1.);
       #include <colorspace_fragment>
      }`,
    },
  });
  water.name = "Ang Kaew";
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.63;
  const mat = water.material;
  if (!(mat instanceof T.ShaderMaterial)) throw Error("Water material unavailable");
  const reflect = water.onBeforeRender;
  // A single planar reflection is not stereo. In a headset both eyes use the ripple shader.
  const eye = new T.Vector3(Infinity, 0, 0),
    orientation = new T.Quaternion();
  let aspect = 0;
  water.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    const mirror = !renderer.xr.isPresenting && renderer.extensions.has("EXT_color_buffer_float");
    mat.uniforms.mirror.value = mirror ? 1 : 0;
    if (!mirror) return;
    const position = camera.getWorldPosition(new T.Vector3()),
      q = camera.getWorldQuaternion(new T.Quaternion());
    const ratio = camera.projectionMatrix.elements[0];
    if (
      eye.distanceToSquared(position) < 0.001 &&
      Math.abs(orientation.dot(q)) > 0.999999 &&
      ratio === aspect
    )
      return;
    aspect = ratio;
    eye.copy(position);
    orientation.copy(q);
    reflect.call(this, renderer, scene, camera, geometry, material, group);
  };
  return {
    water,
    tick: (time: number) => {
      mat.uniforms.clock.value = time;
    },
  };
}

function lawn() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (!ctx) throw Error("Lawn unavailable");
  const seed = random(381);
  ctx.fillStyle = "#789849";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 36000; i++) {
    ctx.fillStyle = i % 2 ? "rgba(248,240,172,.18)" : "rgba(42,71,33,.22)";
    ctx.fillRect(seed() * 512, seed() * 512, seed() * 3, seed() * 6);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.wrapT = T.RepeatWrapping;
  map.repeat.set(18, 27);
  map.anisotropy = 4;
  return new T.MeshLambertMaterial({ map });
}

function wildShore(m: Model) {
  const seed = random(29);
  for (let i = 0; i < 200; i++) {
    const a = (i / 200) * tau;
    const r = 87 + Math.sin(a * 5) * 8 + Math.cos(a * 9) * 3;
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    const w = 4 + seed() * 7;
    m.oval(0x788d46, x, -0.74, z, 11, 1.9, 10);
    m.oval(0x315841, x, 1.13, z, w, 1.5 + seed() * 1.5, w);
    for (let j = 0; j < 3; j++)
      m.oval(
        [0x477747, 0x628344, 0x427850, 0x70944e][i % 4],
        x + seed() * 5,
        1 + seed() * 2,
        z + seed() * 7,
        w * 0.36,
        1.3 + seed() * 1.7,
        w * 0.45,
      );
  }
  for (let i = 0; i < 93; i++) {
    const x = 18 - seed() * 6,
      z = -24 + seed() * 19;
    const r = 0.09 + seed() * 0.15;
    m.disk(i % 2 ? 0x4b8b49 : 0x457543, x, -0.598, z, r, 0.019, 11);
    if (i % 8 === 0) {
      for (let j = 0; j < 7; j++) {
        const a = (tau * j) / 7;
        m.oval(
          j % 2 ? 0xffb1c2 : 0xf4e5c8,
          x + 0.08 * Math.sin(a),
          -0.52,
          z + 0.08 * Math.cos(a),
          0.052,
          0.076,
          0.049,
          5,
        );
      }
      m.oval(0xf7c95e, x, -0.497, z, 0.064, 0.071, 0.059);
    }
  }
}

export function lake(mobile: boolean): Place {
  const root = new T.Group();
  const { water, tick } = reservoir(mobile);
  const pavilion = createPavilion();
  pavilion.position.y = -0.586;
  root.add(water, pavilion);
  const near = new Model(),
    far = new Model();
  const seed = random(331);
  const trees: Place["trees"] = [];
  const beds: Place["beds"] = [];
  const grass = lawn();
  for (let k = 0; k < 62; k++) {
    const a = (tau * k) / 62;
    const r = 82 + Math.sin(a * 5) * 8 + Math.cos(a * 9) * 3;
    trees.push([Math.sin(a) * r, Math.cos(a) * r, 6.5 + seed() * 8.7]);
  }
  for (const side of [-1, 1]) {
    const sign = side;
    const bank = new T.Mesh(new T.BoxGeometry(72, 2, 108), grass);
    bank.position.set(sign * 55.85, -1.043, 0);
    bank.receiveShadow = true;
    root.add(bank);
    const x = 22.5 * sign;
    near.box(0xa9a090, x, -0.12, 0, 4.9, 0.21, 84);
    for (let i = -41; i < 41; i++) {
      const z = i + 0.5;
      for (let j = -1; j <= 1; j++) {
        near.box(
          [0xc6bfad, 0xd7cfb9, 0xbbb49e, 0xd1c7b3][Math.floor(seed() * 4)],
          x + 1.5 * j,
          -0.035,
          z,
          1.484,
          0.07,
          0.986,
        );
      }
      if (Math.abs(z) > 1.55) {
        near.box(0xa19b88, 20.15 * sign, -0.28, z, 0.35, 0.81, 0.99);
        near.oval(
          0x787b67,
          (19.3 + seed() * 0.36) * sign,
          -0.51,
          z,
          0.48 + seed() * 0.42,
          0.44 + seed() * 0.24,
          0.79,
        );
      }
      if (i % 3 === 0 && Math.abs(z) > 2) beds.push([sign * 25.5, z, 1.25]);
    }
    for (let i = 0; i < 17; i++) {
      const z = (i - 8) * 5.8;
      trees.push([sign * (26.5 + seed() * 4), z + seed() * 2, 7.5 + seed() * 6]);
      trees.push([sign * (35 + seed() * 15), z + seed() * 7, 13 + seed() * 9]);
    }
    for (let i = -36; i <= 36; i += 9) {
      if (i === 0) continue;
      const a = sign * 25.5;
      near.box(0x455745, a, -0.025, i, 1.48, 0.28, 2.8);
      for (const k of [-1, 1]) {
        near.box(0x38473f, a, 0.29, i + k, 0.53, 0.4, 0.13);
      }
      for (let j = 0; j < 5; j++) {
        near.box(timber, a + (j - 2) * 0.115, 0.496, i, 0.107, 0.081, 2.61);
        near.box(0x805139, a + sign * 0.26, 0.66 + j * 0.09, i, 0.072, 0.073, 2.61);
      }
    }
  }
  wildShore(far);
  const distant = far.finish("Forest shoreline");
  distant.traverse((child) => {
    child.castShadow = false;
  });
  root.add(distant, near.finish("Ang Kaew lakeside"));
  const spawn: Pose = [18.25, 0.05, mobile ? 1.425 : 1.184, 0.06];
  const stops: Pose[] = [
    spawn,
    [9.8, 0, 1.46, 0.155],
    [0, 0, 0.04, 0.046],
    [-10, 0, 1.24, 0.008],
    [-22, 0, -1.21, 0.012],
    [-22, -14, -1.97, 0.036],
  ];
  return {
    root,
    spawn,
    trees,
    beds,
    stops,
    animate: tick,
    walkable: (x, z) =>
      Math.abs(x) <= 22.5 + 1.94 &&
      Math.abs(z) <= 39 &&
      (Math.abs(x) >= 20.48 || Math.abs(z) < 1.02 || (Math.abs(x) < 3.74 && Math.abs(z) < 2.45)),
  };
}
