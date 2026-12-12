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

/** One row of the rosetta: a pair of leaves meeting at the middle line. */
export interface Leaf {
	d: string;
	/** Where the row meets the middle line (y), and when it is laid (ms). */
	y: number;
	at: number;
}

const ROWS = 8;
const STEP = (MILK.c - MILK.a) / ROWS;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** The middle line sways gently, as a hand-poured one does. */
export const spineX = (y: number) => 84 + 1.4 * Math.sin(((y - 50) * Math.PI) / 48);

/**
 * One leaf, like half a whale's tail: a band of foam `th` thick that leaves
 * the middle line at (x, y), dips, then sweeps out and up along an S-curve to a
 * pointed tip that curls back in. Thin crema shows between it and the next row.
 * `side` is 1 for the right leaf, -1 for its mirror.
 */
function leaf(x: number, y: number, w: number, h: number, th: number, side: 1 | -1): string {
	const X = (dx: number) => r1(x + side * dx);
	const Y = (dy: number) => r1(y - dy);
	return [
		`M${X(0)} ${Y(-th * 0.3)}`,
		`C${X(w * 0.42)} ${Y(h * 0.12 - th * 0.75)} ${X(w * 1.1 + th * 0.2)} ${Y(h * 0.42 - th * 0.5)} ${X(w * 0.94)} ${Y(h)}`,
		`C${X(w * 0.92 - th * 0.9)} ${Y(h * 0.5 + th * 0.4)} ${X(w * 0.36)} ${Y(h * 0.16 + th * 0.5)} ${X(0)} ${Y(th * 0.5)}Z`
	].join(' ');
}

/**
 * The rows, in the coffee's own 168 × 168 box, widest first: each a V of two
 * leaves, the tips of the lower rows rising beside the rows above. The left
 * leaf sits a touch lower than the right, so the middle line zigzags slightly.
 */
export const ROSETTA: Leaf[] = (() => {
	const rows: Leaf[] = [];
	let y = 139;
	for (let i = 0; i < ROWS; i++) {
		const k = i / (ROWS - 1);
		const w = 50 - 34 * k;
		const h = w * 0.92 + 3;
		const th = 5.6 - 2.2 * k;
		const x = spineX(y);
		const d = `${leaf(x, y, w, h, th, 1)} ${leaf(x, y + 1.8, w * 0.97, h, th, -1)}`;
		rows.push({ d, y, at: MILK.a + i * STEP });
		y -= 12 - 5 * k;
	}
	return rows;
})();

/** The small heart dropped at the top, its point settling into the top row; the pull-through starts from it. */
export const HEART =
	'M84 70 C 71 62, 66 49, 74 45 C 79.5 42.5, 84 46, 84 51 C 84 46, 88.5 42.5, 94 45 C 102 49, 97 62, 84 70 Z';

/**
 * The pull-through, as the shape it cuts through the milk (filled, so the crema
 * itself shows). Like a real one it is hair-thin out of the heart's point,
 * widens as the jug moves down, and narrows to a point where the jug lifts off.
 * It drifts a little off-axis, and wavers slightly where it crosses each row.
 */
export const CUT = (() => {
	const [top, bottom] = [61, 145];
	const left: string[] = [];
	const right: string[] = [];
	for (let y = top; y <= bottom; y += 1.5) {
		const t = (y - top) / (bottom - top);
		const half = 0.25 + 1.55 * Math.sin(Math.PI * Math.pow(t, 0.8)) ** 0.9;
		const x = spineX(y) + 1.6 * t * t + 0.35 * Math.sin(y / 3.1);
		left.push(`${r1(x - half)} ${r1(y)}`);
		right.push(`${r1(x + half)} ${r1(y)}`);
	}
	return `M${left.join(' L')} L${right.reverse().join(' L')}Z`;
})();

/** Where the stream lands over time (ms → y), in the coffee's box. */
const PATH: [number, number][] = [
	[0, 142],
	...ROSETTA.map((leaf): [number, number] => [leaf.at, leaf.y]),
	[MILK.c, 56],
	[MILK.pull - 20, 58],
	[MILK.pull + 20, 60],
	[MILK.lift, 142],
	[MILK.end, 142]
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
