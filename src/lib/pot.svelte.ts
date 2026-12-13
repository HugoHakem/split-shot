import type { Balance } from './coffee.svelte.js';
import type { Database, Tables } from './database.types.js';
import { clearOnSwitch, group } from './group.svelte.js';
import { settle, type Transfer } from './settle.js';
import { supabase } from './supabase.js';

export type PotStatus = Database['public']['Functions']['get_pot_status']['Returns'][number];
export type Entry = Tables<'entries'> & { entry_shares: { participant_id: string }[] };

/** Who a payment (or pay-back) is for. */
export function paymentTo(entry: Entry): string {
	return entry.entry_shares[0]?.participant_id ?? '';
}

/**
 * The group's money: the pot (its cash, top-ups, pay-backs) or, in a group
 * without one, the payments members make each other; and everyone's balance.
 */
class PotState {
	status = $state<PotStatus | null>(null);
	balances = $state<Balance[]>([]);
	payments = $state<Entry[]>([]);
	loaded = $state(false);

	get pending(): Entry[] {
		return this.payments.filter((e) => e.kind === 'top_up' && e.status === 'pending');
	}

	/** Confirmed top-ups and pay-backs, newest first: the treasurer can reverse one recorded by mistake. */
	get settled(): Entry[] {
		return this.payments.filter(
			(e) => e.kind !== 'payment' && e.status === 'confirmed' && !e.reversed_at
		);
	}

	get myPending(): Entry[] {
		return this.pending.filter((e) => e.paid_by === group.me?.id);
	}

	/** Pay-backs from the pot, waiting for whoever they're for to confirm. */
	get payBacks(): Entry[] {
		return this.payments.filter((e) => e.kind === 'refund' && e.status === 'pending');
	}

	get payBacksToMe(): Entry[] {
		return this.payBacks.filter((e) => paymentTo(e) === group.me?.id);
	}

	/**
	 * The pay-backs that empty the pot, to retire it: the fewest payments that
	 * square everyone on finished bags, keeping only the pot's own (it pays out
	 * exactly what it holds; whoever owes then settles up with the others).
	 * Pay-backs waiting count as on their way. Only meaningful once no bag
	 * bought from the pot is open (that one's cost isn't shared out yet).
	 */
	get giveBack(): Transfer[] {
		const potId = this.balances.find((b) => b.kind === 'pot')?.participant_id;
		if (!potId) return [];
		const cents: Record<string, number> = {};
		for (const b of this.balances) cents[b.participant_id] = Number(b.settled_cents);
		for (const e of this.payBacks) {
			cents[potId] += e.amount_cents;
			cents[paymentTo(e)] = (cents[paymentTo(e)] ?? 0) - e.amount_cents;
		}
		return settle(Object.entries(cents).map(([id, c]) => ({ id, cents: c }))).filter(
			(t) => t.from === potId
		);
	}

	// ── Without a pot ──

	/** Payments waiting for whoever they're for to confirm. */
	get waiting(): Entry[] {
		return this.payments.filter((e) => e.kind === 'payment' && e.status === 'pending');
	}

	/**
	 * Without a pot, where the caller stands (cents; positive: owed to them): their
	 * balance on finished bags, counting payments already on their way. What the
	 * Balance page shows, and the Cup's chip. Null until loaded.
	 */
	get myPosition(): number | null {
		const me = group.me?.id;
		const mine = this.balances.find((b) => b.participant_id === me);
		if (!this.loaded || !mine) return null;
		const sum = (list: Entry[]) => list.reduce((n, e) => n + e.amount_cents, 0);
		return (
			Number(mine.settled_cents) +
			sum(this.waiting.filter((e) => e.paid_by === me)) -
			sum(this.waiting.filter((e) => paymentTo(e) === me))
		);
	}

	/** Confirmed payments to the caller: they can reverse one recorded by mistake. */
	get receivedByMe(): Entry[] {
		return this.payments.filter(
			(e) =>
				e.kind === 'payment' &&
				e.status === 'confirmed' &&
				!e.reversed_at &&
				paymentTo(e) === group.me?.id
		);
	}

	/**
	 * The fewest payments that square everyone, from finished bags only (an open
	 * bag's cost is still an estimate), counting waiting payments as on their way.
	 */
	get suggestions(): Transfer[] {
		const cents: Record<string, number> = {};
		for (const b of this.balances) cents[b.participant_id] = Number(b.settled_cents);
		for (const e of this.waiting) {
			cents[e.paid_by] = (cents[e.paid_by] ?? 0) + e.amount_cents;
			cents[paymentTo(e)] = (cents[paymentTo(e)] ?? 0) - e.amount_cents;
		}
		return settle(Object.entries(cents).map(([id, c]) => ({ id, cents: c })));
	}

	/** Active members with their balance, most owed first. */
	get members(): Balance[] {
		return this.balances
			.filter((b) => b.kind === 'member' && b.active)
			.sort((a, b) => a.credit_cents - b.credit_cents);
	}

	/** People who left with money still owed either way. */
	get leavers(): Balance[] {
		return this.balances.filter((b) => b.kind === 'member' && !b.active && b.balance_cents !== 0);
	}

	async load(): Promise<void> {
		const [status, balances, money] = await Promise.all([
			supabase.rpc('get_pot_status'),
			supabase.rpc('get_balances'),
			supabase
				.from('entries')
				.select('*, entry_shares(participant_id)')
				.in('kind', ['top_up', 'refund', 'payment'])
				.order('created_at', { ascending: false })
				.limit(80)
		]);
		if (status.error || balances.error || money.error) {
			const failed = status.error ?? balances.error ?? money.error;
			if (group.lost(failed)) return this.clear();
			throw failed ?? new Error('Could not load.');
		}
		this.status = status.data[0] ?? null;
		this.balances = balances.data;
		this.payments = money.data;
		this.loaded = true;
	}

	clear(): void {
		this.status = null;
		this.balances = [];
		this.payments = [];
		this.loaded = false;
	}
}

export const pot = new PotState();
clearOnSwitch(() => pot.clear());
