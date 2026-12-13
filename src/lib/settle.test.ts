import { describe, expect, it } from 'vitest';
import { settle, type Position, type Transfer } from './settle.js';

/** Everyone's position once the transfers are made: all should be zero. */
function after(positions: Position[], transfers: Transfer[]): Record<string, number> {
	const left: Record<string, number> = Object.fromEntries(positions.map((p) => [p.id, p.cents]));
	for (const t of transfers) {
		expect(t.cents).toBeGreaterThan(0);
		left[t.from] += t.cents;
		left[t.to] -= t.cents;
	}
	return left;
}
const square = (positions: Position[], transfers: Transfer[]) =>
	expect(Object.values(after(positions, transfers)).every((c) => c === 0)).toBe(true);

describe('settle', () => {
	it('has nothing to do when everyone is square', () => {
		expect(settle([])).toEqual([]);
		expect(settle([{ id: 'ana', cents: 0 }])).toEqual([]);
	});

	it('pays the one owed', () => {
		expect(
			settle([
				{ id: 'ana', cents: 600 },
				{ id: 'dan', cents: -600 }
			])
		).toEqual([{ from: 'dan', to: 'ana', cents: 600 }]);
	});

	it('nets everything first: one payment, whoever bought what', () => {
		// Dan owes 6 overall; Ana and Ben are owed 3 each.
		const positions = [
			{ id: 'ana', cents: 300 },
			{ id: 'ben', cents: 300 },
			{ id: 'dan', cents: -600 }
		];
		const transfers = settle(positions);
		expect(transfers).toHaveLength(2);
		square(positions, transfers);
	});

	it('finds the fewest payments where simple pairing would need more', () => {
		// Pairing the largest each time takes 4 payments; 3 is the fewest
		// ({ana, eve} square each other, and {ben, cat, dan}).
		const positions = [
			{ id: 'ana', cents: 400 },
			{ id: 'ben', cents: 300 },
			{ id: 'cat', cents: 200 },
			{ id: 'dan', cents: -500 },
			{ id: 'eve', cents: -400 }
		];
		const transfers = settle(positions);
		expect(transfers).toHaveLength(3);
		square(positions, transfers);
	});

	it('is the same whatever order the positions come in', () => {
		const positions = [
			{ id: 'ana', cents: 250 },
			{ id: 'ben', cents: -100 },
			{ id: 'cat', cents: -150 }
		];
		expect(settle([...positions].reverse())).toEqual(settle(positions));
	});

	it('squares a big group in at most one payment fewer than its size', () => {
		const positions: Position[] = Array.from({ length: 24 }, (_, i) => ({
			id: `p${String(i).padStart(2, '0')}`,
			cents: ((i * 7919) % 900) - 450
		}));
		const total = positions.reduce((n, p) => n + p.cents, 0);
		positions.push({ id: 'last', cents: -total });
		const transfers = settle(positions);
		expect(transfers.length).toBeLessThanOrEqual(positions.filter((p) => p.cents).length - 1);
		square(positions, transfers);
	});
});
