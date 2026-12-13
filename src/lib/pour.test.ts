import { describe, expect, it } from 'vitest';
import { indexAt, ribbon, streamPath } from './pour.js';

describe('streamPath', () => {
	const cup = { x: 215, y: 520 };
	const stream = streamPath({ x: -40, y: -60 }, cup, { width: 100, reach: 215, seed: 0.3 });
	const last = stream.points.at(-1)!;

	it('ends in the cup', () => {
		expect(Math.round(last.x)).toBe(cup.x);
		expect(Math.round(last.y)).toBe(cup.y);
	});

	it('sweeps wide but stays on a 430 px wide screen once it has come in', () => {
		const onScreen = stream.points.filter((p) => p.y > 0);
		for (const p of onScreen) {
			expect(p.x).toBeGreaterThan(-60);
			expect(p.x).toBeLessThan(430 + 20);
		}
		expect(Math.max(...onScreen.map((p) => p.x))).toBeGreaterThan(330); // reaches far right
	});

	it('is thick where it comes in and thin in the cup', () => {
		expect(stream.widths[0]).toBe(100);
		expect(stream.widths.at(-1)!).toBeLessThan(15);
	});

	it('meanders differently with another seed', () => {
		const other = streamPath({ x: -40, y: -60 }, cup, { width: 100, reach: 215, seed: 0.8 });
		expect(other.points[40]).not.toEqual(stream.points[40]);
	});
});

describe('indexAt and ribbon', () => {
	const stream = streamPath({ x: -40, y: -60 }, { x: 215, y: 520 }, { width: 100, reach: 215 });

	it('finds the point at a share of the length', () => {
		expect(indexAt(stream, 0)).toBe(0);
		expect(indexAt(stream, 1)).toBe(stream.points.length - 1);
		const mid = indexAt(stream, 0.5);
		expect(stream.distance[mid]).toBeGreaterThanOrEqual(stream.length / 2);
		expect(stream.distance[mid - 1]).toBeLessThan(stream.length / 2);
	});

	it('draws a closed outline, nothing for an empty stretch, and rounds ends on request', () => {
		const d = ribbon(stream, 0.5, 0.2, 1);
		expect(d.startsWith('M ')).toBe(true);
		expect(d.endsWith('Z')).toBe(true);
		expect(ribbon(stream, 1, 0, 0, 10, 10)).toBe('');
		expect(ribbon(stream, 1, 0, 0, 10, 60, [true, true])).not.toBe(ribbon(stream, 1, 0, 0, 10, 60));
	});
});
