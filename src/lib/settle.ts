/**
 * Settling up without a pot: the fewest payments that square everyone, from
 * each person's net position (owed money if positive, owing if negative), as
 * Splitwise's "simplify debts" does. Not purchase by purchase: one person may
 * pay another for someone else's bag, and every amount still comes out exact.
 *
 * The fewest payments for n people is n minus the largest number of groups
 * that each add up to zero (each group settles within itself in one payment
 * fewer than its size). Found exactly for up to 16 people with a non-zero
 * position (a lab, well within a millisecond); beyond that, the largest debt
 * is paid to the largest credit until all are square (at most n − 1 payments).
 */

export interface Position {
	id: string;
	/** Positive: owed this much; negative: owes it. Cents. */
	cents: number;
}

export interface Transfer {
	from: string;
	to: string;
	cents: number;
}

/** Up to this many people with a non-zero position, the fewest payments are found exactly. */
const EXACT = 16;

/** Pay the largest debt to the largest credit, until everyone is square. */
function pairUp(people: Position[]): Transfer[] {
	const owed = people.filter((p) => p.cents > 0).map((p) => ({ ...p }));
	const owing = people.filter((p) => p.cents < 0).map((p) => ({ ...p, cents: -p.cents }));
	const transfers: Transfer[] = [];
	const byAmount = (a: Position, b: Position) => b.cents - a.cents || a.id.localeCompare(b.id);
	while (owed.length && owing.length) {
		owed.sort(byAmount);
		owing.sort(byAmount);
		const [to, from] = [owed[0], owing[0]];
		const cents = Math.min(to.cents, from.cents);
		transfers.push({ from: from.id, to: to.id, cents });
		to.cents -= cents;
		from.cents -= cents;
		if (to.cents === 0) owed.shift();
		if (from.cents === 0) owing.shift();
	}
	return transfers;
}

/** The fewest payments that bring every position to zero. Positions must add up to zero. */
export function settle(positions: Position[]): Transfer[] {
	const people = positions.filter((p) => p.cents !== 0).sort((a, b) => a.id.localeCompare(b.id));
	const n = people.length;
	if (n > EXACT) return pairUp(people);

	// sum[mask]: the total of the people in mask; best[mask]: the most zero-sum
	// groups mask can be split into (when it adds up to zero itself).
	const size = 1 << n;
	const sum = new Int32Array(size);
	const best = new Int8Array(size);
	for (let mask = 1; mask < size; mask++) {
		const low = mask & -mask;
		sum[mask] = sum[mask ^ low] + people[31 - Math.clz32(low)].cents;
		let most = 0;
		for (let rest = mask; rest; rest &= rest - 1) {
			const bit = rest & -rest;
			most = Math.max(most, best[mask ^ bit]);
		}
		best[mask] = most + (sum[mask] === 0 ? 1 : 0);
	}

	// Walk back from everyone, one person at a time along a best path; the order
	// it gives, cut wherever the running total is back at zero, is the groups.
	const order: number[] = [];
	for (let mask = size - 1; mask;) {
		const target = best[mask] - (sum[mask] === 0 ? 1 : 0);
		let pick = mask & -mask;
		for (let rest = mask; rest; rest &= rest - 1) {
			const bit = rest & -rest;
			if (best[mask ^ bit] === target) {
				pick = bit;
				break;
			}
		}
		order.push(31 - Math.clz32(pick));
		mask ^= pick;
	}
	order.reverse();

	const transfers: Transfer[] = [];
	let groupOf: Position[] = [];
	let running = 0;
	for (const i of order) {
		groupOf.push(people[i]);
		running += people[i].cents;
		if (running === 0) {
			transfers.push(...pairUp(groupOf));
			groupOf = [];
		}
	}
	return transfers;
}
