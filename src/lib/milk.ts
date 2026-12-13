/**
 * The milk pour that draws a latte art (art.ts), as one timeline (ms from the
 * tap). The stream wiggles as it lays the first foam, then moves on part by
 * part (a → c), drops the last one, usually a heart (c), pulls through
 * (pull → lift), and lifts away.
 * Cup.svelte times the drawing on these, MilkStream.svelte the stream.
 */
import { toBox, type Art } from './art.js';

export const MILK = {
	/** The stream falls into the cup, from above the top of the screen. */
	fall: 300,
	/** The first push of foam, and the heart at the tip. */
	a: 320,
	c: 1180,
	/** The pull-through, and the stream lifting off. */
	pull: 1440,
	lift: 1740,
	end: 2000
} as const;

export interface Point {
	x: number;
	y: number;
}

/** The wiggle's steps between the first push and the heart (art.ts numbers them). */
const STEPS = 4;
const STEP = (MILK.c - MILK.a) / STEPS;

/** When a part of the drawing is poured. */
export function pouredAt(step: number | 'heart'): number {
	return step === 'heart' ? MILK.c : MILK.a + step * STEP;
}

/** Where the stream lands over time, in the coffee's box: each part as it is poured. */
export function milkPath(art: Art): [number, Point][] {
	const parts = art.parts
		.map((p): [number, Point] => [pouredAt(p.step), toBox(art, p.centre)])
		.sort(([a], [b]) => a - b);
	const [start, end] = art.pull.map((p) => toBox(art, p));
	return [[0, parts[0][1]], ...parts, [MILK.pull - 20, start], [MILK.lift, end], [MILK.end, end]];
}

const smooth = (x: number) => x * x * (3 - 2 * x);

export function milkLanding(path: [number, Point][], t: number): Point {
	let at = path[path.length - 1][1];
	for (let i = 1; i < path.length; i++) {
		const [t1, p1] = path[i];
		if (t <= t1) {
			const [t0, p0] = path[i - 1];
			const k = smooth(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
			at = { x: p0.x + (p1.x - p0.x) * k, y: p0.y + (p1.y - p0.y) * k };
			break;
		}
	}
	// The pour's wiggle: wide at first, narrowing as it goes; still for the last
	// part and the pull-through.
	const wiggle = t < MILK.c ? (6 - (4 * t) / MILK.c) * Math.sin(t / 26) : 0;
	return { x: at.x + wiggle, y: at.y };
}

/** A point on the quadratic Bézier from `a` to `b` through control `c`. */
export function quad(a: Point, c: Point, b: Point, t: number): Point {
	const u = 1 - t;
	return {
		x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
		y: u * u * a.y + 2 * u * t * c.y + t * t * b.y
	};
}
