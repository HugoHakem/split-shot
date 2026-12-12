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

/** One row of the rosetta: a whale's tail outlined in milk, coffee inside. */
export interface Leaf {
	d: string;
	/** Where the tail's lowest point sits on the middle line (y), and when it is laid (ms). */
	y: number;
	at: number;
}

const ROWS = 7;
// The wings take the first step, then one per row; the heart lands at c.
const STEP = (MILK.c - MILK.a) / (ROWS + 1);
const r1 = (n: number) => Math.round(n * 10) / 10;

/** The middle line sways gently, as a hand-poured one does. */
export const spineX = (y: number) => 84 + 1.4 * Math.sin(((y - 50) * Math.PI) / 48);

type V = [number, number];

/**
 * Places a point given in a leaf's own frame (u along its axis from the base,
 * v across it, positive on the outer side) into the coffee's box: the leaf's
 * base at (x, y), its axis rising at `angle` from horizontal, mirrored for the
 * left side.
 */
function frame(x: number, y: number, angle: number, side: 1 | -1, len: number) {
	const [c, s] = [Math.cos(angle), Math.sin(angle)];
	return ([u, v0]: V) => {
		// The axis is not straight but a gentle S, as poured milk flows: it bows
		// outward through the middle and curls back in towards the tip.
		const t = Math.min(1, Math.max(0, u / len));
		const v = v0 + len * (0.13 * Math.sin(Math.PI * t) - 0.1 * Math.sin(2 * Math.PI * t));
		return `${r1(x + side * (u * c + v * s))} ${r1(y - (u * s - v * c))}`;
	};
}

/**
 * One leaf of a rosetta row, shaped like a flame: from a sharp point at its
 * base by the middle line it rises steeply (`angle`) to a sharp tip, `len`
 * long and `wid` wide. The outer edge is one smooth convex sweep. A slit of
 * coffee opens near the base, on the side facing the middle, and runs up the
 * leaf's axis for about 60% of its length to a rounded end, leaving a thin arm
 * on the inner side and a full body on the outer side.
 */
function leaf(x: number, y: number, len: number, wid: number, angle: number, side: 1 | -1): string {
	const P = frame(x, y, angle, side, len);
	const C = (c1: V, c2: V, end: V) => `C${P(c1)} ${P(c2)} ${P(end)}`;
	const Q = (c: V, end: V) => `Q${P(c)} ${P(end)}`;
	const [L, W] = [len, wid];
	return [
		`M${P([0, 0])}`,
		// The outer edge: one convex sweep from the base to the tip.
		C([L * 0.18, W * 0.5], [L * 0.74, W * 0.56], [L, 0]),
		// The arm's edge, back down the inner side towards the base…
		C([L * 0.78, -W * 0.2], [L * 0.36, -W * 0.32], [L * 0.07, -W * 0.24]),
		// …turning into the slit, up along the arm's underside…
		C([L * 0.24, -W * 0.12], [L * 0.46, -W * 0.06], [L * 0.6, -W * 0.02]),
		// …round its end…
		Q([L * 0.68, W * 0.04], [L * 0.58, W * 0.08]),
		// …and back down the body's side of the slit to the base.
		C([L * 0.4, W * 0.06], [L * 0.14, W * 0.0], [L * 0.03, -W * 0.03]),
		Q([0, -W * 0.03], [0, 0]),
		'Z'
	].join(' ');
}

/**
 * The darker crema between a row's two leaves: a V pointing down at the middle
 * line, its arms running up into both leaves' slits. Drawn under the milk, so
 * it shows only in the slits and the gap between the leaves.
 */
function chevron(x: number, y: number, len: number, wid: number, angle: number): string {
	const R = frame(x, y, angle, 1, len);
	const Lf = frame(x, y, angle, -1, len);
	const [L, W] = [len, wid];
	const arm: V[] = [
		[L * 0.02, -W * 0.02],
		[L * 0.5, -W * 0.0],
		[L * 0.1, -W * 0.22]
	];
	return [
		`M${R([0, W * 0.04])}`,
		`Q${R(arm[0])} ${R(arm[1])}`,
		`Q${R(arm[2])} ${R([0, -W * 0.3])}`,
		`Q${Lf(arm[2])} ${Lf(arm[1])}`,
		`Q${Lf(arm[0])} ${Lf([0, W * 0.04])}Z`
	].join(' ');
}

/** A small, repeatable wobble per row (no randomness, so every render matches). */
const wobble = (i: number, salt: number) => Math.sin(i * 12.9898 + salt * 78.233) * 0.5;

/** One row of the rosetta: its two leaves, the darker crema between them, and its timing. */
export interface Row extends Leaf {
	chevron: string;
}

/**
 * The rows, in the coffee's own 168 × 168 box, longest first, each just above
 * the one below. The left leaf sits a touch lower than the right, and each row
 * varies a little in length, balance and angle, so it reads poured rather than
 * stamped.
 */
const LAYOUT = (() => {
	const rows: Row[] = [];
	let y = 148;
	let top = 0;
	for (let i = 0; i < ROWS; i++) {
		const k = i / (ROWS - 1);
		const len = (54 - 34 * k) * (1 + 0.07 * wobble(i, 1));
		const wid = len * 0.48;
		const lean = 0.08 * wobble(i, 2);
		const angle = (48 + 6 * wobble(i, 3) + 6 * k) * (Math.PI / 180);
		const x = spineX(y);
		const d = `${leaf(x + 0.8, y, len * (1 + lean), wid, angle, 1)} ${leaf(x - 0.8, y + 1.6, len * (1 - lean), wid, angle + 0.04, -1)}`;
		rows.push({ d, chevron: chevron(x, y, len, wid, angle), y, at: MILK.a + STEP + i * STEP });
		top = y - len * Math.sin(angle) * 0.55;
		y -= len * 0.44;
	}
	return { rows, notch: top };
})();
export const ROSETTA: Row[] = LAYOUT.rows;

/**
 * A wing: a tapering crescent of milk from `base`, bellying out along the rim
 * through `c1` and `c2` to a pointed `tip`, `th` thick at its fullest.
 */
function wing(base: V, c1: V, c2: V, tip: V, th: number): string {
	const P = ([x, y]: V) => `${r1(x)} ${r1(y)}`;
	const inward = ([x, y]: V, k: number): V => [
		x + (84 - x) * k * 0.012 * th,
		y + (84 - y) * k * 0.012 * th
	];
	return `M${P(base)} C${P(c1)} ${P(c2)} ${P(tip)} C${P(inward(c2, 1.2))} ${P(inward(c1, 1))} ${P(base)}Z`;
}

/**
 * The wings that frame a rosetta: the first wiggle spreads the milk wide at
 * the base, and it sweeps up along the rim on each side. Poured first.
 */
export const WINGS: Leaf[] = (() => {
	const mirror = ([x, y]: V): V => [168 - x, y];
	// Each wing starts in a little curl by the base of the rosetta, dips, sweeps
	// out and up along the rim to a pointed tip.
	const right: [V, V, V, V, number][] = [
		[[112, 146], [110, 168], [166, 150], [146, 64], 11],
		[[112, 136], [108, 154], [152, 140], [136, 86], 8]
	];
	const wings: Leaf[] = [];
	right.forEach(([b, c1, c2, t, th], i) => {
		// The left side is a touch shorter and lower: a hand is never quite even.
		const left = [b, c1, c2, [t[0], t[1] + 6] as V].map(mirror) as [V, V, V, V];
		const d = `${wing(b, c1, c2, t, th)} ${wing(...left, th * 0.92)}`;
		wings.push({ d, y: b[1], at: MILK.a + i * (STEP / 2) });
	});
	return wings;
})();

/** The heart's point: just inside the top tail's notch. */
const POINT = r1(LAYOUT.notch + 2.5);
/** A heart with its point at (84, point), `size` 1 being 36 × 27.5. */
function heart(point: number, size: number): string {
	const P = (dx: number, dy: number) => `${r1(84 + dx * size)} ${r1(point - dy * size)}`;
	return [
		`M${P(0, 0)}`,
		`C${P(-13, 8)} ${P(-18, 21)} ${P(-10, 25)}`,
		`C${P(-4.5, 27.5)} ${P(0, 24)} ${P(0, 19)}`,
		`C${P(0, 24)} ${P(4.5, 27.5)} ${P(10, 25)}`,
		`C${P(18, 21)} ${P(13, 8)} ${P(0, 0)}Z`
	].join(' ');
}

/**
 * The heart dropped at the top, its point settling into the top tail; the
 * pull-through starts from it. Like the tails it is a milk outline with coffee
 * inside: a small heart of crema within the milk one (filled even-odd).
 */
export const HEART = `${heart(POINT, 1.12)} ${heart(POINT - 7.8, 0.42)}`;

/**
 * The pull-through, as the shape it cuts through the milk (filled, so the crema
 * itself shows). Like a real one it is hair-thin out of the heart's point,
 * widens as the jug moves down, and narrows to a point where the jug lifts off.
 * It drifts a little off-axis, and wavers slightly where it crosses each row.
 */
export const CUT = (() => {
	const [top, bottom] = [POINT - 6, 146];
	const left: string[] = [];
	const right: string[] = [];
	for (let y = top; y <= bottom; y += 1.5) {
		const t = (y - top) / (bottom - top);
		const half = 0.2 + 1.05 * Math.sin(Math.PI * Math.pow(t, 0.8)) ** 0.9;
		const x = spineX(y) + 1.6 * t * t + 0.35 * Math.sin(y / 3.1);
		left.push(`${r1(x - half)} ${r1(y)}`);
		right.push(`${r1(x + half)} ${r1(y)}`);
	}
	return `M${left.join(' L')} L${right.reverse().join(' L')}Z`;
})();

/** Where the stream lands over time (ms → y), in the coffee's box. */
const PATH: [number, number][] = [
	[0, 144],
	...ROSETTA.map((leaf): [number, number] => [leaf.at, leaf.y - 6]),
	[MILK.c, POINT - 12],
	[MILK.pull - 20, POINT - 8],
	[MILK.pull + 20, POINT - 5],
	[MILK.lift, 144],
	[MILK.end, 144]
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
