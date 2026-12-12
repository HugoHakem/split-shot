import { describe, expect, it } from 'vitest';
import { ARTS, deal, toBox, type Rotation } from './art.js';
import { MILK, milkLanding, milkPath } from './milk.js';

describe.each(ARTS)('$name', (art) => {
	it('has distinct part ids', () => {
		const ids = art.parts.map((p) => p.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('paints every part with one of its gradients or a colour', () => {
		for (const { paint } of [...art.parts, art.stem])
			expect(paint.startsWith('#') || paint in art.paints).toBe(true);
	});

	it('is poured inside the cup', () => {
		const points = [...art.parts.map((p) => p.centre), ...art.pull].map((p) => toBox(art, p));
		for (const { x, y } of points) expect(Math.hypot(x - 84, y - 84)).toBeLessThan(84);
	});

	it('pours in time, and lifts off where the pull-through ends', () => {
		const path = milkPath(art);
		const times = path.map(([t]) => t);
		expect(times).toEqual([...times].sort((a, b) => a - b));
		expect(milkLanding(path, MILK.end)).toEqual(toBox(art, art.pull[1]));
	});
});

describe('deal', () => {
	it('pours every art once per round, never the same twice in a row', () => {
		for (let seed = 1; seed <= 50; seed++) {
			let x = seed;
			const random = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
			let rotation: Rotation = { queue: [] };
			const poured: string[] = [];
			for (let i = 0; i < ARTS.length * 4; i++) {
				rotation = deal(rotation, random);
				poured.push(rotation.last!);
			}
			for (let i = 0; i < poured.length; i += ARTS.length)
				expect(new Set(poured.slice(i, i + ARTS.length)).size).toBe(ARTS.length);
			for (let i = 1; i < poured.length; i++) expect(poured[i]).not.toBe(poured[i - 1]);
		}
	});

	it('starts a new round when a saved one names arts that are gone', () => {
		const rotation = deal({ last: 'leaf', queue: ['tulip'] });
		expect(rotation.last).not.toBe('leaf');
		expect(rotation.queue).toHaveLength(ARTS.length - 1);
	});
});
