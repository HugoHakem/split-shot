import type { Database } from './database.types.js';
import { clearOnSwitch, group } from './group.svelte.js';
import { supabase } from './supabase.js';

type Fn = Database['public']['Functions'];
export type Supply = Fn['get_supplies']['Returns'][number];
export type Log = Fn['get_my_day']['Returns'][number];
export type Balance = Fn['get_balances']['Returns'][number];
export type SupplyKind = 'beans' | 'milk';

/** A tasting note on a bag, as get_supplies returns it: most picked first. */
export interface TastingNote {
	note: string;
	count: number;
	mine: boolean;
}

export function tastingNotes(supply: Supply): TastingNote[] {
	return Array.isArray(supply.notes) ? (supply.notes as unknown as TastingNote[]) : [];
}

const CHOICE_KEY = 'split-shot:supply';

/** The supply picked on this device for each kind, when several are open. */
function readChoice(): Partial<Record<SupplyKind, string>> {
	try {
		return JSON.parse(localStorage.getItem(CHOICE_KEY) ?? '{}') as Partial<
			Record<SupplyKind, string>
		>;
	} catch {
		return {};
	}
}

/** Supplies (beans and milk), your logs today and your balance: what Cup and Shelf show. */
class CoffeeState {
	supplies = $state<Supply[]>([]);
	today = $state<Log[]>([]);
	balance = $state<Balance | null>(null);
	loaded = $state(false);
	choice = $state<Partial<Record<SupplyKind, string>>>(readChoice());

	open(kind: SupplyKind): Supply[] {
		return this.supplies.filter((s) => s.kind === kind && !s.finished_at);
	}

	finished(kind: SupplyKind): Supply[] {
		return this.supplies.filter((s) => s.kind === kind && s.finished_at);
	}

	/**
	 * The supply new logs of a kind come from: the only one open, or the one
	 * picked on this device (the newest until something is picked).
	 */
	current(kind: SupplyKind): Supply | null {
		const open = this.open(kind);
		return open.find((s) => s.id === this.choice[kind]) ?? open[0] ?? null;
	}

	choose(kind: SupplyKind, id: string): void {
		this.choice = { ...this.choice, [kind]: id };
		localStorage.setItem(CHOICE_KEY, JSON.stringify(this.choice));
	}

	get coffees(): Log[] {
		return this.today.filter((l) => l.kind === 'coffee');
	}

	get milks(): Log[] {
		return this.today.filter((l) => l.kind === 'milk');
	}

	async load(): Promise<void> {
		const [supplies, today, balances] = await Promise.all([
			supabase.rpc('get_supplies'),
			supabase.rpc('get_my_day'),
			supabase.rpc('get_balances')
		]);
		if (supplies.error || today.error || balances.error) {
			const failed = supplies.error ?? today.error ?? balances.error;
			if (group.lost(failed)) return this.clear();
			throw failed ?? new Error('Could not load.');
		}
		this.supplies = supplies.data;
		this.today = today.data;
		this.balance = balances.data.find((b) => b.participant_id === group.me?.id) ?? null;
		this.loaded = true;
	}

	/** Add a log at once; roll it back if the server refuses. */
	private async optimistic(
		kind: 'coffee' | 'milk',
		units: number,
		call: () => PromiseLike<{ error: Error | null }>
	) {
		const pending: Log = {
			id: `pending-${crypto.randomUUID()}`,
			kind,
			units,
			logged_at: new Date().toISOString()
		};
		this.today = [pending, ...this.today];
		const { error } = await call();
		if (error) {
			this.today = this.today.filter((l) => l.id !== pending.id);
			if (group.lost(error)) return this.clear();
			throw error;
		}
		await this.load();
	}

	/** Log a coffee from the current bag. */
	log(units: 1 | 2): Promise<void> {
		const bag = this.current('beans');
		return this.optimistic('coffee', units, () =>
			supabase.rpc('log_coffee', { p_units: units, p_bag: bag?.id })
		);
	}

	/** Log a portion of milk, from the current milk if any is open. */
	logMilk(): Promise<void> {
		const milk = this.current('milk');
		return this.optimistic('milk', 1, () => supabase.rpc('log_milk', { p_supply: milk?.id }));
	}

	async undo(): Promise<void> {
		const { error } = await supabase.rpc('undo_last_log');
		if (error) throw error;
		await this.load();
	}

	clear(): void {
		this.supplies = [];
		this.today = [];
		this.balance = null;
		this.loaded = false;
	}
}

export const coffee = new CoffeeState();
clearOnSwitch(() => coffee.clear());
