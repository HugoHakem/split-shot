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

/** One fluke's size: how far out (w) and up (h) its tip sits from the lowest point. */
interface Fluke {
	w: number;
	h: number;
}

/**
 * A whale's tail seen from behind, as one closed contour: from its lowest point
 * (x, y) on the middle line, the lower edge sweeps out and up to each fluke's
 * tip, which curls back in, and the upper edge comes back down into the notch,
 * n above the lowest point. The two flukes may differ slightly, as in a poured
 * one. `lift` raises the lower edge and `drop` lowers the upper edge, most
 * around the fluke's outer middle and least near the tip, which gives the inner
 * contour of the outline: thin by the middle line, full in the belly, running
 * to a point at the tip.
 */
function tail(
	x: number,
	y: number,
	R: Fluke,
	L: Fluke,
	n: number,
	lift = 0,
	drop = 0,
	tilt = 0
): string {
	// The whole tail may lean a little (tilt, in radians) about its lowest point.
	const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
	const P = (dx: number, dy: number) =>
		`${r1(x + dx * cos - dy * sin)} ${r1(y - (dx * sin + dy * cos))}`;
	const half = ({ w, h }: Fluke, side: 1 | -1) => {
		const X = ([dx, dy]: V): V => [side * dx, dy];
		return {
			// The lower edge swings out past the tip before rising into it, and the
			// upper edge swells before dipping into the notch: an S on each side.
			lower: [
				X([w * 0.22, h * 0.18 + lift * 0.6]),
				X([w * 1.26 - lift * 1.7, h * 0.14 + lift * 1.6])
			],
			upper: [
				X([w * 0.98 - drop * 1.5, h * 0.72 - drop * 1.3]),
				X([w * 0.22, n + h * 0.36 - drop * 0.5])
			],
			tip: X([w * 0.94, h])
		};
	};
	const r = half(R, 1);
	const l = half(L, -1);
	const C = (c1: V, c2: V, end: V) => `C${P(...c1)} ${P(...c2)} ${P(...end)}`;
	const notch: V = [0, n - drop];
	return [
		`M${P(0, lift)}`,
		C(r.lower[0], r.lower[1], r.tip),
		C(r.upper[0], r.upper[1], notch),
		C(l.upper[1], l.upper[0], l.tip),
		C(l.lower[1], l.lower[0], [0, lift]),
		'Z'
	].join(' ');
}

/** A small, repeatable wobble per row (no randomness, so every render matches). */
const wobble = (i: number, salt: number) => Math.sin(i * 12.9898 + salt * 78.233) * 0.5;

/** One row of the rosetta: the tail, the darker crema in its hollow, and its timing. */
export interface Row extends Leaf {
	/** Darker crema in the tail's hollow, by the middle line: the chevrons down the rosetta. */
	chevron: string;
}

/**
 * The rows, in the coffee's own 168 × 168 box, widest first, each tail nesting
 * in the notch of the one below. Each is drawn as its outer and inner contours
 * in one path (filled even-odd), so only the outline is milk and the coffee
 * shows inside, as in a real rosetta. Each row varies a little in width and in
 * the balance of its two flukes.
 */
const LAYOUT = (() => {
	const rows: Row[] = [];
	let y = 140;
	let notch = 0;
	for (let i = 0; i < ROWS; i++) {
		const k = i / (ROWS - 1);
		const w = (44 - 25 * k) * (1 + 0.1 * wobble(i, 1));
		const h = w * 0.74 + 4;
		const lean = 0.07 * wobble(i, 2);
		const R = { w: w * (1 + lean), h: h * (1 - lean * 0.6) };
		const L = { w: w * (1 - lean), h: h * (1 + lean * 0.6) };
		const n = h * 0.55;
		const t = 5.2 - 2.4 * k;
		const tilt = 0.05 * wobble(i, 3);
		const x = spineX(y);
		const d = `${tail(x, y, R, L, n, 0, 0, tilt)} ${tail(x, y, R, L, n, t, t * 0.7, tilt)}`;
		const small = (f: Fluke) => ({ w: f.w * 0.5, h: f.h * 0.46 });
		const chevron = tail(x, y - t - 0.6, small(R), small(L), n * 0.3, 0, 0, tilt);
		rows.push({ d, chevron, y, at: MILK.a + STEP + i * STEP });
		notch = y - n;
		y -= n + 1.2;
	}
	return { rows, notch };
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
		const half = 0.25 + 1.55 * Math.sin(Math.PI * Math.pow(t, 0.8)) ** 0.9;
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
