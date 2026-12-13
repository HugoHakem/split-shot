import { describe, expect, it } from 'vitest';
import { squirclePath } from './squircle.js';

/** Absolute points the path passes through (start, and the end of each command). */
function corners(d: string) {
	const tokens = d.split(' ');
	let x = 0;
	let y = 0;
	const points: [number, number][] = [];
	for (let i = 0; i < tokens.length;) {
		const cmd = tokens[i++];
		const nums = (k: number) => tokens.slice(i, (i += k)).map(Number);
		if (cmd === 'M' || cmd === 'L') [x, y] = nums(2);
		else if (cmd === 'H') [x] = nums(1);
		else if (cmd === 'V') [y] = nums(1);
		else if (cmd === 'c') {
			const v = nums(6);
			x += v[4];
			y += v[5];
		} else if (cmd === 'a') {
			const v = nums(7);
			x += v[5];
			y += v[6];
		} else continue;
		points.push([Math.round(x * 10) / 10 || 0, Math.round(y * 10) / 10 || 0]);
	}
	return points;
}

describe('squirclePath', () => {
	it('closes the shape and touches every edge of the box', () => {
		const pts = corners(squirclePath(300, 120, 28));
		expect(pts[0]).toEqual([255.2, 0]);
		expect(pts.at(-1)).toEqual([44.8, 0]); // back on the top edge; Z closes it
		expect(squirclePath(300, 120, 28).endsWith('Z')).toBe(true);
		const xs = pts.map((p) => p[0]);
		const ys = pts.map((p) => p[1]);
		expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([
			0, 300, 0, 120
		]);
	});

	it('shrinks the corners on a small box instead of overlapping', () => {
		const pts = corners(squirclePath(40, 30, 28));
		for (const [x, y] of pts) {
			expect(x).toBeGreaterThanOrEqual(0);
			expect(x).toBeLessThanOrEqual(40);
			expect(y).toBeGreaterThanOrEqual(0);
			expect(y).toBeLessThanOrEqual(30);
		}
	});
});
