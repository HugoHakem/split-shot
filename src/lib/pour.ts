/**
 * The geometry of the coffee stream poured into the cup.
 *
 * The stream is a coil seen in perspective: it starts near the viewer (thick,
 * at the screen's corner), turns once around the cup's axis and sinks away into
 * the cup (thin, at the centre). Screen radius and width both shrink with the
 * perspective scale 1 / (1 + depth).
 */

export interface Point {
	x: number;
	y: number;
}

export interface Pour {
	/** Filled outline of the tapered stream. */
	ribbon: string;
	/**
	 * The centre line in a few pieces, each with a width that covers the stream
	 * there; used to reveal the stream as it flows (and for its highlight).
	 * from/to are where each piece starts and ends along the whole length (0–1).
	 */
	pieces: { d: string; width: number; from: number; to: number }[];
}

const SAMPLES = 120;
const PIECES = 6;
const DEPTH = 8; // far end is 1 / (1 + DEPTH) of its near size

const f = (n: number) => Math.round(n * 10) / 10;

export function pourPath(from: Point, to: Point, width = 30, clockwise = true): Pour {
	const dx = from.x - to.x;
	const dy = from.y - to.y;
	const distance = Math.hypot(dx, dy);
	const start = Math.atan2(dy, dx);
	const turn = (clockwise ? 1 : -1) * 2 * Math.PI;

	const points: Point[] = [];
	const widths: number[] = [];
	for (let i = 0; i <= SAMPLES; i++) {
		const t = i / SAMPLES;
		const scale = 1 / (1 + DEPTH * t);
		const r = distance * Math.pow(1 - t, 0.35) * scale;
		const angle = start + turn * t;
		points.push({ x: to.x + r * Math.cos(angle), y: to.y + r * Math.sin(angle) });
		widths.push(Math.max(2.5, width * Math.pow(scale, 0.55)));
	}

	// Length along the path, as a fraction of the whole.
	const along = [0];
	for (let i = 1; i <= SAMPLES; i++) {
		along.push(
			along[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
		);
	}
	const total = along[SAMPLES] || 1;
	const fraction = along.map((l) => l / total);

	// Both edges of the stream, offset from the centre line along its normal.
	const left: string[] = [];
	const right: string[] = [];
	for (let i = 0; i <= SAMPLES; i++) {
		const a = points[Math.max(0, i - 1)];
		const b = points[Math.min(SAMPLES, i + 1)];
		const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
		const nx = -(b.y - a.y) / len;
		const ny = (b.x - a.x) / len;
		const half = widths[i] / 2;
		left.push(`${f(points[i].x + nx * half)} ${f(points[i].y + ny * half)}`);
		right.push(`${f(points[i].x - nx * half)} ${f(points[i].y - ny * half)}`);
	}
	const ribbon = `M ${left.join(' L ')} L ${right.reverse().join(' L ')} Z`;

	const pieces: Pour['pieces'] = [];
	for (let p = 0; p < PIECES; p++) {
		const i0 = Math.round((p / PIECES) * SAMPLES);
		const i1 = Math.round(((p + 1) / PIECES) * SAMPLES);
		const line = points.slice(i0, i1 + 1).map((pt) => `${f(pt.x)} ${f(pt.y)}`);
		pieces.push({
			d: `M ${line.join(' L ')}`,
			width: Math.max(...widths.slice(i0, i1 + 1)),
			from: fraction[i0],
			to: fraction[i1]
		});
	}
	return { ribbon, pieces };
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
