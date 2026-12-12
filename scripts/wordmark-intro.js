/**
 * Builds the landing page's opening from the drawings in design/opening/.
 *
 *   node scripts/wordmark-intro.js
 *
 * Reads three poses of the machine, each made of the same named pieces (see
 * the comment at the top of each file):
 * - design/opening/front.svg    seen from the front
 * - design/opening/turning.svg  halfway through the turn
 * - design/opening/side.svg     seen from the side (its body and top then
 *                               bend into the letters P-H and L)
 * and the letters from src/lib/components/Wordmark.svelte.
 * Writes:
 * - src/lib/wordmark-intro.ts: the shapes and movements Wordmark.svelte plays.
 * - design/opening/frames/*.svg: key frames, to review the sequence as still
 *   images (the timing lives in Wordmark.svelte; the dev server's
 *   /dev/opening page plays it with a timeline slider).
 *
 * Morphing needs the same number of points in every pose: each outline is
 * traced at evenly spaced points, given the same winding and turned so that
 * matching points sit close together, which keeps it from twisting.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const POINTS = 320;
const PIECE_POINTS = 160;
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const write = (path, text) => writeFileSync(new URL(path, root), text);

// --- The drawings ---------------------------------------------------------

/** The `d` of the path with this id (or null if `optional`); refuses transforms. */
function pathById(file, id, optional = false) {
	const svg = read(file);
	const tag = svg.match(new RegExp(`<path\\b[^>]*\\bid="${id}"[^>]*>`))?.[0];
	if (!tag) {
		if (optional) return null;
		throw new Error(`${file}: no <path id="${id}">`);
	}
	if (/\btransform=/.test(tag)) {
		throw new Error(`${file}: #${id} has a transform; apply it to the path first`);
	}
	const d = tag.match(/\sd="([^"]+)"/)?.[1];
	if (!d) throw new Error(`${file}: #${id} has no d attribute`);
	return d.replace(/\s+/g, ' ').trim();
}

const FRONT = 'design/opening/front.svg';
const TURNING = 'design/opening/turning.svg';
const SIDE = 'design/opening/side.svg';

/**
 * Pieces of the machine, morphed front → turning → side, in painting order.
 * The right leg and group head sit on the front face, so they darken as it
 * turns away; they're painted first, behind the pieces that hide them at the
 * end (the left leg, which the right one ends up on, and the top).
 */
const PIECES = ['leg-right', 'head', 'top', 'leg-left', 'tray', 'portafilter'];
const DIMMED = new Set(['leg-right', 'head']);
/** Details riding along, moved and stretched from one pose to the next. */
// `fade`: the side face's shadow lifts over the turn ("out") while the front
// face's deepens as it turns away ("in").
const DETAILS = [
	{ name: 'shade', paint: 'shade', fade: 'out' },
	{ name: 'darken', paint: 'shade', fade: 'in' },
	{ name: 'slit', paint: 'hole' },
	{ name: 'gauge', paint: 'hole' },
	{ name: 'needle', paint: 'crema' }
];

const PH_FROM = pathById(SIDE, 'side-body');
const L_FROM = pathById(SIDE, 'side-top');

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

// --- The turn -------------------------------------------------------------

/** One outline (the first subpath) at `n` points. */
const outline = (d, n) => resample(flatten(d)[0], n);

/** A piece in its three poses, traced alike and lined up on the middle one. */
function threePoses(front, turning, side) {
	const mid = outline(turning, PIECE_POINTS);
	return {
		front: polygon([align(outline(front, PIECE_POINTS), mid)]),
		turning: polygon([mid]),
		side: polygon([align(outline(side, PIECE_POINTS), mid)])
	};
}

const TURN_PIECES = PIECES.map((name) => ({
	dim: DIMMED.has(name),
	...threePoses(
		pathById(FRONT, `front-${name}`),
		pathById(TURNING, `turning-${name}`),
		pathById(SIDE, `side-turn-${name}`)
	)
}));

function bbox(d) {
	const pts = flatten(d).flat();
	const xs = pts.map((p) => p[0]);
	const ys = pts.map((p) => p[1]);
	const [x, y] = [Math.min(...xs), Math.min(...ys)];
	return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
const outlineBox = (file, names) =>
	names
		.map((name) => pathById(file, name, true))
		.filter(Boolean)
		.map(bbox)
		.reduce((a, b) => {
			const x = Math.min(a.x, b.x);
			const y = Math.min(a.y, b.y);
			return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
		});
// The faces' edges where details fold away: the front's top (the side face
// opens at its left edge) and the side's silhouette (the front face closes at
// its right edge).
const frontBox = outlineBox(FRONT, ['front-top']);
const sideBox = outlineBox(SIDE, ['side-body', 'side-top']);

/** Moves box `from` onto box `to`: x' = sx·x + tx, y' = sy·y + ty. */
const fit = (from, to) => {
	const sx = from.w ? to.w / from.w : 1;
	const sy = from.h ? to.h / from.h : 1;
	return { sx, sy, tx: to.x - sx * from.x, ty: to.y - sy * from.y };
};
const css = ({ sx, sy, tx, ty }) =>
	`translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

// Details are drawn as in the turning pose and moved onto their place in the
// other two. Missing from a pose, a detail folds to nothing at that pose's
// edge where the face it sits on disappears: the front's left edge (the side
// face opens there), the side's right edge (the front face closes there).
const TURN_DETAILS = DETAILS.map(({ name, paint, fade }) => {
	const d = pathById(TURNING, `turning-${name}`);
	const mid = bbox(d);
	const front = pathById(FRONT, `front-${name}`, true);
	const side = pathById(SIDE, `side-${name}`, true);
	const toFront = fit(mid, front ? bbox(front) : { ...mid, x: frontBox.x, w: 0 });
	const toSide = fit(mid, side ? bbox(side) : { ...mid, x: sideBox.x + sideBox.w, w: 0 });
	return { name, paint, fade, d, toFront, toSide };
});

const ph = morph(PH_FROM, piece('ink settle ph'));
const l = morph(L_FROM, piece('ink settle l'));
const SIDE_SLIT = TURN_DETAILS.find((x) => x.name === 'slit');

write(
	'src/lib/wordmark-intro.ts',
	`// Generated by scripts/wordmark-intro.js from design/opening/: edit the
// drawings there and rerun. The landing page's opening (Wordmark.svelte).

/** Pieces of the machine in their three poses: front, turning, side. */
export const TURN_PIECES: { front: string; turning: string; side: string; dim: boolean }[] = ${JSON.stringify(
		TURN_PIECES.map((p) => ({ front: p.front, turning: p.turning, side: p.side, dim: p.dim })),
		null,
		'\t'
	)};

/**
 * Details riding along, drawn as in the turning pose; \`front\` and \`side\` are
 * CSS transforms (from the view box's origin) onto their place in those poses.
 */
export const TURN_DETAILS: {
	name: string;
	paint: string;
	fade?: 'in' | 'out';
	d: string;
	front: string;
	side: string;
}[] = ${JSON.stringify(
		TURN_DETAILS.map((x) => ({
			name: x.name,
			paint: x.paint,
			fade: x.fade,
			d: x.d,
			front: css(x.toFront),
			side: css(x.toSide)
		})),
		null,
		'\t'
	)};

export const PH_FROM = '${ph.from}';
export const PH_TO = '${ph.to}';
export const L_FROM = '${l.from}';
export const L_TO = '${l.to}';
`
);
console.log('Wrote src/lib/wordmark-intro.ts');

// --- Key frames -----------------------------------------------------------
// Still images of the sequence, dark theme. Approximate: the exact timing and
// easing are in Wordmark.svelte.

const INK = '#F6E7D2';
const CREMA = '#E9B97A';
const PAGE = '#17100C';
const SHADE = '#DBCDBA'; // color-mix(in oklab, ink 85%, page), near enough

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
const lerpFit = (m, t) => ({
	sx: 1 + (m.sx - 1) * t,
	sy: 1 + (m.sy - 1) * t,
	tx: m.tx * t,
	ty: m.ty * t
});
const svgMatrix = ({ sx, sy, tx, ty }) => `matrix(${sx} 0 0 ${sy} ${tx} ${ty})`;
const path = (d, fill, extra = '', rule = 'evenodd') =>
	`<path fill="${fill}" fill-rule="${rule}" ${extra}d="${d}"/>`;
const PAINT = { hole: PAGE, crema: CREMA, shade: SHADE };
/** `a` mixed toward `b` by `t`. */
const mixHex = (a, b, t) =>
	'#' +
	[1, 3, 5]
		.map((i) => {
			const [x, y] = [parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16)];
			return Math.round(x + (y - x) * t)
				.toString(16)
				.padStart(2, '0');
		})
		.join('');

/** The machine at turn `t`: 0 front, 0.5 turning, 1 side. */
function turn(t, { slit = true } = {}) {
	const pieces = TURN_PIECES.map((p) =>
		path(
			t <= 0.5 ? between(p.front, p.turning, t * 2) : between(p.turning, p.side, t * 2 - 1),
			p.dim ? mixHex(INK, SHADE, 0.9 * t * t) : INK
		)
	).join('');
	const details = TURN_DETAILS.filter((x) => slit || x.name !== 'slit')
		.map((x) => {
			const m = t <= 0.5 ? lerpFit(x.toFront, 1 - t * 2) : lerpFit(x.toSide, t * 2 - 1);
			const opacity = x.fade === 'out' ? 1 - t : x.fade === 'in' ? 0.9 * t * t : 1;
			return `<g transform="${svgMatrix(m)}" opacity="${opacity}">${path(x.d, PAINT[x.paint], '', 'nonzero')}</g>`;
		})
		.join('');
	// The I and spout bar fade in over the last part of the turn.
	const head = t > 0.8 ? `<g opacity="${(t - 0.8) / 0.2}">${path(MACHINE, INK)}</g>` : '';
	return pieces + head + details;
}
const side = (phD, lD, { slit = true } = {}) =>
	path(phD, INK) +
	path(lD, INK) +
	path(MACHINE, INK) +
	(slit ? `<g transform="${svgMatrix(SIDE_SLIT.toSide)}">${path(SIDE_SLIT.d, PAGE)}</g>` : '');
const cup = (dx = 0, opacity = 1) =>
	`<g opacity="${opacity}" transform="translate(${dx} 0)">${path(piece('ink cup'), INK)}</g>`;
const streams = (clip = '') =>
	path(piece('crema stream'), CREMA, clip) + path(piece('crema stream right'), CREMA, clip);
const coffee = path(piece('crema coffee'), CREMA);
/** S or T popping out from the centre: offset, tilted, scaled from its base. */
const sliding = (cls, base, dx, tilt, opacity = 1, scale = 1) =>
	`<g opacity="${opacity}" transform="translate(${dx} 0) rotate(${tilt} ${base[0]} ${base[1]}) translate(${base[0]} ${base[1]}) scale(${scale}) translate(${-base[0]} ${-base[1]})">${path(piece(cls), INK)}</g>`;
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
	['01-front', 'the machine, from the front', turn(0)],
	['02-turn-early', 'turning, a quarter of the way', turn(0.25)],
	['03-turning', 'turning, halfway (the turning drawing)', turn(0.5)],
	['04-turn-late', 'turning, three quarters of the way', turn(0.75)],
	['05-side', 'the plain machine, from the side', side(PH_FROM, L_FROM)],
	['06-cup', 'the cup slides in under the brew head', side(PH_FROM, L_FROM) + cup(60, 0.6)],
	[
		'07-pour',
		'the streams pour',
		side(PH_FROM, L_FROM) + cup() + streams('clip-path="url(#half)" ')
	],
	[
		'08-impact',
		'impact: the machine bends into the letters, a few drops, S and T pop out',
		side(between(ph.from, ph.to, 0.5), between(l.from, l.to, 0.5), { slit: false }) +
			cup() +
			streams() +
			coffee +
			drops(0.5) +
			sliding('ink pop s', S_BASE, 70, -9, 0.6, 0.75) +
			sliding('ink pop t', T_BASE, -70, 9, 0.6, 0.75)
	],
	[
		'09-settle',
		'S and T pop out past their place, about to settle back',
		letters +
			cup() +
			streams() +
			coffee +
			sliding('ink pop s', S_BASE, -14, 4, 1, 1.03) +
			sliding('ink pop t', T_BASE, 14, -4, 1, 1.03)
	],
	[
		'10-final',
		'the wordmark',
		letters +
			cup() +
			streams() +
			coffee +
			path(piece('ink pop s'), INK) +
			path(piece('ink pop t'), INK)
	]
];

const framesDir = new URL('design/opening/frames/', root);
mkdirSync(framesDir, { recursive: true });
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
