/**
 * The geometry of the coffee stream poured into the cup.
 *
 * Like a hand-drawn scribble: the stream comes in from beyond the top-left
 * corner, sweeps across the upper screen, down the right side and round under
 * the cup, then loops back over itself and curls into the centre. The path
 * runs through hand-placed points, nudged a little on every pour. It narrows
 * as it goes, as if moving away from the viewer, down to a fine drip in the
 * cup; from `split` on it is drawn beneath the earlier part, so where it
 * crosses itself the deeper part passes under. Drawn as filled outlines
 * (`ribbon`) so it can taper, be shaded across its width and wobble.
 */

export interface Point {
	x: number;
	y: number;
}

export interface Stream {
	points: Point[];
	/** Unit normal at each point (perpendicular to the stream). */
	normals: Point[];
	widths: number[];
	/** Distance along the stream from its start, in px. */
	distance: number[];
	length: number;
	/** Index of the point from which the stream passes under what came before. */
	split: number;
	/**
	 * The centre line in pieces, each with a width that covers the stream there;
	 * used to reveal the stream as it flows. from/to are where each piece starts
	 * and ends along the whole length (0–1); `under` is true from `split` on.
	 */
	pieces: { d: string; width: number; from: number; to: number; under: boolean }[];
}

export interface StreamOptions {
	/** Width where it enters the screen, px. */
	width: number;
	/** Room from the cup's centre to the nearer side of the screen, px: the loops stay inside it. */
	reach: number;
	/** 0–1, nudges the path; a new value gives a different pour. */
	seed?: number;
}

/**
 * The path, in units of `reach` from the cup's centre (y down); `top` is how
 * far up the top of the screen is, in the same units.
 */
function guide(top: number): Point[] {
	return [
		{ x: -1.35, y: -top - 0.45 }, // beyond the top-left corner
		{ x: 0.05, y: -top * 0.8 }, // across the top
		{ x: 0.88, y: -top * 0.36 }, // sweeping down the right
		{ x: 0.84, y: 0.36 },
		{ x: -0.05, y: 0.52 }, // round under the cup
		{ x: -0.78, y: 0.12 }, // up the left
		{ x: -0.45, y: -0.6 }, // the inner loop, over the top…
		{ x: 0.45, y: -0.55 },
		{ x: 0.95, y: 0.05 }, // …crossing the descent…
		{ x: 0.35, y: 0.36 }, // …and back
		{ x: -0.1, y: 0.18 }, // curling into the centre
		{ x: 0, y: 0 }
	];
}
/** From this guide point on, the stream passes under what came before. */
const UNDER_FROM = 6;
const PER_SEGMENT = 24;
const PIECES_OVER = 6;
const PIECES_UNDER = 8;
const NUDGE = 0.07;

const f = (n: number) => Math.round(n * 10) / 10;

/** A repeatable pseudo-random number in [-1, 1] for point i. */
function noise(seed: number, i: number) {
	const v = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
	return (v - Math.floor(v)) * 2 - 1;
}

function catmullRom(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
	const t2 = t * t;
	const t3 = t2 * t;
	const at = (a: number, b: number, c: number, d: number) =>
		0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
	return { x: at(p0.x, p1.x, p2.x, p3.x), y: at(p0.y, p1.y, p2.y, p3.y) };
}

export function streamPath(to: Point, options: StreamOptions): Stream {
	const { width, reach, seed = 0.5 } = options;
	const unit = Math.max(40, reach);
	const marks = guide(to.y / unit).map((p, i, all) =>
		i === 0 || i === all.length - 1
			? p
			: { x: p.x + NUDGE * noise(seed, 2 * i), y: p.y + NUDGE * noise(seed, 2 * i + 1) }
	);

	const points: Point[] = [];
	for (let i = 0; i < marks.length - 1; i++) {
		const p0 = marks[Math.max(0, i - 1)];
		const p3 = marks[Math.min(marks.length - 1, i + 2)];
		for (let k = 0; k < PER_SEGMENT; k++) {
			const p = catmullRom(p0, marks[i], marks[i + 1], p3, k / PER_SEGMENT);
			points.push({ x: to.x + p.x * unit, y: to.y + p.y * unit });
		}
	}
	points.push({ ...to });
	const last = points.length - 1;
	const split = UNDER_FROM * PER_SEGMENT;

	const distance = [0];
	for (let i = 1; i <= last; i++) {
		const a = points[i - 1];
		const b = points[i];
		distance.push(distance[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
	}
	const length = distance[last] || 1;

	// Narrowing steadily as it goes deeper, down to a drip.
	const widths = distance.map((d) => Math.max(2.5, width * Math.pow(1 - d / length, 1.15)));

	const normals = points.map((_, i) => {
		const a = points[Math.max(0, i - 1)];
		const b = points[Math.min(last, i + 1)];
		const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
		return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
	});

	const pieces: Stream['pieces'] = [];
	const cut = (start: number, end: number, count: number, under: boolean) => {
		for (let p = 0; p < count; p++) {
			const i0 = Math.round(start + ((end - start) * p) / count);
			const i1 = Math.round(start + ((end - start) * (p + 1)) / count);
			const line = points.slice(i0, i1 + 1).map((pt) => `${f(pt.x)} ${f(pt.y)}`);
			pieces.push({
				d: `M ${line.join(' L ')}`,
				width: Math.max(...widths.slice(i0, i1 + 1)),
				from: distance[i0] / length,
				to: distance[i1] / length,
				under
			});
		}
	};
	cut(0, split, PIECES_OVER, false);
	cut(split, last, PIECES_UNDER, true);

	return { points, normals, widths, distance, length, split, pieces };
}

/** Where the light comes from (top left), for shading across the stream. */
const LIGHT = { x: -0.6, y: -0.8 };

/** The index of the point at `fraction` (0–1) of the stream's length. */
export function indexAt(stream: Stream, fraction: number): number {
	const target = Math.min(1, Math.max(0, fraction)) * stream.length;
	let lo = 0;
	let hi = stream.distance.length - 1;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (stream.distance[mid] < target) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}

/**
 * The outline of a band along points [start, end] of the stream: `scale` of
 * its width, moved towards the light by `shift` of its width, its edges
 * wobbling as the liquid flows (`phase` moves the wobble along). With
 * `round`, the start and/or end are rounded off, like the ends of a moving
 * stream, rather than cut.
 */
export function ribbon(
	stream: Stream,
	scale = 1,
	shift = 0,
	phase = 0,
	start = 0,
	end = stream.points.length - 1,
	round: [boolean, boolean] = [false, false]
): string {
	if (end <= start) return '';
	const left: string[] = [];
	const right: string[] = [];
	const s0 = stream.distance[start];
	const s1 = stream.distance[end];
	for (let i = start; i <= end; i++) {
		const p = stream.points[i];
		const n = stream.normals[i];
		const w = stream.widths[i];
		const s = stream.distance[i];
		// Round ends: the width falls to 0 over half a width, like a circle.
		const into = Math.min(round[0] ? (s - s0) / (w / 2) : 1, round[1] ? (s1 - s) / (w / 2) : 1, 1);
		const cap = Math.sqrt(Math.max(0.02, 1 - Math.pow(1 - Math.max(0, into), 2)));
		const wobble = 1 + 0.07 * Math.sin(s / 38 - phase) + 0.04 * Math.sin(s / 13 - phase * 1.7);
		const half = (w * scale * wobble * cap) / 2;
		const lit = n.x * LIGHT.x + n.y * LIGHT.y; // -1…1: how much this side faces the light
		const cx = p.x + n.x * lit * shift * w * cap;
		const cy = p.y + n.y * lit * shift * w * cap;
		left.push(`${f(cx + n.x * half)} ${f(cy + n.y * half)}`);
		right.push(`${f(cx - n.x * half)} ${f(cy - n.y * half)}`);
	}
	return `M ${left.join(' L ')} L ${right.reverse().join(' L ')} Z`;
}
