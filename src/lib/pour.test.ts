import { describe, expect, it } from 'vitest';
import { indexAt, ribbon, streamPath } from './pour.js';

describe('streamPath', () => {
	const cup = { x: 215, y: 340 };
	const stream = streamPath(cup, { width: 100, reach: 215, seed: 0.3 });
	const last = stream.points.at(-1)!;

	it('ends in the cup', () => {
		expect(last).toEqual(cup);
	});

	it('comes in from beyond the top-left corner', () => {
		expect(stream.points[0].x).toBeLessThan(0);
		expect(stream.points[0].y).toBeLessThan(0);
	});

	it('sweeps wide but stays on a 430 px wide screen once it has come in', () => {
		const onScreen = stream.points.filter((p) => p.y > 0);
		for (const p of onScreen) {
			expect(p.x).toBeGreaterThan(-20);
			expect(p.x).toBeLessThan(450);
		}
		expect(Math.max(...onScreen.map((p) => p.x))).toBeGreaterThan(380); // reaches far right
	});

	it('is thick where it comes in and a drip in the cup', () => {
		expect(stream.widths[0]).toBe(100);
		expect(stream.widths.at(-1)!).toBeLessThan(4);
		const under = stream.points.findIndex((p) => p.y > 340 + 100);
		expect(stream.widths[under]).toBeLessThan(70); // narrower by the time it is round the cup
	});

	it('is nudged differently with another seed', () => {
		const other = streamPath(cup, { width: 100, reach: 215, seed: 0.8 });
		expect(other.points[40]).not.toEqual(stream.points[40]);
	});

	it('pieces cover the whole length in order, over then under', () => {
		expect(stream.pieces[0].from).toBe(0);
		expect(stream.pieces.at(-1)!.to).toBe(1);
		for (let i = 1; i < stream.pieces.length; i++) {
			expect(stream.pieces[i].from).toBe(stream.pieces[i - 1].to);
			expect(stream.pieces[i].under || !stream.pieces[i - 1].under).toBe(true);
		}
		expect(stream.split).toBeGreaterThan(0);
		expect(stream.split).toBeLessThan(stream.points.length - 1);
	});

	it('draws a closed outline, whole or in part', () => {
		for (const d of [ribbon(stream, 0.5, 0.2, 1), ribbon(stream, 1, 0, 0, stream.split)]) {
			expect(d.startsWith('M ')).toBe(true);
			expect(d.endsWith('Z')).toBe(true);
		}
	});
});

describe('indexAt', () => {
	const stream = streamPath({ x: 215, y: 340 }, { width: 100, reach: 215 });

	it('finds the point at a share of the length', () => {
		expect(indexAt(stream, 0)).toBe(0);
		expect(indexAt(stream, 1)).toBe(stream.points.length - 1);
		const mid = indexAt(stream, 0.5);
		expect(stream.distance[mid]).toBeGreaterThanOrEqual(stream.length / 2);
		expect(stream.distance[mid - 1]).toBeLessThan(stream.length / 2);
	});

	it('draws nothing for an empty stretch, and rounds the ends it is asked to', () => {
		expect(ribbon(stream, 1, 0, 0, 10, 10)).toBe('');
		const cut = ribbon(stream, 1, 0, 0, 10, 60);
		const rounded = ribbon(stream, 1, 0, 0, 10, 60, [true, true]);
		expect(rounded).not.toBe(cut);
	});
});
