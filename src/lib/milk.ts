/**
 * The milk pour that draws a rosetta, as one timeline (ms from the tap).
 * The stream wiggles side to side while it walks up the cup, laying rows of
 * leaves from the widest at the bottom to the smallest at the top (a → c), drops
 * a small heart at the top (c), then pulls through them all to cut the stem
 * (pull → lift), and lifts away.
 * Cup.svelte times the drawing on these, MilkStream.svelte the stream.
 */
export const MILK = {
	/** The stream falls into the cup. */
	fall: 180,
	/** The first row of leaves, and the heart at the top. */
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

/** One row of the rosetta: a thin crescent, its tips sweeping up and out. */
export interface Leaf {
	d: string;
	/** Where the row's centre sits (y), and when it is laid (ms). */
	y: number;
	at: number;
}

const ROWS = 8;
const STEP = (MILK.c - MILK.a) / ROWS;
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The rows, in the coffee's own 168 × 168 box, widest first. Each crescent
 * runs from one tip down through the centre line and back up to the other
 * tip, then returns along a shallower inner curve: thick in the middle, fine
 * at the tips, like a feather of foam pushed out by the wiggle.
 */
export const ROSETTA: Leaf[] = Array.from({ length: ROWS }, (_, i) => {
	const y = 148 - i * 12.5;
	const w = 58 - i * 6;
	const h = 36 - i * 3;
	const t = 10 - i * 0.6;
	const [l, r, top] = [84 - w, 84 + w, y - h];
	const d = [
		`M${r1(l)} ${r1(top)}`,
		`C${r1(84 - w * 0.92)} ${r1(y - h * 0.18)} ${r1(84 - w * 0.45)} ${y} 84 ${y}`,
		`C${r1(84 + w * 0.45)} ${y} ${r1(84 + w * 0.92)} ${r1(y - h * 0.18)} ${r1(r)} ${r1(top)}`,
		`C${r1(84 + w * 0.72)} ${r1(y - h * 0.4)} ${r1(84 + w * 0.38)} ${r1(y - t)} 84 ${r1(y - t)}`,
		`C${r1(84 - w * 0.38)} ${r1(y - t)} ${r1(84 - w * 0.72)} ${r1(y - h * 0.4)} ${r1(l)} ${r1(top)}Z`
	].join(' ');
	return { d, y, at: MILK.a + i * STEP };
});

/** The small heart dropped at the top before the pull-through. */
export const HEART =
	'M84 57 C 71 50, 67 37, 75 33 C 80 31, 84 35, 84 40 C 84 35, 88 31, 93 33 C 101 37, 97 50, 84 57 Z';
/**
 * The pull-through: from under the heart down through every row, dragging a thin
 * line of crema that splits each row into a pair of leaves.
 */
export const STEM = 'M84 52 L84 152';

/** Where the stream lands over time (ms → y), in the coffee's box. */
const PATH: [number, number][] = [
	[0, 152],
	...ROSETTA.map((leaf): [number, number] => [leaf.at, leaf.y]),
	[MILK.c, 46],
	[MILK.pull - 20, 48],
	[MILK.pull + 20, 52],
	[MILK.lift, 152],
	[MILK.end, 152]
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
	// The rosetta's wiggle: wide at the bottom, narrowing as the rows shrink;
	// still for the heart and the pull-through.
	const wiggle = t < MILK.c ? (7 - (5 * t) / MILK.c) * Math.sin(t / 26) : 0;
	return { x: 84 + wiggle, y };
}

/** A point on the quadratic Bézier from `a` to `b` through control `c`. */
export function quad(a: Point, c: Point, b: Point, t: number): Point {
	const u = 1 - t;
	return {
		x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
		y: u * u * a.y + 2 * u * t * c.y + t * t * b.y
	};
}
