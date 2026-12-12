<script lang="ts">
	import { resolve } from '$app/paths';
	import Rating from '#lib/components/Rating.svelte';
	import { coffee, type Bag } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const currency = $derived(group.group?.currency ?? 'GBP');

	let confirming = $state<string | null>(null);
	let busy = $state(false);
	let error = $state<string | null>(null);

	const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

	function level(bag: Bag): number {
		return Math.max(0, Math.min(1, 1 - Number(bag.units_logged) / bag.expected_units));
	}

	function perShot(bag: Bag): string {
		return formatMoney(Math.round(Number(bag.unit_cents)), currency);
	}

	/** "2 (3 shots)": coffees, with the shots that set the cost when they differ. */
	function mine(bag: Bag): string {
		const coffees = Number(bag.my_coffees);
		const shots = Number(bag.my_units);
		return shots === coffees ? `${coffees}` : `${coffees} (${shots} shots)`;
	}

	function paidBy(bag: Bag): string {
		if (bag.from_pot) return 'From the pot';
		return bag.paid_by_me ? 'You paid' : `${bag.paid_by_name} paid`;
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

	const finish = (bag: Bag) => run(() => supabase.rpc('finish_bean_bag', { p_bag: bag.id }));
	const reopen = (bag: Bag) => run(() => supabase.rpc('reopen_bean_bag', { p_bag: bag.id }));
	const remove = (bag: Bag) => run(() => supabase.rpc('void_bean_bag', { p_bag: bag.id }));
	const rate = (bag: Bag, rating: number) =>
		run(() => supabase.rpc('rate_bean_bag', { p_bag: bag.id, p_rating: rating }));
</script>

<svelte:head><title>Bags · Split Shot</title></svelte:head>

<div class="flex flex-col gap-6 py-6">
	<div class="flex items-center justify-between gap-4">
		<h1 class="font-display text-[34px] leading-none font-bold tracking-[-0.03em]">Bags</h1>
		<a
			href={resolve('/(app)/bags/new')}
			class="flex min-h-11 items-center pill bg-accent px-4 text-sm font-semibold text-on-accent no-underline"
		>
			Add bag
		</a>
	</div>

	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	{#if coffee.loaded && coffee.openBags.length === 0}
		<div class={[ui.card, 'flex flex-col items-start gap-3']}>
			{#if coffee.bags.length === 0}
				<p class="font-semibold">No beans yet</p>
				<p class="text-sm leading-relaxed text-muted">
					Add the bag on the machine. Everyone's shots are counted against it, and its cost is split
					by what each person drank once it's finished.
				</p>
				<a href={resolve('/(app)/bags/new')} class={ui.link}>Add the first bag</a>
			{:else}
				<p class="font-semibold">No open bag</p>
				<p class="text-sm leading-relaxed text-muted">
					Opened a new one? Add it so the next coffees count against it.
				</p>
				<a href={resolve('/(app)/bags/new')} class={ui.link}>Add the next bag</a>
			{/if}
		</div>
	{/if}

	{#each coffee.openBags as bag (bag.id)}
		{@const left = Math.max(0, bag.expected_units - Number(bag.units_logged))}
		<article class={[ui.card, 'flex flex-col gap-4']} aria-label={bag.name}>
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<span class={ui.label}>{bag.id === coffee.openBag?.id ? 'Now brewing' : 'Open'}</span>
					<h2 class="mt-1 truncate font-display text-2xl font-bold tracking-tight">
						{bag.name}
					</h2>
					{#if bag.roaster || bag.origin}
						<p class="truncate text-sm text-muted">
							{[bag.roaster, bag.origin].filter(Boolean).join(' · ')}
						</p>
					{/if}
				</div>
				<span class="shrink-0 text-right text-sm text-muted">
					{formatMoney(bag.price_cents, currency)}<br />{bag.weight_grams} g
				</span>
			</div>

			<div>
				<div
					class="h-2.5 overflow-hidden rounded-full bg-surface2"
					role="meter"
					aria-label="Beans left"
					aria-valuemin={0}
					aria-valuemax={bag.expected_units}
					aria-valuenow={left}
				>
					<div
						class="h-full origin-left rounded-full bg-accent transition-transform duration-400 ease-(--ease-out) motion-reduce:transition-none"
						style:transform="scaleX({level(bag)})"
					></div>
				</div>
				<p class="mt-2 flex justify-between text-sm text-muted">
					<span>~{left} shot{left === 1 ? '' : 's'} left</span>
					<span>≈ {perShot(bag)} per shot</span>
				</p>
			</div>

			<dl class="grid grid-cols-2 gap-3 text-sm">
				<div>
					<dt class="text-muted">Your coffees</dt>
					<dd class="font-semibold">{mine(bag)}</dd>
				</div>
				<div>
					<dt class="text-muted">Paid by</dt>
					<dd class="font-semibold">{paidBy(bag)}</dd>
				</div>
			</dl>

			<Rating
				value={bag.my_rating}
				average={bag.avg_rating}
				label={`Rate ${bag.name}`}
				onrate={(r: number) => rate(bag, r)}
			/>

			{#if confirming === bag.id}
				<div class="flex flex-col gap-3 squircle-box bg-surface2 p-4">
					<p class="text-sm leading-relaxed">
						Is it empty? Its cost is then split by the shots each person logged, and the price per
						shot is fixed.
					</p>
					<div class="flex gap-2">
						<button type="button" class={ui.secondary} onclick={() => (confirming = null)}>
							Not yet
						</button>
						<button type="button" class={ui.primary} disabled={busy} onclick={() => finish(bag)}>
							Finish bag
						</button>
					</div>
				</div>
			{:else}
				<div class="flex flex-wrap items-center gap-x-4">
					<button type="button" class={ui.link} onclick={() => (confirming = bag.id)}>
						Bag is empty
					</button>
					{#if Number(bag.units_logged) === 0 && (bag.paid_by_me || group.isTreasurer)}
						<button
							type="button"
							class={[ui.link, 'text-muted']}
							disabled={busy}
							onclick={() => remove(bag)}
						>
							Remove (added by mistake)
						</button>
					{/if}
				</div>
			{/if}
		</article>
	{/each}

	{#if coffee.finishedBags.length > 0}
		<section class="flex flex-col gap-2" aria-labelledby="finished">
			<h2 id="finished" class={ui.label}>Finished</h2>
			<ul class="flex flex-col">
				{#each coffee.finishedBags as bag (bag.id)}
					<li class="flex flex-col gap-1 border-b border-line py-3 last:border-0">
						<div class="flex items-baseline justify-between gap-3">
							<span class="truncate font-semibold">{bag.name}</span>
							<span class="shrink-0 text-sm text-muted">
								{bag.finished_at ? dateFormat.format(new Date(bag.finished_at)) : ''}
							</span>
						</div>
						<p class="text-sm text-muted">
							{perShot(bag)} per shot · your coffees: {mine(bag)}
							{#if bag.avg_rating}· ★ {bag.avg_rating}{/if}
						</p>
						{#if group.isTreasurer}
							<button
								type="button"
								class={[ui.link, 'self-start text-sm text-muted']}
								disabled={busy}
								onclick={() => reopen(bag)}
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
