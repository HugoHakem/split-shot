import type { Database } from './database.types.js';
import { clearOnSwitch, group, loadOnChoose } from './group.svelte.js';
import { supabase } from './supabase.js';

type Fn = Database['public']['Functions'];
export type Supply = Fn['get_supplies']['Returns'][number];
export type Log = Fn['get_my_day']['Returns'][number];
export type Balance = Fn['get_balances']['Returns'][number];
export type SupplyKind = 'beans' | 'milk';

/** A tasting note on a bag, as get_supplies returns it: most picked first. */
export interface TastingNote {
	note: string;
	/** How many members pick it (say they taste it). */
	count: number;
	mine: boolean;
	/** Printed on the bag (given when it was added). */
	on_bag: boolean;
}

/** The notes offered first, when adding a bag or a note to it. */
export const NOTE_DEFAULTS = [
	'chocolate',
	'nutty',
	'caramel',
	'fruity',
	'citrus',
	'floral',
	'bright',
	'smooth',
	'bitter'
];
/** The most notes a bag holds (as in the database). */
export const NOTE_MAX = 5;
/** A note as the database keeps it, or null if it isn't one (letters, spaces, hyphens; up to 20). */
export function tidyNote(value: string): string | null {
	const note = value.trim().replace(/\s+/g, ' ').toLowerCase();
	return /^\p{L}[\p{L} '-]{0,19}$/u.test(note) ? note : null;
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
	balances = $state<Balance[]>([]);
	loaded = $state(false);
	/** The last load failed (the app opens anyway and says so where it matters). */
	failed = $state(false);
	loading = false;
	/** When the data last arrived (ms), to refresh it when the app comes back. */
	loadedAt = 0;
	choice = $state<Partial<Record<SupplyKind, string>>>(readChoice());

	open(kind: SupplyKind): Supply[] {
		return this.supplies.filter((s) => s.kind === kind && !s.finished_at);
	}

	finished(kind: SupplyKind): Supply[] {
		return this.supplies.filter((s) => s.kind === kind && s.finished_at);
	}

	/** Open bags emptied into the grinder, the first poured in first: still logged from. */
	get inGrinder(): Supply[] {
		return this.open('beans')
			.filter((s) => s.in_grinder_at)
			.sort((a, b) => (a.in_grinder_at ?? '').localeCompare(b.in_grinder_at ?? ''));
	}

	/** Beans are open, but only in the grinder: no bag left on the shelf. */
	get lastBeans(): boolean {
		const open = this.open('beans');
		return open.length > 0 && open.every((s) => s.in_grinder_at);
	}

	/**
	 * The supply new logs of a kind come from: the only one open, or the one
	 * picked on this device. Until something is picked, beans in the grinder
	 * (they are ground before a new bag), else the newest.
	 */
	current(kind: SupplyKind): Supply | null {
		const open = this.open(kind);
		return (
			open.find((s) => s.id === this.choice[kind]) ??
			(kind === 'beans' ? this.inGrinder[0] : undefined) ??
			open[0] ??
			null
		);
	}

	choose(kind: SupplyKind, id: string): void {
		this.choice = { ...this.choice, [kind]: id };
		localStorage.setItem(CHOICE_KEY, JSON.stringify(this.choice));
	}

	/** The caller's own money position. */
	get balance(): Balance | null {
		return this.balances.find((b) => b.participant_id === group.me?.id) ?? null;
	}

	get coffees(): Log[] {
		return this.today.filter((l) => l.kind === 'coffee');
	}

	get milks(): Log[] {
		return this.today.filter((l) => l.kind === 'milk');
	}

	async load(): Promise<void> {
		this.loading = true;
		const [supplies, today, balances] = await Promise.all([
			supabase.rpc('get_supplies'),
			supabase.rpc('get_my_day'),
			supabase.rpc('get_balances')
		]).finally(() => (this.loading = false));
		if (supplies.error || today.error || balances.error) {
			const failed = supplies.error ?? today.error ?? balances.error;
			if (group.lost(failed)) return this.clear();
			this.failed = true;
			throw failed ?? new Error('Could not load.');
		}
		this.failed = false;
		this.supplies = supplies.data;
		this.today = today.data;
		this.balances = balances.data;
		this.loaded = true;
		this.loadedAt = Date.now();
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
		this.balances = [];
		this.loaded = false;
	}
}

export const coffee = new CoffeeState();
clearOnSwitch(() => coffee.clear());
// The Cup's data loads alongside the group's row and members, not after them.
loadOnChoose(() => {
	if (!coffee.loaded && !coffee.loading) coffee.load().catch(() => {});
});
