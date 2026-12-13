/**
 * Squircle corners for browsers without CSS `corner-shape` (Safari, Firefox).
 *
 * Chromium draws `.squircle-lg` and `.squircle-box` natively (see layout.css).
 * Elsewhere this clips those boxes to a smoothed-corner path (Figma's "corner
 * smoothing", the iOS look) and redraws a 1 px border with an SVG outline,
 * since a clip-path would cut the CSS border. Only plain boxes get this:
 * fields and buttons use `.squircle`, which keeps rounded corners there, so
 * their focus rings are never clipped.
 */

/** Corner radius (px) per class, with Figma-style smoothing of 60%. */
const RADII: Record<string, number> = { 'squircle-lg': 28, 'squircle-box': 18 };
const SMOOTHING = 0.6;
const SELECTOR = Object.keys(RADII)
	.map((c) => `.${c}`)
	.join(',');

const rad = (deg: number) => (deg * Math.PI) / 180;
const n = (x: number) => Math.round(x * 100) / 100;

/** An SVG path for a w×h box with smoothed corners of radius r. */
export function squirclePath(w: number, h: number, r: number, smoothing = SMOOTHING): string {
	const budget = Math.min(w, h) / 2;
	const R = Math.min(r, budget);
	if (R <= 0) return `M 0 0 H ${n(w)} V ${n(h)} H 0 Z`;
	const s = Math.min(smoothing, budget / R - 1);
	const p = Math.min((1 + s) * R, budget);

	const arcMeasure = 90 * (1 - s);
	const arc = Math.sin(rad(arcMeasure / 2)) * R * Math.SQRT2;
	const alpha = (90 - arcMeasure) / 2;
	const p3ToP4 = R * Math.tan(rad(alpha / 2));
	const beta = 45 * s;
	const c = p3ToP4 * Math.cos(rad(beta));
	const d = c * Math.tan(rad(beta));
	const b = (p - arc - c - d) / 3;
	const a = 2 * b;
	const [A, AB, ABC] = [a, a + b, a + b + c].map(n);
	const [C, D, BC, ARC] = [c, d, b + c, arc].map(n);
	const corner = (sx: number, sy: number, swap: boolean) => {
		// The top-right corner, mirrored or turned for the other three.
		const pt = (x: number, y: number) => (swap ? `${sx * y} ${sy * x}` : `${sx * x} ${sy * y}`);
		return (
			`c ${pt(A, 0)} ${pt(AB, 0)} ${pt(ABC, D)} ` +
			`a ${n(R)} ${n(R)} 0 0 1 ${pt(ARC, ARC)} ` +
			`c ${pt(D, C)} ${pt(D, BC)} ${pt(D, ABC)}`
		);
	};
	return [
		`M ${n(w - p)} 0`,
		corner(1, 1, false),
		`L ${n(w)} ${n(h - p)}`,
		corner(-1, 1, true),
		`L ${n(p)} ${n(h)}`,
		corner(-1, -1, false),
		`L 0 ${n(p)}`,
		corner(1, -1, true),
		'Z'
	].join(' ');
}

const SVG = 'http://www.w3.org/2000/svg';

function draw(el: HTMLElement, w: number, h: number) {
	const cls = Object.keys(RADII).find((c) => el.classList.contains(c));
	if (!cls || w === 0 || h === 0) return;
	// A box set inside another can ask for a tighter radius, so their edges run parallel.
	const d = squirclePath(w, h, Number(el.dataset.squircleRadius) || RADII[cls]);
	el.style.clipPath = `path('${d}')`;

	let outline = el.querySelector<SVGSVGElement>(':scope > svg[data-squircle]');
	if (parseFloat(getComputedStyle(el).borderTopWidth) > 0 || outline) {
		if (!outline) {
			outline = document.createElementNS(SVG, 'svg');
			outline.dataset.squircle = '';
			outline.setAttribute('aria-hidden', 'true');
			outline.append(document.createElementNS(SVG, 'path'));
			el.append(outline);
			el.classList.add('squircle-outlined');
		}
		outline.setAttribute('viewBox', `0 0 ${w} ${h}`);
		outline.firstElementChild?.setAttribute('d', d);
	}
}

/** Starts the fallback; does nothing where `corner-shape` is supported. */
export function startSquircleFallback(): () => void {
	if (typeof CSS === 'undefined' || CSS.supports('corner-shape', 'squircle')) return () => {};

	const seen = new WeakSet<Element>();
	const resize = new ResizeObserver((entries) => {
		for (const entry of entries) {
			const el = entry.target as HTMLElement;
			if (!el.isConnected) {
				resize.unobserve(el);
				seen.delete(el);
				continue;
			}
			const box = entry.borderBoxSize[0];
			draw(el, box.inlineSize, box.blockSize);
		}
	});
	const scan = (root: ParentNode) => {
		const found = root instanceof Element && root.matches(SELECTOR) ? [root] : [];
		for (const el of [...found, ...root.querySelectorAll(SELECTOR)]) {
			if (seen.has(el)) continue;
			seen.add(el);
			resize.observe(el);
		}
	};
	const mutations = new MutationObserver((records) => {
		for (const record of records) {
			for (const node of record.addedNodes) if (node instanceof Element) scan(node);
		}
	});

	document.documentElement.classList.add('squircle-fallback');
	scan(document.body);
	mutations.observe(document.body, { childList: true, subtree: true });
	return () => {
		mutations.disconnect();
		resize.disconnect();
	};
}
