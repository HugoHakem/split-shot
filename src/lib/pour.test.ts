import { describe, expect, it } from 'vitest';
import { pourPath, visiblePart } from './pour.js';

describe('pourPath', () => {
	const pour = pourPath({ x: -20, y: -20 }, { x: 200, y: 500 }, 30);

	it('starts at the corner and ends in the cup', () => {
		const first = pour.pieces[0].d.split(' ').slice(1, 3).map(Number);
		const last = pour.pieces.at(-1)!.d.split(' ').slice(-2).map(Number);
		expect(first).toEqual([-20, -20]);
		expect(last).toEqual([200, 500]);
	});

	it('gets thinner as it sinks into the cup', () => {
		const widths = pour.pieces.map((p) => p.width);
		expect(widths[0]).toBe(30);
		for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeLessThan(widths[i - 1]);
	});

	it('pieces cover the whole length in order', () => {
		expect(pour.pieces[0].from).toBe(0);
		expect(pour.pieces.at(-1)!.to).toBe(1);
		for (let i = 1; i < pour.pieces.length; i++) {
			expect(pour.pieces[i].from).toBe(pour.pieces[i - 1].to);
		}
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
