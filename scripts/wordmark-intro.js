/**
 * Builds the landing page's opening from the drawings in design/opening/.
 *
 *   node scripts/wordmark-intro.js
 *
 * Reads:
 * - design/opening/front.svg: the machine seen from the front (paths
 *   front-body, front-cuts, front-needles).
 * - design/opening/turning.svg: halfway through the turn (turning-body,
 *   turning-shade, turning-cuts, turning-needles).
 * - design/opening/side.svg: the plain machine seen from the side (side-body
 *   bends into P-H, side-top into L, side-cuts fades at the impact).
 * - the letters P-H and L, from src/lib/components/Wordmark.svelte.
 * Writes:
 * - src/lib/wordmark-intro.ts: the shapes Wordmark.svelte plays.
 * - design/opening/frames/*.svg: key frames of the opening, to review the
 *   sequence as still images (the timing lives in Wordmark.svelte; the dev
 *   server's /dev/opening page plays it with a timeline slider).
 *
 * The morph needs the same number of points at both ends: each shape is traced
 * at evenly spaced points, given the same winding as its letter and turned so
 * that matching points sit close together, which keeps it from twisting.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const POINTS = 320;
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const write = (path, text) => writeFileSync(new URL(path, root), text);

// --- The drawings ---------------------------------------------------------

/** The `d` of the path with this id; refuses transforms, which would be lost. */
function pathById(file, id) {
	const svg = read(file);
	const tag = svg.match(new RegExp(`<path\\b[^>]*\\bid="${id}"[^>]*>`))?.[0];
	if (!tag) throw new Error(`${file}: no <path id="${id}">`);
	if (/\btransform=/.test(tag)) {
		throw new Error(`${file}: #${id} has a transform; apply it to the path first`);
	}
	const d = tag.match(/\sd="([^"]+)"/)?.[1];
	if (!d) throw new Error(`${file}: #${id} has no d attribute`);
	return d.replace(/\s+/g, ' ').trim();
}

const FRONT_BODY = pathById('design/opening/front.svg', 'front-body');
const FRONT_CUTS = pathById('design/opening/front.svg', 'front-cuts');
const FRONT_NEEDLES = pathById('design/opening/front.svg', 'front-needles');
const TURN_BODY = pathById('design/opening/turning.svg', 'turning-body');
const TURN_SHADE = pathById('design/opening/turning.svg', 'turning-shade');
const TURN_CUTS = pathById('design/opening/turning.svg', 'turning-cuts');
const TURN_NEEDLES = pathById('design/opening/turning.svg', 'turning-needles');
const PH_FROM = pathById('design/opening/side.svg', 'side-body');
const L_FROM = pathById('design/opening/side.svg', 'side-top');
const SIDE_CUTS = pathById('design/opening/side.svg', 'side-cuts');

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

// --- The wordmark ---------------------------------------------------------

const wordmark = read('src/lib/components/Wordmark.svelte');
/** The `d` of the wordmark path with exactly this class list. */
const piece = (cls) => {
	const match = wordmark.match(new RegExp(`class="${cls}"[^>]*?d="([^"]+)"`));
	if (!match) throw new Error(`No path with class "${cls}" in Wordmark.svelte`);
	return match[1];
};
const MACHINE = wordmark.match(/const MACHINE =\s*'([^']+)'/)?.[1];
if (!MACHINE) throw new Error('No MACHINE path in Wordmark.svelte');

const ph = morph(PH_FROM, piece('ink settle ph'));
const l = morph(L_FROM, piece('ink settle l'));

write(
	'src/lib/wordmark-intro.ts',
	`// Generated by scripts/wordmark-intro.js from design/opening/: edit the
// drawings there and rerun. The landing page's opening (Wordmark.svelte): the
// machine from the front, and the side-view machine's body and top bending
// into the letters.

export const FRONT_BODY = '${FRONT_BODY}';
export const FRONT_CUTS = '${FRONT_CUTS}';
export const FRONT_NEEDLES = '${FRONT_NEEDLES}';
export const TURN_BODY = '${TURN_BODY}';
export const TURN_SHADE = '${TURN_SHADE}';
export const TURN_CUTS = '${TURN_CUTS}';
export const TURN_NEEDLES = '${TURN_NEEDLES}';
export const SIDE_CUTS = '${SIDE_CUTS}';

export const PH_FROM = '${ph.from}';
export const PH_TO = '${ph.to}';
export const L_FROM = '${l.from}';
export const L_TO = '${l.to}';
`
);
console.log('Wrote src/lib/wordmark-intro.ts');

// --- Key frames -----------------------------------------------------------
// Still images of the main poses, dark theme. Approximate: the exact timing
// and easing are in Wordmark.svelte.

const INK = '#F6E7D2';
const CREMA = '#E9B97A';
const PAGE = '#17100C';

/** `a` mixed with `b` by `t` (0 to 1), for the shaded side while it turns. */
function mix(a, b, t) {
	const ch = (hex, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
	return (
		'#' +
		[0, 1, 2]
			.map((i) =>
				Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t)
					.toString(16)
					.padStart(2, '0')
			)
			.join('')
	);
}

/** The morph at `t` (0 to 1), by moving each traced point along its way. */
function between(from, to, t) {
	const nums = (s) => s.match(/-?\d*\.?\d+/g).map(Number);
	const [a, b] = [nums(from), nums(to)];
	let k = 0;
	return from.replace(/-?\d*\.?\d+/g, () => {
		const v = a[k] + (b[k] - a[k]) * t;
		k++;
		return v.toFixed(1);
	});
}

const path = (d, fill, extra = '', rule = 'evenodd') =>
	`<path fill="${fill}" fill-rule="${rule}" ${extra}d="${d}"/>`;

// The turn is three drawings handed over in quick crossfades (Wordmark.svelte).
const front = () =>
	`${path(FRONT_BODY, INK, '', 'nonzero')}${path(FRONT_CUTS, PAGE)}${path(FRONT_NEEDLES, CREMA, '', 'nonzero')}`;
const turning = () =>
	`${path(TURN_BODY, INK, '', 'nonzero')}${path(TURN_SHADE, mix(INK, PAGE, 0.15))}${path(TURN_CUTS, PAGE)}${path(TURN_NEEDLES, CREMA, '', 'nonzero')}`;
const side = (phD, lD, { cuts = true } = {}) =>
	`${path(phD, INK)}${path(lD, INK)}${path(MACHINE, INK)}${cuts ? path(SIDE_CUTS, PAGE) : ''}`;
const cup = (dx = 0, opacity = 1) =>
	`<g opacity="${opacity}" transform="translate(${dx} 0)">${path(piece('ink cup'), INK)}</g>`;
const streams = (clip = '') =>
	path(piece('crema stream'), CREMA, clip) + path(piece('crema stream right'), CREMA, clip);
const coffee = path(piece('crema coffee'), CREMA);
/** S or T sliding in from outside, tilted a little. */
const sliding = (cls, base, dx, tilt, opacity = 1) =>
	`<g opacity="${opacity}" transform="translate(${dx} 0) rotate(${tilt} ${base[0]} ${base[1]})">${path(piece(cls), INK)}</g>`;
const S_BASE = [246, 951];
const T_BASE = [997, 952];
const DROPS = [
	[7, -110, -120],
	[5, -40, -170],
	[6, 60, -160],
	[5, 120, -110]
];
const drops = (t) =>
	DROPS.map(
		([r, dx, dy]) =>
			`<circle fill="${CREMA}" cx="${742 + dx * t}" cy="${858 + dy * Math.min(1, t * 1.4)}" r="${r}"/>`
	).join('');
const letters =
	path(piece('ink settle ph'), INK) + path(piece('ink settle l'), INK) + path(MACHINE, INK);

const FRAMES = [
	['01-front', 'the machine, from the front', front()],
	[
		'02-turning',
		'turning: the front slides right and narrows, the shaded side opens on the left',
		turning()
	],
	['03-side', 'the plain machine, from the side', side(PH_FROM, L_FROM)],
	['04-cup', 'the cup slides in under the brew head', side(PH_FROM, L_FROM) + cup(60, 0.6)],
	[
		'05-pour',
		'the streams pour',
		side(PH_FROM, L_FROM) + cup() + streams('clip-path="url(#half)" ')
	],
	[
		'06-impact',
		'impact: the machine bends into the letters, a few drops, S and T on their way',
		side(between(ph.from, ph.to, 0.5), between(l.from, l.to, 0.5), { cuts: false }) +
			cup() +
			streams() +
			coffee +
			drops(0.5) +
			sliding('ink pop s', S_BASE, -70, -4, 0.4) +
			sliding('ink pop t', T_BASE, 70, 4, 0.4)
	],
	[
		'07-pop',
		'S and T slide into place, tilted a little',
		letters +
			cup() +
			streams() +
			coffee +
			sliding('ink pop s', S_BASE, -27, -2, 0.85) +
			sliding('ink pop t', T_BASE, 27, 2, 0.85)
	],
	[
		'08-final',
		'the wordmark',
		letters +
			cup() +
			streams() +
			coffee +
			path(piece('ink pop s'), INK) +
			path(piece('ink pop t'), INK)
	]
];

mkdirSync(new URL('design/opening/frames/', root), { recursive: true });
for (const [name, caption, body] of FRAMES) {
	write(
		`design/opening/frames/${name}.svg`,
		`<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/wordmark-intro.js: ${caption}. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 300 1173 700" width="1173" height="700">
<title>${name}: ${caption}</title>
<defs><clipPath id="half"><rect x="0" y="0" width="2000" height="760"/></clipPath></defs>
<rect x="40" y="300" width="1173" height="700" fill="${PAGE}"/>
${body}
</svg>
`
	);
}
console.log(`Wrote ${FRAMES.length} frames to design/opening/frames/`);
