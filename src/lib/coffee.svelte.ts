import type { Database } from './database.types.js';
import { group } from './group.svelte.js';
import { supabase } from './supabase.js';

type Fn = Database['public']['Functions'];
export type Bag = Fn['get_bags']['Returns'][number];
export type Shot = Fn['get_my_day']['Returns'][number];
export type Balance = Fn['get_balances']['Returns'][number];

/** Bags, your shots today and your balance: what the Cup and Bags screens show. */
class CoffeeState {
	bags = $state<Bag[]>([]);
	today = $state<Shot[]>([]);
	balance = $state<Balance | null>(null);
	loaded = $state(false);

	/** The bag new shots are logged from (the most recently opened one, as in the database). */
	get openBag(): Bag | null {
		return this.bags.find((b) => !b.finished_at) ?? null;
	}

	get openBags(): Bag[] {
		return this.bags.filter((b) => !b.finished_at);
	}

	get finishedBags(): Bag[] {
		return this.bags.filter((b) => b.finished_at);
	}

	async load(): Promise<void> {
		const [bags, today, balances] = await Promise.all([
			supabase.rpc('get_bags'),
			supabase.rpc('get_my_day'),
			supabase.rpc('get_balances')
		]);
		if (bags.error) throw bags.error;
		if (today.error) throw today.error;
		if (balances.error) throw balances.error;
		this.bags = bags.data;
		this.today = today.data;
		this.balance = balances.data.find((b) => b.participant_id === group.me?.id) ?? null;
		this.loaded = true;
	}

	/** Log a shot. The count goes up at once; it is rolled back if the server refuses. */
	async log(units: 1 | 2, milk: boolean): Promise<void> {
		const pending: Shot = {
			id: `pending-${crypto.randomUUID()}`,
			units,
			milk,
			logged_at: new Date().toISOString()
		};
		this.today = [pending, ...this.today];
		const { error } = await supabase.rpc('log_coffee', { p_units: units, p_milk: milk });
		if (error) {
			this.today = this.today.filter((s) => s.id !== pending.id);
			throw error;
		}
		await this.load();
	}

	async undo(): Promise<void> {
		const { error } = await supabase.rpc('undo_last_coffee');
		if (error) throw error;
		await this.load();
	}

	clear(): void {
		this.bags = [];
		this.today = [];
		this.balance = null;
		this.loaded = false;
	}
}

export const coffee = new CoffeeState();
