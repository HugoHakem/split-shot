import { describe, expect, it } from 'vitest';
import { ribbon, streamPath, visiblePart } from './pour.js';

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

	it('pieces cover the whole length in order', () => {
		expect(stream.pieces[0].from).toBe(0);
		expect(stream.pieces.at(-1)!.to).toBe(1);
		for (let i = 1; i < stream.pieces.length; i++) {
			expect(stream.pieces[i].from).toBe(stream.pieces[i - 1].to);
		}
	});

	it('draws a closed outline', () => {
		const d = ribbon(stream, 0.5, 0.2, 1);
		expect(d.startsWith('M ')).toBe(true);
		expect(d.endsWith('Z')).toBe(true);
	});
});

describe('visiblePart', () => {
	const piece = { from: 0.5, to: 1 };

	it('hides a piece the stream has not reached or has left', () => {
		expect(visiblePart(piece, 0, 0.4)).toBeNull();
		expect(visiblePart(piece, 1, 1)).toBeNull();
	});

	it('shows the part between tail and head', () => {
		expect(visiblePart(piece, 0, 0.75)).toEqual({ dasharray: '0.5 3', dashoffset: -0 });
		expect(visiblePart(piece, 0.75, 1)).toEqual({ dasharray: '0.5 3', dashoffset: -0.5 });
	});
});
