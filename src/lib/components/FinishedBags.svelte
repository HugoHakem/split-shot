<script lang="ts">
	/**
	 * The Shelf's history of finished bags of beans (milk isn't kept: the Shelf
	 * offers to reopen the last carton instead). At first, the three most recent; "See all" opens
	 * the whole list, grouped by month, by roaster or by origin. In the last two,
	 * the same beans bought again (same name and roaster) are one line, with how
	 * many bags and their rating; open a line for each purchase.
	 */
	import Segmented from './Segmented.svelte';
	import { tastingNotes, type Supply } from '#lib/coffee.svelte.js';
	import { formatMoney } from '#lib/format.js';
	import { ui } from '#lib/ui.js';

	interface Props {
		/** Finished bags of beans, most recently finished first. */
		supplies: Supply[];
		currency: string;
		busy?: boolean;
		onreopen: (s: Supply) => void;
	}

	let { supplies, currency, busy = false, onreopen }: Props = $props();

	type Grouping = 'recent' | 'roaster' | 'origin';
	const GROUPINGS = [
		{ value: 'recent', label: 'Recent' },
		{ value: 'roaster', label: 'Roaster' },
		{ value: 'origin', label: 'Origin' }
	] as const;
	const PREVIEW = 3;

	let all = $state(false);
	/** By month, the latest few months first; "Show older" adds more (years of bags add up). */
	const MONTHS_STEP = 3;
	let months = $state(MONTHS_STEP);
	let grouping = $state<Grouping>('recent');
	/** Lines opened to show their details (a supply's id, or a merged line's key). */
	let opened = $state<string[]>([]);
	let confirming = $state<string | null>(null);

	const toggle = (key: string) =>
		(opened = opened.includes(key) ? opened.filter((k) => k !== key) : [...opened, key]);

	const isBeans = (s: Supply) => s.kind === 'beans';
	const unit = (s: Supply, n: number) =>
		isBeans(s) ? (n === 1 ? 'shot' : 'shots') : n === 1 ? 'milk' : 'milks';
	const perUnit = (s: Supply) => formatMoney(Math.round(Number(s.unit_cents)), currency);
	/** "2 (3 shots)": coffees, with the shots that set the cost when they differ. */
	function mine(s: Supply): string {
		const taps = Number(s.my_logs);
		const units = Number(s.my_units);
		return units === taps ? `${taps}` : `${taps} (${units} shots)`;
	}
	const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
	const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
	const finishedOn = (s: Supply) => (s.finished_at ? day.format(new Date(s.finished_at)) : '');

	/** The same beans bought again, as one line. */
	interface Line {
		key: string;
		name: string;
		bags: Supply[];
		/** Average of everyone's ratings across the bags, or null. */
		rating: number | null;
	}
	function lines(list: Supply[]): Line[] {
		const byKey: Record<string, Supply[]> = {};
		for (const s of list) {
			const key = `${s.name.trim().toLowerCase()}|${(s.roaster ?? '').trim().toLowerCase()}`;
			(byKey[key] ??= []).push(s);
		}
		return Object.entries(byKey).map(([key, bags]) => {
			const votes = bags.reduce((n, s) => n + Number(s.rating_count), 0);
			const total = bags.reduce(
				(n, s) => n + Number(s.avg_rating ?? 0) * Number(s.rating_count),
				0
			);
			return {
				key,
				name: bags[0].name,
				bags,
				rating: votes ? Math.round((total / votes) * 10) / 10 : null
			};
		});
	}

	/** The whole list, in groups (each with a heading) of lines. */
	const groups = $derived.by(() => {
		if (grouping === 'recent') {
			const byMonth: { heading: string; items: Supply[] }[] = [];
			for (const s of supplies) {
				const heading = s.finished_at ? month.format(new Date(s.finished_at)) : '';
				const last = byMonth.at(-1);
				if (last?.heading === heading) last.items.push(s);
				else byMonth.push({ heading, items: [s] });
			}
			return byMonth.map((g) => ({ heading: g.heading, single: g.items, merged: [] as Line[] }));
		}
		const field = grouping;
		const byValue: Record<string, Supply[]> = {};
		for (const s of supplies.filter(isBeans)) (byValue[s[field]?.trim() || ''] ??= []).push(s);
		return Object.entries(byValue)
			.sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
			.map(([value, items]) => ({
				heading: value || 'Not given',
				single: [] as Supply[],
				merged: lines(items)
			}));
	});
</script>

<section class="flex flex-col gap-3" aria-labelledby="finished">
	<div class="flex items-center justify-between gap-3">
		<h2 id="finished" class={ui.label}>Finished · {supplies.length}</h2>
		{#if supplies.length > PREVIEW}
			<button
				type="button"
				class={[ui.link, 'text-sm']}
				aria-expanded={all}
				onclick={() => (all = !all)}
			>
				{all ? 'Show fewer' : `See all ${supplies.length}`}
			</button>
		{/if}
	</div>

	{#if all}
		<Segmented
			label="Group by"
			options={GROUPINGS}
			value={grouping}
			onchange={(v) => (grouping = v as Grouping)}
		/>
		{#each grouping === 'recent' ? groups.slice(0, months) : groups as g (g.heading)}
			<div class="flex flex-col">
				<h3 class="mt-2 text-sm font-semibold">{g.heading}</h3>
				<ul class="flex flex-col">
					{#each g.single as s (s.id)}{@render bag(s)}{/each}
					{#each g.merged as l (l.key)}
						{#if l.bags.length === 1}
							{@render bag(l.bags[0])}
						{:else}
							{@const open = opened.includes(l.key)}
							<li class="border-b border-line last:border-0">
								<button
									type="button"
									class="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left"
									aria-expanded={open}
									onclick={() => toggle(l.key)}
								>
									<span class="min-w-0 truncate font-medium">{l.name}</span>
									<span class="shrink-0 text-sm text-muted">
										{l.bags.length} bags{#if l.rating}&nbsp;· ★ {l.rating}{/if} · last {finishedOn(
											l.bags[0]
										)}
									</span>
								</button>
								{#if open}
									<ul class="mb-2 flex flex-col border-l-2 border-line pl-3">
										{#each l.bags as s (s.id)}{@render bag(s, true)}{/each}
									</ul>
								{/if}
							</li>
						{/if}
					{/each}
				</ul>
			</div>
		{/each}
		{#if grouping === 'recent' && groups.length > months}
			<button
				type="button"
				class={[ui.link, 'flex min-h-11 items-center self-start text-sm']}
				onclick={() => (months += MONTHS_STEP)}
			>
				Show older
			</button>
		{/if}
	{:else}
		<ul class="flex flex-col">
			{#each supplies.slice(0, PREVIEW) as s (s.id)}{@render bag(s)}{/each}
		</ul>
	{/if}
</section>

<!-- One finished supply: a line to open for its details. `dated`: name the date, not the bag (inside a merged line). -->
{#snippet bag(s: Supply, dated = false)}
	{@const open = opened.includes(s.id)}
	<li class="border-b border-line last:border-0">
		<button
			type="button"
			class="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left"
			aria-expanded={open}
			onclick={() => toggle(s.id)}
		>
			<span class="min-w-0 truncate font-medium">
				{#if dated}{finishedOn(s)}{:else}{s.name}{#if !isBeans(s)}&nbsp;<span
							class="font-normal text-muted"
						>
							(milk)
						</span>{/if}{/if}
			</span>
			<span class="shrink-0 text-sm text-muted">
				{#if s.avg_rating}★ {s.avg_rating}{#if !dated}&nbsp;·{/if}{/if}
				{#if !dated}{finishedOn(s)}{/if}
			</span>
		</button>
		{#if open}
			<div class="flex flex-col gap-1 pb-3 text-sm text-muted">
				<p>{perUnit(s)} per {unit(s, 1)} · yours: {mine(s)}</p>
				{#if tastingNotes(s).length > 0}
					<p>
						{tastingNotes(s)
							.map((n) => n.note)
							.join(' · ')}
					</p>
				{/if}
				{#if confirming === s.id}
					<div class="mt-2 flex flex-col gap-3 squircle-box bg-surface2 p-4 text-text">
						<p class="leading-relaxed">
							Reopen it? Its split is undone: everyone's share goes back to an estimate until it's
							finished again, and new {unit(s, 2)} may count against it.
						</p>
						<div class="flex gap-2">
							<button type="button" class={ui.secondary} onclick={() => (confirming = null)}>
								Keep it finished
							</button>
							<button
								type="button"
								class={ui.primary}
								disabled={busy}
								onclick={() => {
									confirming = null;
									onreopen(s);
								}}
							>
								Reopen
							</button>
						</div>
					</div>
				{:else if s.can_reopen}
					<button
						type="button"
						class={[ui.link, 'self-start text-sm text-muted']}
						onclick={() => (confirming = s.id)}
					>
						Reopen (finished by mistake)
					</button>
				{/if}
			</div>
		{/if}
	</li>
{/snippet}
