<script lang="ts">
	import { resolve } from '$app/paths';
	import Rating from '#lib/components/Rating.svelte';
	import { coffee, type Supply } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const currency = $derived(group.group?.currency ?? 'GBP');

	let confirming = $state<string | null>(null);
	let busy = $state(false);
	let error = $state<string | null>(null);

	const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

	const open = $derived([...coffee.open('beans'), ...coffee.open('milk')]);
	const finished = $derived(coffee.supplies.filter((s) => s.finished_at));

	const isBeans = (s: Supply) => s.kind === 'beans';
	/** "shot"/"shots" for beans, "milk"/"milks" for milk. */
	const unit = (s: Supply, n: number) =>
		isBeans(s) ? (n === 1 ? 'shot' : 'shots') : n === 1 ? 'milk' : 'milks';
	const size = (s: Supply) =>
		isBeans(s) ? `${s.size} g` : s.size >= 1000 ? `${s.size / 1000} L` : `${s.size} ml`;

	function level(s: Supply): number {
		return Math.max(0, Math.min(1, 1 - Number(s.units_logged) / s.expected_units));
	}

	function perUnit(s: Supply): string {
		return formatMoney(Math.round(Number(s.unit_cents)), currency);
	}

	/** "2 (3 shots)": coffees, with the shots that set the cost when they differ. */
	function mine(s: Supply): string {
		const taps = Number(s.my_logs);
		const units = Number(s.my_units);
		return units === taps ? `${taps}` : `${taps} (${units} shots)`;
	}

	function paidBy(s: Supply): string {
		if (s.from_pot) return 'From the pot';
		return s.paid_by_me ? 'You paid' : `${s.paid_by_name} paid`;
	}

	async function run(action: () => PromiseLike<{ error: { message: string } | null }>) {
		busy = true;
		error = null;
		try {
			const { error: rpcError } = await action();
			if (rpcError) throw new Error(rpcError.message);
			confirming = null;
			await coffee.load();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	const finish = (s: Supply) => run(() => supabase.rpc('finish_supply', { p_supply: s.id }));
	const reopen = (s: Supply) => run(() => supabase.rpc('reopen_supply', { p_supply: s.id }));
	const remove = (s: Supply) => run(() => supabase.rpc('void_supply', { p_supply: s.id }));
	const rate = (s: Supply, rating: number) =>
		run(() => supabase.rpc('rate_bean_bag', { p_bag: s.id, p_rating: rating }));
</script>

<svelte:head><title>Shelf · Split Shot</title></svelte:head>

<div class="flex flex-col gap-6 py-6">
	<div class="flex items-center justify-between gap-4">
		<h1 class="font-display text-[34px] leading-none font-bold tracking-[-0.03em]">Shelf</h1>
		<a
			href={resolve('/(app)/shelf/new')}
			class="flex min-h-11 press items-center pill bg-accent px-4 text-sm font-semibold text-on-accent no-underline"
		>
			Add
		</a>
	</div>

	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	{#if coffee.loaded && coffee.open('beans').length === 0}
		<div class={[ui.card, 'flex flex-col items-start gap-3']}>
			{#if coffee.supplies.length === 0}
				<p class="font-semibold">Nothing on the shelf yet</p>
				<p class="text-sm leading-relaxed text-muted">
					Add the bag of beans on the machine, and the milk if you buy it together. Everyone's
					coffees and milk are counted against them, and each one's cost is split by what people
					used once it's finished.
				</p>
				<a href={resolve('/(app)/shelf/new')} class={ui.link}>Add the first bag</a>
			{:else}
				<p class="font-semibold">No open bag of beans</p>
				<p class="text-sm leading-relaxed text-muted">
					Opened a new one? Add it so the next coffees count against it.
				</p>
				<a href={resolve('/(app)/shelf/new')} class={ui.link}>Add the next bag</a>
			{/if}
		</div>
	{/if}

	{#each open as s (s.id)}
		{@const left = Math.max(0, s.expected_units - Number(s.units_logged))}
		<article class={[ui.card, 'flex flex-col gap-4']} aria-label={s.name}>
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<span class={ui.label}>
						{#if isBeans(s)}
							{s.id === coffee.current('beans')?.id ? 'Now brewing' : 'Beans · open'}
						{:else}
							{s.id === coffee.current('milk')?.id ? 'Milk · in use' : 'Milk · open'}
						{/if}
					</span>
					<h2 class="mt-1 truncate font-display text-2xl font-bold tracking-tight">{s.name}</h2>
					{#if s.roaster || s.origin}
						<p class="truncate text-sm text-muted">
							{[s.roaster, s.origin].filter(Boolean).join(' · ')}
						</p>
					{/if}
				</div>
				<span class="shrink-0 text-right text-sm text-muted">
					{formatMoney(s.price_cents, currency)}<br />{size(s)}
				</span>
			</div>

			<div>
				<div
					class="h-2.5 overflow-hidden rounded-full bg-surface2"
					role="meter"
					aria-label={isBeans(s) ? 'Beans left' : 'Milk left'}
					aria-valuemin={0}
					aria-valuemax={s.expected_units}
					aria-valuenow={left}
				>
					<div
						class={[
							'h-full origin-left rounded-full transition-transform duration-400 ease-(--ease-out) motion-reduce:transition-none',
							isBeans(s) ? 'bg-accent' : 'bg-porcelain'
						]}
						style:transform="scaleX({level(s)})"
					></div>
				</div>
				<p class="mt-2 flex justify-between text-sm text-muted">
					<span>~{left} {unit(s, left)} left</span>
					<span>≈ {perUnit(s)} per {unit(s, 1)}</span>
				</p>
			</div>

			<dl class="grid grid-cols-2 gap-3 text-sm">
				<div>
					<dt class="text-muted">{isBeans(s) ? 'Your coffees' : 'Your milks'}</dt>
					<dd class="font-medium">{mine(s)}</dd>
				</div>
				<div>
					<dt class="text-muted">Paid by</dt>
					<dd class="font-medium">{paidBy(s)}</dd>
				</div>
			</dl>

			{#if isBeans(s)}
				<Rating
					value={s.my_rating}
					average={s.avg_rating}
					label={`Rate ${s.name}`}
					onrate={(r: number) => rate(s, r)}
				/>
			{/if}

			{#if confirming === s.id}
				<div class="flex flex-col gap-3 squircle-box bg-surface2 p-4">
					<p class="text-sm leading-relaxed">
						Is it finished? Its cost is then split by what each person logged, and the price per {unit(
							s,
							1
						)} is fixed.
					</p>
					<div class="flex gap-2">
						<button type="button" class={ui.secondary} onclick={() => (confirming = null)}>
							Not yet
						</button>
						<button type="button" class={ui.primary} disabled={busy} onclick={() => finish(s)}>
							Finish it
						</button>
					</div>
				</div>
			{:else}
				<div class="flex flex-wrap items-center gap-x-4">
					<button type="button" class={ui.link} onclick={() => (confirming = s.id)}>
						{isBeans(s) ? 'Bag is empty' : 'Milk is finished'}
					</button>
					{#if Number(s.units_logged) === 0 && (s.paid_by_me || group.isTreasurer)}
						<button
							type="button"
							class={[ui.link, 'text-muted']}
							disabled={busy}
							onclick={() => remove(s)}
						>
							Remove (added by mistake)
						</button>
					{/if}
				</div>
			{/if}
		</article>
	{/each}

	{#if finished.length > 0}
		<section class="flex flex-col gap-2" aria-labelledby="finished">
			<h2 id="finished" class={ui.label}>Finished</h2>
			<ul class="flex flex-col">
				{#each finished as s (s.id)}
					<li class="flex flex-col gap-1 border-b border-line py-3 last:border-0">
						<div class="flex items-baseline justify-between gap-3">
							<span class="truncate font-medium">
								{s.name}{#if !isBeans(s)}&nbsp;<span class="text-muted">(milk)</span>{/if}
							</span>
							<span class="shrink-0 text-sm text-muted">
								{s.finished_at ? dateFormat.format(new Date(s.finished_at)) : ''}
							</span>
						</div>
						<p class="text-sm text-muted">
							{perUnit(s)} per {unit(s, 1)} · yours: {mine(s)}
							{#if s.avg_rating}· ★ {s.avg_rating}{/if}
						</p>
						{#if group.isTreasurer}
							<button
								type="button"
								class={[ui.link, 'self-start text-sm text-muted']}
								disabled={busy}
								onclick={() => reopen(s)}
							>
								Reopen (finished by mistake)
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
