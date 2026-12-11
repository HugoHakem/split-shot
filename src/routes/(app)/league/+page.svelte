<script lang="ts">
	import { coffeesLabel, errorMessage, formatMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';
	import type { Database } from '#lib/database.types.js';

	type Fns = Database['public']['Functions'];
	type Row = Fns['get_league']['Returns'][number];
	type Award = Fns['get_league_awards']['Returns'][number];
	type Period = 'month' | 'last_month' | 'all';

	const PERIODS: { value: Period; label: string }[] = [
		{ value: 'month', label: 'This month' },
		{ value: 'last_month', label: 'Last month' },
		{ value: 'all', label: 'All time' }
	];

	let period = $state<Period>('month');
	let rows = $state<Row[]>([]);
	let awards = $state<Award[]>([]);
	let loaded = $state(false);
	let error = $state<string | null>(null);

	const leader = $derived(rows[0]?.coffees > 0 ? rows[0] : null);
	const top = $derived(Math.max(1, ...rows.map((r) => r.coffees)));
	const currency = $derived(group.group?.currency ?? 'GBP');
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

	const AWARDS = {
		generous: {
			title: 'Most generous',
			text: (a: Award) => `${formatMoney(Number(a.value), currency)} put in`
		},
		taste: {
			title: 'Best taste',
			text: (a: Award) => `Picked ${a.detail ?? 'a bag'} · ★ ${Number(a.value).toFixed(1)}`
		},
		early_bird: {
			title: 'Early bird',
			text: (a: Award) =>
				`First coffee of the day ${Number(a.value) === 1 ? 'once' : `${Number(a.value)} times`}`
		}
	} as const;
	const award = (key: keyof typeof AWARDS) => awards.find((a) => a.award === key);
</script>

<svelte:head><title>League · Split Shot</title></svelte:head>

<div class="flex flex-col gap-7 py-6">
	<header class="flex flex-col gap-4">
		<h1 class="font-display text-[34px] leading-none font-extrabold tracking-[-0.03em]">League</h1>
		<div role="group" aria-label="Period" class="grid grid-cols-3 pill bg-surface2 p-1">
			{#each PERIODS as option (option.value)}
				<button
					type="button"
					aria-pressed={period === option.value}
					onclick={() => (period = option.value)}
					class={[
						'min-h-11 pill text-sm font-semibold',
						period === option.value ? 'bg-accent text-on-accent' : 'text-muted'
					]}
				>
					{option.label}
				</button>
			{/each}
		</div>
	</header>

	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	{#if loaded}
		{#if leader}
			<section class={[ui.card, 'flex flex-col gap-1']} aria-labelledby="leader">
				<p class={ui.label}>Head barista {when}</p>
				<h2 id="leader" class="font-display text-4xl font-extrabold tracking-tight">
					{leader.display_name}{#if leader.is_me}&nbsp;<span class="text-muted">(you)</span>{/if}
				</h2>
				<p class="text-muted">{coffeesLabel(leader.coffees, leader.shots)}</p>
			</section>
		{:else}
			<section class={[ui.card, 'flex flex-col gap-1']}>
				{#if period === 'last_month'}
					<p class="font-semibold">No coffees {when}</p>
				{:else}
					<p class="font-semibold">No coffees {when} yet</p>
					<p class="text-sm text-muted">The first one makes you head barista.</p>
				{/if}
			</section>
		{/if}

		{#if leader}
			<section class="flex flex-col gap-3" aria-labelledby="ranking">
				<h2 id="ranking" class={ui.label}>Ranking</h2>
				<ol class="flex flex-col gap-3">
					{#each rows as row, i (row.participant_id)}
						<li class="flex flex-col gap-1.5">
							<div class="flex items-baseline gap-2">
								<span class="w-5 text-sm text-muted tabular-nums">{i + 1}</span>
								<span class={['min-w-0 flex-1 truncate', row.is_me && 'font-semibold']}>
									{row.display_name}{#if row.is_me}&nbsp;<span class="text-muted">(you)</span>{/if}
									{#if !row.active}<span class="text-sm text-muted">(left)</span>{/if}
								</span>
								<span class="text-sm text-muted tabular-nums">
									{coffeesLabel(row.coffees, row.shots, true)}
								</span>
							</div>
							<div class="ml-7 h-2 overflow-hidden rounded-full bg-surface2" aria-hidden="true">
								<div
									class={[
										'h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none',
										row.is_me ? 'bg-accent' : 'bg-muted/40'
									]}
									style:width="{(row.coffees / top) * 100}%"
								></div>
							</div>
						</li>
					{/each}
				</ol>
			</section>
		{/if}

		<section class="flex flex-col gap-3" aria-labelledby="awards">
			<h2 id="awards" class={ui.label}>Awards</h2>
			<ul class="grid gap-2">
				{#each Object.entries(AWARDS) as [key, info] (key)}
					{@const a = award(key as keyof typeof AWARDS)}
					<li class="flex flex-col squircle-box bg-surface2 px-4 py-3">
						<span class="text-sm text-muted">{info.title}</span>
						{#if a}
							<span class="font-semibold">{a.display_name}</span>
							<span class="text-sm text-muted">{info.text(a)}</span>
						{:else}
							<span class="text-sm text-muted">Nobody yet</span>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
