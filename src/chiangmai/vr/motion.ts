import type { Place, Pose } from "./types";

export const eyeHeight = 1.62;
export const walkingSpeed = 1.9;
export function turn(from: number, to: number, amount: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;
}

// Short substeps prevent a slow frame from tunnelling through a rail, while allowing side-sliding.
export function move(
  point: { x: number; z: number },
  dx: number,
  dz: number,
  allowed: Place["walkable"],
) {
  const length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length > 12 || length === 0) return 0;
  const startX = point.x,
    startZ = point.z;
  const steps = Math.ceil(length / 0.09);
  for (let i = 0; i < steps; i++) {
    const x = point.x + dx / steps,
      z = point.z + dz / steps;
    if (allowed(x, z)) {
      point.x = x;
      point.z = z;
    } else if (allowed(x, point.z)) point.x = x;
    else if (allowed(point.x, z)) point.z = z;
  }
  return Math.hypot(point.x - startX, point.z - startZ);
}

export function onPath(a: Pose, b: Pose, progress: number): Pose {
  const t = Math.min(1, Math.max(0, progress));
  const s = t * t * (3 - 2 * t);
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    turn(a[2], b[2], s),
    a[3] + (b[3] - a[3]) * s,
  ];
}
