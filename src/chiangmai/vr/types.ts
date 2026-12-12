import type { Group } from "three";

export type Zone = "lake" | "campus" | "temple";
// Coordinates in a local, metre-scale walking area. Angles are radians, facing -Z at zero.
export type Pose = [x: number, z: number, yaw: number, pitch: number];
export interface Place {
  root: Group;
  spawn: Pose;
  walkable: (x: number, z: number) => boolean;
  stops: Pose[];
  trees: [number, number, number][];
  beds: [number, number, number][];
  animate?: (time: number) => void;
}
