/**
 * The milk pour that draws a tulip, as one timeline (ms from the tap).
 * Three pushes of milk stack into the crema (a, b, c), then the pull-through
 * cuts the stem from top to bottom, and the stream lifts away.
 * Cup.svelte times the tulip's layers on these, MilkStream.svelte the stream.
 */
export const MILK = {
	/** The stream falls into the cup. */
	fall: 180,
	/** Each push starts (the layers bloom from here). */
	a: 180,
	b: 600,
	c: 980,
	/** The pull-through, and the stream lifting off. */
	pull: 1320,
	lift: 1640,
	end: 1900
} as const;

/** The tulip is drawn around (84, 90) and shown 15% larger, centred in the cup. */
export const TULIP_SCALE = 1.15;
export const TULIP_TRANSFORM = `translate(84 84) scale(${TULIP_SCALE}) translate(-84 -90)`;

export interface Point {
	x: number;
	y: number;
}

/** Where the stream lands over time, in the coffee's own 168 × 168 box. */
const PATH: [number, number][] = [
	[0, 110],
	[MILK.a, 108],
	[MILK.b - 40, 98],
	[MILK.b + 80, 86],
	[MILK.c - 40, 80],
	[MILK.c + 80, 66],
	[MILK.pull - 20, 60],
	[MILK.pull + 20, 42],
	[MILK.lift, 138],
	[MILK.end, 138]
];

const smooth = (x: number) => x * x * (3 - 2 * x);

export function milkLanding(t: number): Point {
	let y = PATH[PATH.length - 1][1];
	for (let i = 1; i < PATH.length; i++) {
		const [t1, y1] = PATH[i];
		if (t <= t1) {
			const [t0, y0] = PATH[i - 1];
			y = y0 + (y1 - y0) * smooth(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
			break;
		}
	}
	// A barista's small side-to-side wiggle while pushing; none on the pull-through.
	const wiggle = t < MILK.pull ? 2.5 * Math.sin(t / 42) : 0;
	return { x: 84 + wiggle, y: 84 + (y - 90) * TULIP_SCALE };
}

/** A point on the quadratic Bézier from `a` to `b` through control `c`. */
export function quad(a: Point, c: Point, b: Point, t: number): Point {
	const u = 1 - t;
	return {
		x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
		y: u * u * a.y + 2 * u * t * c.y + t * t * b.y
	};
}
