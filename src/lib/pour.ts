/**
 * The geometry of the coffee stream poured into the cup.
 *
 * The stream comes in from beyond a corner of the screen, sweeps across the
 * upper screen and around the cup, and sinks into it: its distance from the cup
 * shrinks, and its width with it, as if it were moving away from the viewer.
 * It meanders in waves on the way (different on every pour), calming down as it
 * reaches the cup. Drawn as filled outlines (`ribbon`) so it can taper, be
 * shaded across its width like a round stream, and wobble as it flows.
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
	/**
	 * The centre line in pieces, each with a width that covers the stream there;
	 * used to reveal the stream as it flows. from/to are where each piece starts
	 * and ends along the whole length (0–1).
	 */
	pieces: { d: string; width: number; from: number; to: number }[];
}

export interface StreamOptions {
	/** Width where it enters the screen, px. */
	width: number;
	/** Room from the cup's centre to the nearer side of the screen, px: the sweep stays inside it. */
	reach: number;
	/** 0–1, picks the waves; a new value gives a different pour. */
	seed?: number;
	clockwise?: boolean;
}

const SAMPLES = 160;
const PIECES = 12;
const f = (n: number) => Math.round(n * 10) / 10;

export function streamPath(from: Point, to: Point, options: StreamOptions): Stream {
	const { width, reach, seed = 0.5, clockwise = true } = options;
	const dx = from.x - to.x;
	const dy = from.y - to.y;
	const start = Math.atan2(dy, dx);
	const r0 = Math.hypot(dx, dy);
	const dir = clockwise ? 1 : -1;

	// Shrink so the sweep is just inside the screen when it is widest sideways
	// (pointing right when turning clockwise, left otherwise).
	const side = clockwise ? 0 : Math.PI;
	let toSide = dir * (side - start);
	while (toSide <= 0) toSide += 2 * Math.PI;
	const tSide = toSide / (2 * Math.PI);
	const decay = Math.max(1.5, Math.log(r0 / Math.max(40, reach * 0.8)) / tSide);

	// The meander: two waves of different lengths, phases from the seed.
	const p1 = seed * 2 * Math.PI;
	const p2 = seed * 7.3;

	const points: Point[] = [];
	const widths: number[] = [];
	for (let i = 0; i <= SAMPLES; i++) {
		const t = i / SAMPLES;
		const near = Math.exp(-decay * t) * Math.pow(1 - t, 0.3); // 1 → 0
		const calm = Math.pow(1 - t, 1.5); // waves fade into the cup
		// Waves pull the stream inwards rather than off the screen.
		const wave = 0.1 + 0.1 * Math.sin(5 * Math.PI * t + p1) - 0.05 * Math.sin(11 * t + p2);
		const r = r0 * near * (1 - calm * wave);
		const angle = start + dir * (2 * Math.PI * t + calm * 0.22 * Math.sin(7 * t + p2));
		points.push({ x: to.x + r * Math.cos(angle), y: to.y + r * Math.sin(angle) });
		widths.push(Math.max(2.5, width * Math.pow(Math.exp(-decay * t), 0.5) * (1 - 0.75 * t * t)));
	}

	const distance = [0];
	for (let i = 1; i <= SAMPLES; i++) {
		const a = points[i - 1];
		const b = points[i];
		distance.push(distance[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
	}
	const length = distance[SAMPLES] || 1;

	const normals = points.map((_, i) => {
		const a = points[Math.max(0, i - 1)];
		const b = points[Math.min(SAMPLES, i + 1)];
		const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
		return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
	});

	const pieces: Stream['pieces'] = [];
	for (let p = 0; p < PIECES; p++) {
		const i0 = Math.round((p / PIECES) * SAMPLES);
		const i1 = Math.round(((p + 1) / PIECES) * SAMPLES);
		const line = points.slice(i0, i1 + 1).map((pt) => `${f(pt.x)} ${f(pt.y)}`);
		pieces.push({
			d: `M ${line.join(' L ')}`,
			width: Math.max(...widths.slice(i0, i1 + 1)),
			from: distance[i0] / length,
			to: distance[i1] / length
		});
	}
	return { points, normals, widths, distance, length, pieces };
}

/** Where the light comes from (top left), for shading across the stream. */
const LIGHT = { x: -0.6, y: -0.8 };

/**
 * The outline of a band along the stream: `scale` of its width, moved towards
 * the light by `shift` of its width, its edges wobbling as the liquid flows
 * (`phase` moves the wobble along).
 */
export function ribbon(stream: Stream, scale = 1, shift = 0, phase = 0): string {
	const left: string[] = [];
	const right: string[] = [];
	stream.points.forEach((p, i) => {
		const n = stream.normals[i];
		const w = stream.widths[i];
		const s = stream.distance[i];
		const wobble = 1 + 0.07 * Math.sin(s / 38 - phase) + 0.04 * Math.sin(s / 13 - phase * 1.7);
		const half = (w * scale * wobble) / 2;
		const lit = n.x * LIGHT.x + n.y * LIGHT.y; // -1…1: how much this side faces the light
		const cx = p.x + n.x * lit * shift * w;
		const cy = p.y + n.y * lit * shift * w;
		left.push(`${f(cx + n.x * half)} ${f(cy + n.y * half)}`);
		right.push(`${f(cx - n.x * half)} ${f(cy - n.y * half)}`);
	});
	return `M ${left.join(' L ')} L ${right.reverse().join(' L ')} Z`;
}

/**
 * What part of one piece is visible when the stream spans [tail, head] of the
 * whole length: a dash array and offset for a path with pathLength="1", or null
 * when none of it is.
 */
export function visiblePart(
	piece: { from: number; to: number },
	tail: number,
	head: number
): { dasharray: string; dashoffset: number } | null {
	const span = piece.to - piece.from || 1;
	const u = Math.min(1, Math.max(0, (tail - piece.from) / span));
	const v = Math.min(1, Math.max(0, (head - piece.from) / span));
	if (v - u <= 0.0001) return null;
	return { dasharray: `${v - u} 3`, dashoffset: -u };
}
