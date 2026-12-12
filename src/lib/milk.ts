/**
 * The milk pour that draws the latte art (art.ts), as one timeline (ms from
 * the tap). The stream wiggles as it lays the crescent of foam at the base,
 * then walks up the leaf, pair by pair (a → c), drops the heart at the tip (c),
 * pulls the stem down from it (pull → lift), and lifts away.
 * Cup.svelte times the drawing on these, MilkStream.svelte the stream.
 */
import { PARTS, STEM_ENDS, toBox } from './art.js';

export const MILK = {
	/** The stream falls into the cup. */
	fall: 180,
	/** The first push of foam, and the heart at the tip. */
	a: 200,
	c: 1060,
	/** The pull-through, and the stream lifting off. */
	pull: 1320,
	lift: 1620,
	end: 1880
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
const PATH: [number, Point][] = (() => {
	const parts = PARTS.map((p): [number, Point] => [pouredAt(p.step), toBox(p.centre)]);
	const [heartEnd, baseEnd] = STEM_ENDS.map(toBox);
	return [
		[0, parts[0][1]],
		...parts,
		[MILK.pull - 20, heartEnd],
		[MILK.lift, baseEnd],
		[MILK.end, baseEnd]
	];
})();

const smooth = (x: number) => x * x * (3 - 2 * x);

export function milkLanding(t: number): Point {
	let at = PATH[PATH.length - 1][1];
	for (let i = 1; i < PATH.length; i++) {
		const [t1, p1] = PATH[i];
		if (t <= t1) {
			const [t0, p0] = PATH[i - 1];
			const k = smooth(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
			at = { x: p0.x + (p1.x - p0.x) * k, y: p0.y + (p1.y - p0.y) * k };
			break;
		}
	}
	// The pour's wiggle: wide at the base, narrowing up the leaf; still for the
	// heart and the pull-through.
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
