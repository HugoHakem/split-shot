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
const STEP = (MILK.c - MILK.a) / ROWS;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** The middle line sways gently, as a hand-poured one does. */
export const spineX = (y: number) => 84 + 1.4 * Math.sin(((y - 50) * Math.PI) / 48);

/**
 * A whale's tail seen from behind, as one closed contour: from its lowest point
 * (x, y) on the middle line, the lower edge sweeps out and up to each fluke's
 * tip, and the upper edge comes back down into the notch, n above the lowest
 * point. `lift` raises the lower edge and `drop` lowers the upper edge, which
 * gives the inner contour of the outline; the tips stay put, so the outline
 * comes to a point there.
 */
function tail(x: number, y: number, w: number, h: number, n: number, lift = 0, drop = 0): string {
	const P = (dx: number, dy: number) => `${r1(x + dx)} ${r1(y - dy)}`;
	const lower: [number, number][] = [
		[w * 0.22, h * 0.2 + lift],
		[w * 1.12 - lift * 0.4, h * 0.22 + lift * 0.5]
	];
	const upper: [number, number][] = [
		[w * 0.9 - drop * 0.4, h * 0.72 - drop * 0.6],
		[w * 0.3, n + h * 0.22 - drop]
	];
	const tip: [number, number] = [w, h];
	const notch: [number, number] = [0, n - drop];
	const m = ([dx, dy]: [number, number]): [number, number] => [-dx, dy];
	const C = (c1: [number, number], c2: [number, number], end: [number, number]) =>
		`C${P(...c1)} ${P(...c2)} ${P(...end)}`;
	return [
		`M${P(0, lift)}`,
		C(lower[0], lower[1], tip),
		C(upper[0], upper[1], notch),
		C(m(upper[1]), m(upper[0]), m(tip)),
		C(m(lower[1]), m(lower[0]), [0, lift]),
		'Z'
	].join(' ');
}

/**
 * The rows, in the coffee's own 168 × 168 box, widest first, each tail nesting
 * in the notch of the one below. Each is drawn as its outer and inner contours
 * in one path (filled even-odd), so only the outline is milk and the coffee
 * shows inside, as in a real rosetta. The outline is thickest along the bottom
 * and runs to a point at each fluke.
 */
const LAYOUT = (() => {
	const rows: Leaf[] = [];
	let y = 141;
	let notch = 0;
	for (let i = 0; i < ROWS; i++) {
		const k = i / (ROWS - 1);
		const w = 48 - 28 * k;
		const h = w * 0.72 + 4;
		const n = h * 0.55;
		const t = 3.9 - 1.6 * k;
		const x = spineX(y);
		const d = `${tail(x, y, w, h, n)} ${tail(x, y, w, h, n, t, t * 0.6)}`;
		rows.push({ d, y, at: MILK.a + i * STEP });
		notch = y - n;
		y -= n + 1.2;
	}
	return { rows, notch };
})();
export const ROSETTA: Leaf[] = LAYOUT.rows;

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
export const HEART = `${heart(POINT, 1)} ${heart(POINT - 6.5, 0.5)}`;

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
