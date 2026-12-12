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

const ROWS = 6;
// The wings take the first step, then one per row; the heart lands at c.
const STEP = (MILK.c - MILK.a) / (ROWS + 1);
const r1 = (n: number) => Math.round(n * 10) / 10;

/** The middle line sways gently, as a hand-poured one does. */
export const spineX = (y: number) => 84 + 1.4 * Math.sin(((y - 50) * Math.PI) / 48);

type V = [number, number];

/**
 * One leaf of a rosetta row, as a sideways V opening towards the middle line.
 * From a sharp point by the middle line at (x, y), a thick lower band runs out
 * and up to the leaf's pointed tip (w out, h up); from the tip a thinner upper
 * arm comes back towards the middle but stops short of it. Between the two, a
 * narrow wedge of coffee points out into the leaf: the slit that makes a
 * rosetta look feathered. `side` is 1 for the right leaf, -1 for the left;
 * `tilt` leans the leaf a little about its inner point.
 */
function leaf(x: number, y: number, w: number, h: number, side: 1 | -1, tilt = 0): string {
	const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
	const P = ([dx, dy]: V) => {
		const sx = side * dx;
		return `${r1(x + sx * cos - dy * sin * side)} ${r1(y - (sx * sin * side + dy * cos))}`;
	};
	const C = (c1: V, c2: V, end: V) => `C${P(c1)} ${P(c2)} ${P(end)}`;
	const Q = (c: V, end: V) => `Q${P(c)} ${P(end)}`;
	const inner: V = [1, 0];
	const tip: V = [w, h];
	const armEnd: V = [w * 0.28, h * 0.6];
	const bandTop: V = [1.8, h * 0.11];
	return [
		`M${P(inner)}`,
		// Lower edge: out from the middle, rising, then steeply up into the tip.
		C([w * 0.4, h * 0.1], [w * 0.96, h * 0.34], tip),
		// Upper edge of the arm, back towards the middle, tapering to a fine point…
		C([w * 0.84, h * 0.84], [w * 0.5, h * 0.66], armEnd),
		// …its underside leaving that point along the same line, out to the slit,
		C([w * 0.44, h * 0.6], [w * 0.6, h * 0.55], [w * 0.72, h * 0.56]),
		// whose end is rounded, like a groove dragged through the milk;
		Q([w * 0.8, h * 0.54], [w * 0.7, h * 0.48]),
		// then along the top of the band back to the middle, capped with a curve.
		C([w * 0.56, h * 0.38], [w * 0.28, h * 0.2], bandTop),
		Q([0, h * 0.06], inner),
		'Z'
	].join(' ');
}

/**
 * The darker crema between a row's two leaves: a V pointing down at the middle
 * line, its arms running out into both leaves' slits. Drawn under the milk, so
 * it shows only in the slits and the gap between the leaves.
 */
function chevron(x: number, y: number, w: number, h: number, tilt = 0): string {
	const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
	const P = ([dx, dy]: V) => `${r1(x + dx * cos - dy * sin)} ${r1(y - (dx * sin + dy * cos))}`;
	// A curved V: each arm swells from the point, then tapers out into the slit.
	const arm = (side: 1 | -1) => {
		const X = ([dx, dy]: V): V => [side * dx, dy];
		return {
			lower: X([w * 0.2, h * 0.24]),
			tip: X([w * 0.5, h * 0.52]),
			upper: X([w * 0.22, h * 0.44])
		};
	};
	const [R, L] = [arm(1), arm(-1)];
	const apex: V = [0, h * 0.02];
	const notch: V = [0, h * 0.38];
	return [
		`M${P(apex)}`,
		`Q${P(R.lower)} ${P(R.tip)}`,
		`Q${P(R.upper)} ${P(notch)}`,
		`Q${P(L.upper)} ${P(L.tip)}`,
		`Q${P(L.lower)} ${P(apex)}Z`
	].join(' ');
}

/** A small, repeatable wobble per row (no randomness, so every render matches). */
const wobble = (i: number, salt: number) => Math.sin(i * 12.9898 + salt * 78.233) * 0.5;

/** One row of the rosetta: its two leaves, the darker crema between them, and its timing. */
export interface Row extends Leaf {
	chevron: string;
}

/**
 * The rows, in the coffee's own 168 × 168 box, widest first, each sitting just
 * above the arm of the row below. The left leaf sits a touch lower than the
 * right, and each row varies a little in width, balance and lean, so it reads
 * poured rather than stamped.
 */
const LAYOUT = (() => {
	const rows: Row[] = [];
	let y = 142;
	let top = 0;
	for (let i = 0; i < ROWS; i++) {
		const k = i / (ROWS - 1);
		const w = (42 - 24 * k) * (1 + 0.08 * wobble(i, 1));
		const h = w * 0.8 + 3;
		const lean = 0.07 * wobble(i, 2);
		const tilt = 0.05 * wobble(i, 3);
		const x = spineX(y);
		const d = `${leaf(x, y, w * (1 + lean), h, 1, tilt)} ${leaf(x, y + 1.6, w * (1 - lean), h * (1 + lean), -1, tilt)}`;
		rows.push({ d, chevron: chevron(x, y, w, h, tilt), y, at: MILK.a + STEP + i * STEP });
		top = y - h * 0.6;
		y -= h * 0.64;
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
