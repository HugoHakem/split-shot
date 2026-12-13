<script lang="ts">
	import { onMount } from 'svelte';
	import { AWARDS, AWARD_KEYS, isAwardKey, type AwardKey } from '#lib/awards.js';
	import AwardIcon from '#lib/components/AwardIcon.svelte';
	import { coffeesLabel, errorMessage } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import Segmented from '#lib/components/Segmented.svelte';
	import { ui } from '#lib/ui.js';
	import type { Database } from '#lib/database.types.js';

	type Fns = Database['public']['Functions'];
	type Row = Fns['get_league']['Returns'][number];
	type Award = Fns['get_league_awards']['Returns'][number];
	type Trophy = Fns['get_trophies']['Returns'][number];
	type Period = 'month' | 'last_month' | 'all';

	const PERIODS: { value: Period; label: string }[] = [
		{ value: 'month', label: 'This month' },
		{ value: 'last_month', label: 'Last month' },
		{ value: 'all', label: 'All time' }
	];

	let period = $state<Period>('month');
	let rows = $state<Row[]>([]);
	let awards = $state<Award[]>([]);
	let trophies = $state<Trophy[]>([]);
	let loaded = $state(false);
	let error = $state<string | null>(null);

	const leader = $derived(rows[0]?.coffees > 0 ? rows[0] : null);
	const top = $derived(Math.max(1, ...rows.map((r) => r.coffees)));

	// A big group's ranking folds: the top five, then you if you're further down, and
	// "Show all" for the rest. Up to eight people, everyone shows (nothing to fold).
	const FOLD_OVER = 8;
	const FOLDED_TOP = 5;
	let showAll = $state(false);
	const folds = $derived(rows.length > FOLD_OVER && !showAll);
	/** Each shown row with its rank, and whether a gap (rows not shown) comes before it. */
	const shown = $derived(
		rows
			.map((row, i) => ({ row, rank: i + 1 }))
			.filter(({ row, rank }) => !folds || rank <= FOLDED_TOP || row.is_me)
			.map((r, i, list) => ({ ...r, gap: i > 0 && r.rank - list[i - 1].rank > 1 }))
	);
	const monthName = (offset: number) => {
		const now = new Date();
		return new Date(now.getFullYear(), now.getMonth() + offset, 1).toLocaleDateString(undefined, {
			month: 'long'
		});
	};
	const when = $derived(
		period === 'month'
			? `in ${monthName(0)}`
			: period === 'last_month'
				? `in ${monthName(-1)}`
				: 'so far'
	);

	async function load(p: Period) {
		error = null;
		const [league, prizes] = await Promise.all([
			supabase.rpc('get_league', { p_period: p }),
			supabase.rpc('get_league_awards', { p_period: p })
		]);
		if (p !== period) return; // switched again meanwhile
		if (league.error || prizes.error) {
			error = errorMessage(league.error ?? prizes.error);
			return;
		}
		rows = league.data;
		awards = prizes.data;
		loaded = true;
	}

	$effect(() => {
		void load(period);
	});

	// The cabinet covers every finished month, whatever the period, and is the
	// slowest to work out: loaded once per visit, without holding up the ranking.
	let trophiesLoaded = $state(false);
	onMount(() => {
		void supabase.rpc('get_trophies').then(({ data, error: failed }) => {
			if (failed) error ??= errorMessage(failed);
			else trophies = data;
			trophiesLoaded = true;
		});
	});

	/** The awards below the ranking: all but Top shot, which heads the page. */
	const LISTED = AWARD_KEYS.filter((k) => k !== 'top_shot');
	const award = (key: AwardKey) => awards.find((a) => a.award === key);
	/** Coffee deprived is not awarded for all time. */
	const listed = $derived(
		period === 'all' ? LISTED.filter((k) => k !== 'coffee_deprived') : LISTED
	);

	// ── The trophy cabinet: awards won in finished months, per person ──
	const cabinet = $derived.by(() => {
		const people: {
			id: string;
			name: string;
			me: boolean;
			active: boolean;
			total: number;
			won: Trophy[];
		}[] = [];
		for (const t of trophies) {
			if (!isAwardKey(t.award)) continue;
			let person = people.find((x) => x.id === t.participant_id);
			if (!person) {
				person = {
					id: t.participant_id,
					name: t.display_name,
					me: t.is_me,
					active: t.active,
					total: 0,
					won: []
				};
				people.push(person);
			}
			person.total += Number(t.wins);
			person.won.push(t);
		}
		for (const person of people)
			person.won.sort(
				(x, y) => AWARD_KEYS.indexOf(x.award as AwardKey) - AWARD_KEYS.indexOf(y.award as AwardKey)
			);
		return people.sort((x, y) => y.total - x.total || x.name.localeCompare(y.name));
	});
	/** Folded like the ranking: the top five and you, over eight people. */
	let cabinetAll = $state(false);
	const cabinetShown = $derived.by(() => {
		if (cabinet.length <= FOLD_OVER || cabinetAll) return cabinet;
		return cabinet.filter((p, i) => i < FOLDED_TOP || p.me);
	});
	let openPerson = $state<string | null>(null);
	const monthLabel = (date: string) =>
		new Date(date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
</script>

<svelte:head><title>League · Split Shot</title></svelte:head>

<div class="flex flex-col gap-7 py-6">
	<header class="flex flex-col gap-4">
		<h1 class="font-display text-[34px] leading-none font-bold tracking-[-0.03em]">League</h1>
		<Segmented
			label="Period"
			options={PERIODS}
			value={period}
			onchange={(v) => (period = v as Period)}
		/>
	</header>

	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	{#if loaded}
		{#if leader}
			<section class="flex flex-col gap-1" aria-labelledby="leader">
				<p class={[ui.label, 'flex items-center gap-1.5']}>
					<AwardIcon award="top_shot" size={16} />
					Top shot {when}
				</p>
				<h2 id="leader" class="font-display text-[40px] leading-tight font-bold tracking-[-0.03em]">
					{leader.display_name}{#if leader.is_me}&nbsp;<span class="text-muted">(you)</span>{/if}
				</h2>
				<p class="text-muted">{coffeesLabel(leader.coffees, leader.shots)}</p>
			</section>
		{:else}
			<section class="flex flex-col gap-1">
				{#if period === 'last_month'}
					<p class="font-semibold">No coffees {when}</p>
				{:else}
					<p class="font-semibold">No coffees {when} yet</p>
					<p class="text-sm text-muted">The first one makes you top shot.</p>
				{/if}
			</section>
		{/if}

		{#if leader}
			<section class="flex flex-col gap-3" aria-labelledby="ranking">
				<h2 id="ranking" class={ui.label}>Ranking</h2>
				<ol class="flex flex-col gap-3">
					{#each shown as { row, rank, gap } (row.participant_id)}
						{#if gap}
							<li class="-my-1 pl-7 text-sm leading-none text-muted" aria-hidden="true">⋯</li>
						{/if}
						<li class="flex flex-col gap-1.5" value={rank}>
							<div class="flex items-baseline gap-2">
								<span class="w-5 text-sm text-muted tabular-nums">{rank}</span>
								<span class={['min-w-0 flex-1 truncate', row.is_me && 'font-semibold']}>
									{row.display_name}{#if row.is_me}&nbsp;<span class="text-muted">(you)</span>{/if}
									{#if !row.active}<span class="text-sm text-muted">(left)</span>{/if}
								</span>
								<span class="text-sm text-muted tabular-nums">
									{coffeesLabel(row.coffees, row.shots, true)}
								</span>
							</div>
							<div class="ml-7 h-1.5 overflow-hidden rounded-full bg-surface2" aria-hidden="true">
								<div
									class={[
										'bar h-full origin-left rounded-full',
										row.is_me ? 'bg-accent' : 'bg-muted/40'
									]}
									style:transform="scaleX({row.coffees / top})"
								></div>
							</div>
						</li>
					{/each}
				</ol>
				{#if rows.length > FOLD_OVER}
					<button
						type="button"
						class={[ui.link, 'flex min-h-11 items-center self-start text-sm']}
						aria-expanded={showAll}
						onclick={() => (showAll = !showAll)}
					>
						{showAll ? 'Show fewer' : `Show all ${rows.length}`}
					</button>
				{/if}
			</section>
		{/if}

		<section class="flex flex-col gap-3" aria-labelledby="awards">
			<h2 id="awards" class={ui.label}>Awards</h2>
			<ul class="flex flex-col">
				{#each listed as key (key)}
					{@const a = award(key)}
					<li class="flex items-center gap-3 border-b border-line py-3 last:border-0">
						<span
							class={[
								'flex size-10 shrink-0 items-center justify-center rounded-full',
								a ? 'bg-surface2 text-accent-text' : 'bg-surface2 text-muted'
							]}
						>
							<AwardIcon award={key} />
						</span>
						<span class="flex min-w-0 flex-1 flex-col">
							<span class="text-sm text-muted">{AWARDS[key].title}</span>
							{#if a}
								<span class="truncate font-medium">
									{a.display_name}{#if a.participant_id === group.me?.id}&nbsp;<span
											class="text-muted"
										>
											(you)
										</span>{/if}
								</span>
								<span class="text-sm text-muted">{AWARDS[key].text(Number(a.value))}</span>
							{:else}
								<span class="text-sm text-muted">Nobody yet</span>
							{/if}
						</span>
					</li>
				{/each}
			</ul>
			{#if awards.length === 0}
				<p class="text-sm text-muted">Awards start once two people have had a coffee.</p>
			{/if}
		</section>

		<section class="flex flex-col gap-3" aria-labelledby="cabinet">
			<h2 id="cabinet" class={ui.label}>Trophy cabinet</h2>
			{#if !trophiesLoaded}
				<p class="text-sm text-muted">Opening the cabinet…</p>
			{:else if cabinet.length === 0}
				<p class="text-sm text-muted">Each month's winners land here once the month is over.</p>
			{:else}
				<ul class="flex flex-col">
					{#each cabinetShown as person (person.id)}
						{@const open = openPerson === person.id}
						<li class="flex flex-col border-b border-line last:border-0">
							<button
								type="button"
								class="flex min-h-14 items-center gap-3 py-2 text-left"
								aria-expanded={open}
								onclick={() => (openPerson = open ? null : person.id)}
							>
								<span class={['min-w-0 flex-1 truncate', person.me && 'font-semibold']}>
									{person.name}{#if person.me}&nbsp;<span class="text-muted">(you)</span>{/if}
									{#if !person.active}<span class="text-sm text-muted">(left)</span>{/if}
								</span>
								<span class="flex flex-wrap justify-end gap-x-2.5 gap-y-1 text-accent-text">
									{#each person.won as t (t.award)}
										<span
											class="flex items-center gap-0.5"
											title={AWARDS[t.award as AwardKey].title}
										>
											<AwardIcon award={t.award as AwardKey} size={18} />
											{#if t.wins > 1}<span class="text-xs text-muted tabular-nums">
													×{t.wins}
												</span>{/if}
										</span>
									{/each}
								</span>
							</button>
							{#if open}
								<ul class="flex flex-col gap-1.5 pb-3 pl-1 text-sm">
									{#each person.won as t (t.award)}
										<li class="flex items-baseline gap-2">
											<span class="font-medium">{AWARDS[t.award as AwardKey].title}</span>
											<span class="text-muted">{t.months.map(monthLabel).join(', ')}</span>
										</li>
									{/each}
								</ul>
							{/if}
						</li>
					{/each}
				</ul>
				{#if cabinet.length > FOLD_OVER}
					<button
						type="button"
						class={[ui.link, 'flex min-h-11 items-center self-start text-sm']}
						aria-expanded={cabinetAll}
						onclick={() => (cabinetAll = !cabinetAll)}
					>
						{cabinetAll ? 'Show fewer' : `Show all ${cabinet.length}`}
					</button>
				{/if}
			{/if}
		</section>
	{/if}
</div>

<style>
	.bar {
		transition: transform 400ms var(--ease-out);
	}
	@media (prefers-reduced-motion: reduce) {
		.bar {
			transition: none;
		}
	}
</style>
