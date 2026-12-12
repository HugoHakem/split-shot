import type { Balance } from './coffee.svelte.js';
import type { Database, Tables } from './database.types.js';
import { clearOnSwitch, group } from './group.svelte.js';
import { supabase } from './supabase.js';

export type PotStatus = Database['public']['Functions']['get_pot_status']['Returns'][number];
export type Entry = Tables<'entries'> & { entry_shares: { participant_id: string }[] };

/** The pot: its cash, everyone's balance and the recent top-ups and pay-backs. */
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
		return this.payments.filter((e) => e.status === 'confirmed' && !e.reversed_at);
	}

	get myPending(): Entry[] {
		return this.pending.filter((e) => e.paid_by === group.me?.id);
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
		const [status, balances, topUps] = await Promise.all([
			supabase.rpc('get_pot_status'),
			supabase.rpc('get_balances'),
			supabase
				.from('entries')
				.select('*, entry_shares(participant_id)')
				.in('kind', ['top_up', 'refund'])
				.order('created_at', { ascending: false })
				.limit(50)
		]);
		if (status.error || balances.error || topUps.error) {
			const failed = status.error ?? balances.error ?? topUps.error;
			if (group.lost(failed)) return this.clear();
			throw failed ?? new Error('Could not load.');
		}
		this.status = status.data[0] ?? null;
		this.balances = balances.data;
		this.payments = topUps.data;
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
