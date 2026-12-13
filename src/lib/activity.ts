/**
 * The group's activity, from the audit trail every change writes (people
 * joining and leaving, supplies, top-ups and pay-backs), as plain sentences;
 * and CSV exports of the money and of the coffees, for whoever keeps records.
 * Everything here is data members can already read; nothing new is exposed.
 */
import type { Tables } from './database.types.js';
import { formatMoney } from './format.js';
import { group } from './group.svelte.js';
import { auth } from './session.svelte.js';
import { supabase } from './supabase.js';

type Event = Tables<'audit_events'>;

export interface Activity {
	id: string;
	at: Date;
	text: string;
}

/** A page of activity: its sentences, where the next (older) page starts, if any. */
export interface ActivityPage {
	items: Activity[];
	/** Pass back as `before` for the next page; null once there is no more. */
	next: string | null;
}

/** Activity, most recent first, as sentences: a page of `limit` events before `before`. */
export async function loadActivity(before?: string, limit = 100): Promise<ActivityPage> {
	let query = supabase
		.from('audit_events')
		.select('*')
		.order('created_at', { ascending: false })
		.limit(limit);
	// Up to and including the boundary (events can share a time); the page drops repeats.
	if (before) query = query.lte('created_at', before);
	const { data: events, error } = await query;
	if (error) throw error;

	// Names of the supplies and amounts of the entries the events point at.
	const targets = [...new Set(events.map((e) => e.target_id).filter((id) => id !== null))];
	const [supplies, entries] = await Promise.all([
		supabase.from('supplies').select('id, name').in('id', targets),
		supabase.from('entries').select('id, amount_cents, paid_by').in('id', targets)
	]);
	if (supplies.error) throw supplies.error;
	if (entries.error) throw entries.error;
	const supplyName = new Map(supplies.data.map((s) => [s.id, s.name]));
	const entry = new Map(entries.data.map((e) => [e.id, e]));

	const items = events
		.map((event) => {
			const text = describe(event, supplyName, entry);
			return text ? { id: event.id, at: new Date(event.created_at), text } : null;
		})
		.filter((a) => a !== null);
	return { items, next: events.length === limit ? (events.at(-1)?.created_at ?? null) : null };
}

function describe(
	event: Event,
	supplyName: Map<string, string>,
	entry: Map<string, { amount_cents: number; paid_by: string }>
): string | null {
	const currency = group.group?.currency ?? 'GBP';
	const name = (id: string | null) => {
		const p = group.participants.find((x) => x.id === id);
		if (!p) return 'Someone';
		return p.user_id === auth.userId && !p.left_at ? 'You' : p.display_name;
	};
	const details = (event.details ?? {}) as Record<string, unknown>;
	const str = (v: unknown) => (typeof v === 'string' ? v : '');
	const money = (cents: unknown) => (typeof cents === 'number' ? formatMoney(cents, currency) : '');
	const who = name(event.actor_id);
	const target = event.target_id;
	const supply = (target && supplyName.get(target)) ?? 'a supply';
	const amount = target ? entry.get(target)?.amount_cents : undefined;
	const payer = target ? name(entry.get(target)?.paid_by ?? null) : 'Someone';

	switch (event.action) {
		case 'group.create':
			return `${who} started the group`;
		case 'member.join':
			return `${who} joined`;
		case 'member.rename':
			return `${str(details.from)} is now called ${who}`;
		case 'member.new_device':
			return `${who} moved to a new phone`;
		case 'member.leave':
			return `${who} left`;
		case 'member.remove':
			return `${who} removed ${name(target)}`;
		case 'member.rejoin':
			return `${who} came back`;
		case 'member.restore':
			return `${who} brought ${name(target)} back`;
		case 'group.transfer_ownership':
			return `${who} made ${name(target)} the owner`;
		case 'group.claim_ownership':
			return `${who} took over as owner from ${name(target)}`;
		case 'group.set_currency':
			return `${who} set the currency to ${str(details.currency)}`;
		case 'group.rename':
			return `${who} renamed the group to “${str(details.name)}”`;
		case 'group.refresh_invite':
			return `${who} made a new invite link`;
		case 'group.restore':
			return `${who} restored the group`;
		case 'pot.set_treasurer':
			return `${who} handed the pot to ${name(target)}`;
		case 'pot.update_settings':
			return `${who} changed how to pay the pot`;
		case 'pot.top_up_request':
			return `${who} topped up ${money(details.cents)}`;
		case 'pot.top_up_cancel':
			return `${who} cancelled a top-up`;
		case 'pot.top_up_confirm':
			return `${who} confirmed ${payer === 'You' ? 'your' : `${payer}’s`} top-up of ${money(amount)}`;
		case 'pot.top_up_reject':
			return `${who} declined ${payer === 'You' ? 'your' : `${payer}’s`} top-up of ${money(amount)}`;
		case 'pot.pay_back':
			return `${who} paid ${name(str(details.participant))} back ${money(details.cents)}`;
		case 'pot.pay_back_cancel':
			return `${who} cancelled a pay-back`;
		case 'pot.pay_back_confirm':
			return `${who} received a pay-back of ${money(amount)} from the pot`;
		case 'pot.pay_back_reject':
			return `${who} didn’t receive a pay-back from the pot`;
		case 'pot.start':
			return `${who} started a pot, and keeps it`;
		case 'pot.retire':
			return `${who} retired the pot: people pay each other back`;
		case 'payment.record':
			return `${who} paid ${name(str(details.to))} back ${money(details.cents)}`;
		case 'payment.cancel':
			return `${who} cancelled a payment`;
		case 'payment.confirm':
			return `${who} confirmed ${payer === 'You' ? 'your' : `${payer}’s`} payment of ${money(amount)}`;
		case 'payment.reject':
			return `${who} didn’t receive ${payer === 'You' ? 'your' : `${payer}’s`} payment`;
		case 'entry.reverse':
			return `${who} reversed a payment of ${money(amount)}`;
		case 'supply.add': {
			const kind = details.kind === 'milk' ? 'milk' : 'beans';
			const paid = details.from_pot ? 'from the pot' : 'paid themselves';
			return `${who} added ${supply} (${kind}, ${money(details.cents)}, ${paid})`;
		}
		case 'supply.finish':
			return `${who} finished ${supply}`;
		case 'supply.reopen':
			return `${who} reopened ${supply}`;
		case 'supply.void':
			return `${who} removed ${supply} (added by mistake)`;
		default:
			// Undoing a tap, and anything newer than this list: not worth a line.
			return null;
	}
}

/**
 * Every row of a query, a page at a time: the API returns at most 1000 rows per
 * request (max_rows in supabase/config.jsonc), and a lab passes that within
 * months. The query must have a stable order, so pages neither skip nor repeat.
 */
async function everyRow<T>(
	page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: Error | null }>
): Promise<T[]> {
	const SIZE = 1000;
	const rows: T[] = [];
	for (let from = 0; ; from += SIZE) {
		const { data, error } = await page(from, from + SIZE - 1);
		if (error) throw error;
		rows.push(...(data ?? []));
		if (!data || data.length < SIZE) return rows;
	}
}

/** One CSV field: quoted when it holds a comma, a quote or a line break. */
const field = (value: string | number | null | undefined) => {
	const text = value === null || value === undefined ? '' : String(value);
	return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const csv = (rows: (string | number | null | undefined)[][]) =>
	rows.map((row) => row.map(field).join(',')).join('\r\n') + '\r\n';

const personName = (id: string | null) =>
	group.participants.find((p) => p.id === id)?.display_name ?? '';

/** Every money entry (top-ups, supplies, pay-backs) with how it was split. */
export async function moneyCsv(): Promise<string> {
	const [entries, shares] = await Promise.all([
		everyRow((from, to) =>
			supabase.from('entries').select('*').order('created_at').order('id').range(from, to)
		),
		everyRow((from, to) =>
			supabase
				.from('entry_shares')
				.select('*')
				.order('entry_id')
				.order('participant_id')
				.range(from, to)
		)
	]);
	const split = new Map<string, string[]>();
	for (const s of shares) {
		const part = `${personName(s.participant_id)}${s.shares ? ` ×${s.shares}` : ` ${(s.fixed_cents ?? 0) / 100}`}`;
		split.set(s.entry_id, [...(split.get(s.entry_id) ?? []), part]);
	}
	return csv([
		[
			'date',
			'kind',
			'status',
			'paid by',
			'amount',
			'currency',
			'split between',
			'note',
			'reversed'
		],
		...entries.map((e) => [
			e.created_at,
			e.kind,
			e.status,
			personName(e.paid_by),
			(e.amount_cents / 100).toFixed(2),
			group.group?.currency ?? 'GBP',
			(split.get(e.id) ?? []).join('; '),
			e.note,
			e.reversed_at ? 'yes' : ''
		])
	]);
}

/** Every tap: coffees and milks, with the supply they came from. */
export async function coffeesCsv(): Promise<string> {
	const [logs, supplies] = await Promise.all([
		everyRow((from, to) =>
			supabase.from('logs').select('*').order('logged_at').order('id').range(from, to)
		),
		everyRow((from, to) => supabase.from('supplies').select('id, name').order('id').range(from, to))
	]);
	const supplyName = new Map(supplies.map((s) => [s.id, s.name]));
	return csv([
		['time', 'person', 'kind', 'units', 'from', 'undone'],
		...logs.map((l) => [
			l.logged_at,
			personName(l.participant_id),
			l.kind,
			l.units,
			l.supply_id ? supplyName.get(l.supply_id) : '',
			l.voided_at ? 'yes' : ''
		])
	]);
}

/** Hand a CSV to the browser as a download. */
export function download(filename: string, content: string): void {
	const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	a.click();
	URL.revokeObjectURL(url);
}
