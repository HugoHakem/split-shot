/**
 * Builds the shapes of the landing page's opening (src/lib/wordmark-intro.ts).
 *
 *   node scripts/wordmark-intro.js
 *
 * The drawings below are first versions, meant to be replaced:
 * - FRONT: the espresso machine seen from the front (body, gauges, group head,
 *   portafilter, legs, drip tray), in three layers: the body, the cut-outs
 *   (painted in the page colour) and the gauge needles (accent).
 * - PH_FROM, L_FROM: the plain side-view machine that bends into the letters
 *   P-H and L at the impact. Together with the wordmark's own I and spout bar
 *   they form the machine seen from the side.
 * Paths use the wordmark's viewBox (120 361 1013 606). Any absolute or
 * relative M L H V C S Q T Z commands work; arcs (A) don't, so convert them
 * first (Inkscape: Path → Object to Path).
 *
 * The morph needs the same number of points at both ends: each shape is traced
 * at evenly spaced points, given the same winding as its letter and turned so
 * that matching points sit close together, which keeps it from twisting.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const POINTS = 320;

// --- The drawings ---------------------------------------------------------

/** A rounded rectangle as a path, with Bézier corners (no arcs). */
function rect(x, y, w, h, r) {
	const k = r * 0.5523;
	return [
		`M ${x + r} ${y}`,
		`L ${x + w - r} ${y}`,
		`C ${x + w - r + k} ${y} ${x + w} ${y + r - k} ${x + w} ${y + r}`,
		`L ${x + w} ${y + h - r}`,
		`C ${x + w} ${y + h - r + k} ${x + w - r + k} ${y + h} ${x + w - r} ${y + h}`,
		`L ${x + r} ${y + h}`,
		`C ${x + r - k} ${y + h} ${x} ${y + h - r + k} ${x} ${y + h - r}`,
		`L ${x} ${y + r}`,
		`C ${x} ${y + r - k} ${x + r - k} ${y} ${x + r} ${y}`,
		'Z'
	].join(' ');
}

function circle(cx, cy, r) {
	return rect(cx - r, cy - r, 2 * r, 2 * r, r);
}

/** A thin needle from a gauge's centre, at `deg` (0 = pointing up). */
function needle(cx, cy, length, deg) {
	const a = (deg * Math.PI) / 180;
	const [dx, dy] = [Math.sin(a), -Math.cos(a)];
	const [nx, ny] = [-dy * 4, dx * 4];
	const tip = [cx + dx * length, cy + dy * length];
	return `M ${cx + nx} ${cy + ny} L ${tip[0]} ${tip[1]} L ${cx - nx} ${cy - ny} Z`;
}

// Front view, centred on the machine's middle (x 617).
const FRONT_BODY = [
	rect(432, 372, 370, 270, 46), // body
	rect(552, 626, 130, 62, 18), // group head
	rect(522, 680, 190, 32, 16), // portafilter, seen end-on
	rect(585, 704, 18, 32, 6), // spouts
	rect(631, 704, 18, 32, 6),
	rect(432, 600, 58, 320, 22), // legs
	rect(744, 600, 58, 320, 22),
	rect(408, 898, 418, 54, 24) // drip tray
].join(' ');
const FRONT_CUTS = [
	circle(547, 476, 42), // gauges
	circle(687, 476, 42),
	rect(497, 566, 240, 20, 10), // light strip
	rect(456, 919, 322, 14, 7) // drip tray grille
].join(' ');
const FRONT_NEEDLES = [
	circle(547, 476, 9),
	needle(547, 476, 32, -50),
	circle(687, 476, 9),
	needle(687, 476, 32, 35)
].join(' ');

// Side view: a tall body standing on its foot (becomes P-H) and the top
// housing reaching over the cup (becomes L). The wordmark's I and spout bar
// are the head and portafilter. The P's counter starts as a dot.
const PH_FROM = [
	'M 410 369 L 552 369 C 567 369 580 382 580 397 L 580 905 L 618 905',
	'C 633 905 646 918 646 933 L 646 940 C 646 949 639 956 630 956',
	'L 398 956 C 389 956 382 949 382 940 L 382 397 C 382 382 395 369 410 369 Z',
	circle(490, 471, 0.6)
].join(' ');
const L_FROM = rect(572, 369, 206, 223, 24);

// --- Paths to points ------------------------------------------------------

/** Splits a path into subpaths of points, flattening curves finely. */
function flatten(d) {
	const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
	const subpaths = [];
	let points = [];
	let i = 0;
	let cmd = '';
	let [x, y] = [0, 0];
	let [sx, sy] = [0, 0];
	let control = null; // last control point, for S and T
	const num = () => Number(tokens[i++]);
	const cubic = (x1, y1, x2, y2, ex, ey) => {
		for (let t = 1; t <= 24; t++) {
			const s = t / 24;
			const m = 1 - s;
			points.push([
				m * m * m * x + 3 * m * m * s * x1 + 3 * m * s * s * x2 + s * s * s * ex,
				m * m * m * y + 3 * m * m * s * y1 + 3 * m * s * s * y2 + s * s * s * ey
			]);
		}
		[x, y] = [ex, ey];
	};
	while (i < tokens.length) {
		if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
		const rel = cmd === cmd.toLowerCase();
		const [ox, oy] = rel ? [x, y] : [0, 0];
		switch (cmd.toUpperCase()) {
			case 'M':
				if (points.length) subpaths.push(points);
				[x, y] = [ox + num(), oy + num()];
				[sx, sy] = [x, y];
				points = [[x, y]];
				cmd = rel ? 'l' : 'L'; // further pairs are lines
				control = null;
				break;
			case 'L':
				[x, y] = [ox + num(), oy + num()];
				points.push([x, y]);
				control = null;
				break;
			case 'H':
				x = (rel ? x : 0) + num();
				points.push([x, y]);
				control = null;
				break;
			case 'V':
				y = (rel ? y : 0) + num();
				points.push([x, y]);
				control = null;
				break;
			case 'C': {
				const c = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()];
				control = [c[2], c[3]];
				cubic(...c);
				break;
			}
			case 'S': {
				const [x1, y1] = control ? [2 * x - control[0], 2 * y - control[1]] : [x, y];
				const c = [ox + num(), oy + num(), ox + num(), oy + num()];
				control = [c[0], c[1]];
				cubic(x1, y1, ...c);
				break;
			}
			case 'Q':
			case 'T': {
				const q =
					cmd.toUpperCase() === 'Q'
						? [ox + num(), oy + num()]
						: control
							? [2 * x - control[0], 2 * y - control[1]]
							: [x, y];
				const [ex, ey] = [ox + num(), oy + num()];
				control = q;
				cubic(
					x + (2 / 3) * (q[0] - x),
					y + (2 / 3) * (q[1] - y),
					ex + (2 / 3) * (q[0] - ex),
					ey + (2 / 3) * (q[1] - ey),
					ex,
					ey
				);
				break;
			}
			case 'Z':
				[x, y] = [sx, sy];
				control = null;
				break;
			default:
				throw new Error(`Unsupported path command "${cmd}" (convert arcs to curves first)`);
		}
	}
	if (points.length) subpaths.push(points);
	return subpaths;
}

/** `n` points evenly spaced along a closed outline. */
function resample(points, n) {
	const ring = [...points, points[0]];
	const lengths = [0];
	for (let i = 1; i < ring.length; i++) {
		lengths.push(
			lengths[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1])
		);
	}
	const total = lengths.at(-1);
	const out = [];
	let j = 1;
	for (let k = 0; k < n; k++) {
		const at = (k / n) * total;
		while (lengths[j] < at) j++;
		const t = (at - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
		out.push([
			ring[j - 1][0] + t * (ring[j][0] - ring[j - 1][0]),
			ring[j - 1][1] + t * (ring[j][1] - ring[j - 1][1])
		]);
	}
	return out;
}

const area = (pts) =>
	pts.reduce((sum, [x, y], i) => {
		const [nx, ny] = pts[(i + 1) % pts.length];
		return sum + x * ny - nx * y;
	}, 0) / 2;

/** `from` re-ordered to match `to`: same winding, rotated to sit closest. */
function align(from, to) {
	const pts = Math.sign(area(from)) === Math.sign(area(to)) ? from : [...from].reverse();
	let best = 0;
	let bestCost = Infinity;
	for (let shift = 0; shift < pts.length; shift++) {
		let cost = 0;
		for (let i = 0; i < pts.length; i++) {
			const [a, b] = [pts[(i + shift) % pts.length], to[i]];
			cost += (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
		}
		if (cost < bestCost) [best, bestCost] = [shift, cost];
	}
	return pts.map((_, i) => pts[(i + best) % pts.length]);
}

const polygon = (subpaths) =>
	subpaths
		.map((pts) => 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z')
		.join('');

/** Matching outlines for a morph from `fromD` to `toD` (same subpath count). */
function morph(fromD, toD) {
	const from = flatten(fromD);
	const to = flatten(toD);
	if (from.length !== to.length) {
		throw new Error(`Subpath counts differ: ${from.length} → ${to.length}`);
	}
	const toPts = to.map((s) => resample(s, POINTS));
	const fromPts = from.map((s, i) => align(resample(s, POINTS), toPts[i]));
	return { from: polygon(fromPts), to: polygon(toPts) };
}

// --- The letters, from the wordmark ---------------------------------------

const wordmark = readFileSync(
	new URL('../src/lib/components/Wordmark.svelte', import.meta.url),
	'utf8'
);
const letter = (cls) => {
	const match = wordmark.match(new RegExp(`class="ink settle ${cls}"[^>]*?d="([^"]+)"`));
	if (!match) throw new Error(`No path with class "ink settle ${cls}" in Wordmark.svelte`);
	return match[1];
};

const ph = morph(PH_FROM, letter('ph'));
const l = morph(L_FROM, letter('l'));

const out = `// Generated by scripts/wordmark-intro.js: edit the drawings there and rerun.
// The landing page's opening (Wordmark.svelte): the machine from the front,
// and the side-view machine's body and top bending into the letters.

export const FRONT_BODY = '${FRONT_BODY}';
export const FRONT_CUTS = '${FRONT_CUTS}';
export const FRONT_NEEDLES = '${FRONT_NEEDLES}';

export const PH_FROM = '${ph.from}';
export const PH_TO = '${ph.to}';
export const L_FROM = '${l.from}';
export const L_TO = '${l.to}';
`;
writeFileSync(new URL('../src/lib/wordmark-intro.ts', import.meta.url), out);
console.log('Wrote src/lib/wordmark-intro.ts');
