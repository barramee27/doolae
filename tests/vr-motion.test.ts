import assert from "node:assert/strict";
import { test } from "node:test";
import { move, onPath, turn } from "../src/chiangmai/vr/motion.ts";
import type { Pose } from "../src/chiangmai/vr/types.ts";

function near(actual: number, expected: number) {
	assert.ok(
		Math.abs(actual - expected) < 1e-9,
		`${actual} should be near ${expected}`,
	);
}

test("headings take the short arc across ±π in either direction", () => {
	for (const sign of [-1, 1]) {
		const from = sign * (Math.PI - 0.1);
		near(turn(from, -from, 0.5), sign * Math.PI);
		near(turn(from, -from, 1) - from, sign * 0.2);
	}
});

test("a blocked diagonal step slides along either face of a wall", () => {
	for (const axis of ["x", "z"] as const) {
		const p = { x: 0, z: 0 };
		const distance = move(p, 2, 2, (x, z) => (axis === "x" ? x : z) <= 0);
		near(p[axis], 0);
		near(p[axis === "x" ? "z" : "x"], 2);
		near(distance, 2);
	}
});

test("a long frame cannot cross a 10 cm rail even when the destination is clear", () => {
	const p = { x: 0, z: 0 };
	const distance = move(p, 6, 0, (x) => x < 1 || x > 1.1);
	assert.ok(p.x > 0.9 && p.x < 1);
	near(p.z, 0);
	near(distance, p.x);
});

test("route progress clamps to both ends and reaches the final heading across ±π", () => {
	const start: Pose = [1, -3, Math.PI - 0.1, 0.25];
	const end: Pose = [5, 7, -Math.PI + 0.1, -0.5];
	assert.deepEqual(onPath(start, end, -1), start);
	for (const progress of [1, 1.5]) {
		const [x, z, yaw, pitch] = onPath(start, end, progress);
		near(x, end[0]);
		near(z, end[1]);
		near(Math.cos(yaw), Math.cos(end[2]));
		near(Math.sin(yaw), Math.sin(end[2]));
		near(pitch, end[3]);
	}
});
