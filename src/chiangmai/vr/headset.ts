import * as T from "three";

export interface HeadsetHooks {
  available: (supported: boolean) => void;
  active: (active: boolean) => void;
  step: (dx: number, dz: number) => void;
  next: () => void;
  switchPlace: () => void;
  error: () => void;
}

const deadZone = 0.18;
const walkSpeed = 1.35;
const snapAngle = Math.PI / 6;

export function headset(
  renderer: T.WebGLRenderer,
  rig: T.Group,
  camera: T.PerspectiveCamera,
  hooks: HeadsetHooks,
) {
  const system = typeof navigator === "undefined" ? undefined : navigator.xr;
  const xr = renderer.xr;
  const previous = new T.PerspectiveCamera();
  const head = new T.Quaternion();
  const forward = new T.Vector3();
  const pivot = new T.Vector3();
  const offset = new T.Vector3();
  let session: XRSession | null = null;
  let opening: Promise<void> | null = null;
  let enabled = xr.enabled;
  let disposed = false;
  let closing = false;
  let active = false;
  let turned = false;

  async function detect() {
    let supported = false;
    try {
      if (system) supported = await system.isSessionSupported("immersive-vr");
    } catch {
      // A browser's permissions policy can block even the support query.
    }
    if (!disposed) hooks.available(supported);
  }
  system?.addEventListener("devicechange", detect);
  void detect();

  function onAction(event: XRInputSourceEvent) {
    if (!active || closing || disposed || session?.visibilityState !== "visible") return;
    if (event.type === "select") hooks.next();
    else hooks.switchPlace();
  }

  function release() {
    if (!session) return;
    session.removeEventListener("select", onAction);
    session.removeEventListener("squeeze", onAction);
    session.removeEventListener("end", release);
    session = null;
    xr.enabled = enabled;
    turned = false;
    // Three copies a tracked eye pose into the supplied camera on every XR render.
    camera.position.copy(previous.position);
    camera.quaternion.copy(previous.quaternion);
    camera.scale.copy(previous.scale);
    camera.fov = previous.fov;
    camera.zoom = previous.zoom;
    camera.updateProjectionMatrix();
    camera.updateWorldMatrix(true, false);
    const notify = active && !disposed;
    active = false;
    if (notify) hooks.active(false);
  }

  async function connect() {
    if (!system) {
      hooks.error();
      return;
    }
    try {
      const current = await system.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
      if (disposed || closing) {
        await current.end();
        return;
      }
      session = current;
      enabled = xr.enabled;
      previous.copy(camera, false);
      const floor = await current.requestReferenceSpace("local-floor").then(
        () => true,
        () => false,
      );
      if (disposed || closing) return;
      xr.setReferenceSpaceType(floor ? "local-floor" : "local");
      xr.enabled = true;
      const attaching = xr.setSession(current);
      current.addEventListener("end", release);
      await attaching;
      if (session !== current || disposed || closing) return;
      const space = xr.getReferenceSpace();
      if (!space) throw new Error("No XR reference space");
      if (!floor) {
        // A local origin is at eye level. Keep the rig at ground level on seated devices.
        const ground = new XRRigidTransform({ y: -previous.position.y });
        xr.setReferenceSpace(space.getOffsetReferenceSpace(ground));
      }
      current.addEventListener("select", onAction);
      current.addEventListener("squeeze", onAction);
      active = true;
      hooks.active(true);
    } catch {
      if (session) {
        await session.end().catch(() => undefined);
        release();
      }
      if (!disposed && !closing) hooks.error();
    }
  }

  async function enter() {
    if (disposed || closing || opening || session) return;
    opening = connect();
    try {
      await opening;
    } finally {
      opening = null;
    }
  }

  async function end() {
    if (closing) return;
    closing = true;
    try {
      // Let Three finish installing its session listeners before ending a pending entry.
      if (opening) await opening;
      if (session) {
        await session.end();
        release();
      }
    } catch {
      if (!disposed && session) hooks.error();
    } finally {
      closing = false;
    }
  }

  function update(dt: number) {
    if (!active || disposed || closing || session?.visibilityState !== "visible") return;
    let x = 0,
      z = 0,
      turn = 0;
    for (const input of session.inputSources) {
      const axes = input.gamepad?.axes;
      if (!axes || axes.length < 2) continue;
      // xr-standard reserves axes 0 and 1 for a trackpad, 2 and 3 for a thumbstick.
      const stick = axes.length >= 4 ? 2 : 0;
      if (input.handedness === "left") {
        x = axes[stick];
        z = axes[stick + 1];
      } else if (input.handedness === "right") turn = axes[stick];
    }
    if (Math.abs(turn) < 0.3) turned = false;
    const snap = !turned && Math.abs(turn) > 0.7;
    const length = Math.hypot(x, z);
    if (!snap && length <= deadZone) return;
    const space = xr.getReferenceSpace();
    const pose = space && xr.getFrame()?.getViewerPose(space);
    if (!pose) return;
    const { position, orientation } = pose.transform;
    if (snap) {
      // Rotate about the wearer's head, even if they have stepped away from the origin.
      pivot.set(position.x, 0, position.z).applyQuaternion(rig.quaternion);
      rig.rotation.y -= Math.sign(turn) * snapAngle;
      offset.set(position.x, 0, position.z).applyQuaternion(rig.quaternion);
      hooks.step(pivot.x - offset.x, pivot.z - offset.z);
      turned = true;
    }
    if (length <= deadZone || !Number.isFinite(length) || !Number.isFinite(dt) || dt <= 0) return;
    head.set(orientation.x, orientation.y, orientation.z, orientation.w);
    forward.set(0, 0, -1).applyQuaternion(head).applyQuaternion(rig.quaternion);
    forward.y = 0;
    if (forward.lengthSq() < 0.001) return;
    forward.normalize();
    const strength = (Math.min(1, length) - deadZone) / (1 - deadZone);
    const scale = (walkSpeed * Math.min(dt, 0.05) * strength) / length;
    hooks.step((-z * forward.x - x * forward.z) * scale, (-z * forward.z + x * forward.x) * scale);
  }

  function dispose() {
    disposed = true;
    system?.removeEventListener("devicechange", detect);
    void end();
  }
  return { enter, end, update, dispose };
}
