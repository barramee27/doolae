import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import * as T from "three";
import { headset } from "../src/chiangmai/vr/headset.ts";

function fixture(t: TestContext, denied = false) {
  const actions: string[] = [];
  const left = [0, 0, 0, -1];
  const right = [0, 0, 0, 0];
  const session = Object.assign(new EventTarget(), {
    visibilityState: "visible",
    inputSources: [
      { handedness: "left", gamepad: { axes: left } },
      { handedness: "right", gamepad: { axes: right } },
    ],
    requestReferenceSpace: async () => ({}),
    end: async () => session.dispatchEvent(new Event("end")),
  });
  const system = Object.assign(new EventTarget(), {
    isSessionSupported: async (mode: string) => mode === "immersive-vr",
    requestSession: async () => {
      if (denied) throw new Error("Permission denied");
      return session;
    },
  });
  const original = Object.getOwnPropertyDescriptor(navigator, "xr");
  Object.defineProperty(navigator, "xr", { configurable: true, value: system });
  t.after(() => {
    if (original) Object.defineProperty(navigator, "xr", original);
    else Reflect.deleteProperty(navigator, "xr");
  });

  const rig = new T.Group();
  const camera = new T.PerspectiveCamera(68);
  camera.position.y = 1.62;
  rig.add(camera);
  const transform = { position: new T.Vector3(0.4, 1.7, 0), orientation: new T.Quaternion() };
  const xr = {
    enabled: false,
    setReferenceSpaceType: () => {},
    setSession: async () => {},
    getReferenceSpace: () => ({}),
    getFrame: () => ({ getViewerPose: () => ({ transform }) }),
  };
  // Node has no WebGL context. Only stub the renderer boundary, keeping Three's actual transforms.
  const vr = headset({ xr } as unknown as T.WebGLRenderer, rig, camera, {
    available: (supported) => actions.push(supported ? "available" : "unsupported"),
    active: (active) => actions.push(active ? "enter" : "exit"),
    next: () => actions.push("next"),
    switchPlace: () => actions.push("switch"),
    error: () => actions.push("error"),
    step: (dx, dz) => rig.position.add(new T.Vector3(dx, 0, dz)),
  });
  t.after(vr.dispose);
  return { vr, xr, session, actions, rig, camera, left, right, transform };
}

test("WebXR walks with gaze, turns once around the head and restores the flat camera on exit", async (t) => {
  const { vr, xr, rig, camera, session, left, right, actions, transform } = fixture(t);
  await vr.enter();
  assert.ok(xr.enabled);
  session.dispatchEvent(new Event("select"));
  session.dispatchEvent(new Event("squeeze"));
  transform.orientation.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2);
  vr.update(1 / 60);
  assert.ok(rig.position.x < 0 && Math.abs(rig.position.z) < 1e-6);
  const eye = () => rig.localToWorld(transform.position.clone());
  const before = eye();
  left[3] = 0;
  right[2] = 1;
  vr.update(1 / 60);
  vr.update(1 / 60);
  assert.ok(Math.abs(rig.rotation.y + Math.PI / 6) < 1e-6);
  assert.ok(eye().distanceTo(before) < 1e-6);
  camera.position.set(0.4, 1.7, 0);
  camera.fov = 90;
  await vr.end();
  session.dispatchEvent(new Event("select"));
  assert.deepEqual(actions, ["available", "enter", "next", "switch", "exit"]);
  assert.deepEqual(camera.position.toArray(), [0, 1.62, 0]);
  assert.equal(camera.fov, 68);
  assert.equal(xr.enabled, false);
});

test("Rejected VR permission leaves the flat view usable", async (t) => {
  const { vr, xr, rig, actions } = fixture(t, true);
  await vr.enter();
  vr.update(1 / 60);
  assert.deepEqual(actions, ["available", "error"]);
  assert.equal(xr.enabled, false);
  assert.equal(rig.position.length(), 0);
});
