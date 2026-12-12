<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import Rating from '#lib/components/Rating.svelte';
	import TastingNotes from '#lib/components/TastingNotes.svelte';
	import { coffee, tastingNotes, type Supply, type SupplyKind } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const currency = $derived(group.group?.currency ?? 'GBP');

	let confirming = $state<string | null>(null);
	let busy = $state(false);
	let error = $state<string | null>(null);

	const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

	/** Open supplies by kind, the one in use first (the top of its stack). */
	const stacks = $derived(
		(['beans', 'milk'] as const).map((kind) => {
			const current = coffee.current(kind);
			const items = coffee.open(kind);
			return {
				kind,
				items: current ? [current, ...items.filter((s) => s.id !== current.id)] : items
			};
		})
	);

	// ── Stacks: the cards behind the top one sit rotated, like a pile ──
	/** Tilt of the card at each depth, alternating sides. */
	const TILTS = [0, -3.5, 3, -2, 1.5];
	let fanned = $state<Record<SupplyKind, boolean>>({ beans: false, milk: false });
	/**
	 * The cards are named for the view transition only while a stack glides: named
	 * all the time, a page change would lift each one out of the page crossfade
	 * and paint it on its own, over the tab bar.
	 */
	let gliding = $state(false);

	/** Spread a stack into a list, or gather it back; the cards glide between the two. */
	async function toggleStack(kind: SupplyKind) {
		const flip = async () => {
			fanned[kind] = !fanned[kind];
			await tick();
		};
		if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
			void flip();
		} else {
			gliding = true;
			await tick();
			void document.startViewTransition(flip).finished.finally(() => (gliding = false));
		}
	}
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
	const notesOf = tastingNotes;
	const toggleNote = (s: Supply, note: string) =>
		run(() => supabase.rpc('toggle_bean_note', { p_bag: s.id, p_note: note }));
	const removeNote = (s: Supply, note: string) =>
		run(() => supabase.rpc('remove_bean_note', { p_bag: s.id, p_note: note }));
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

	{#each stacks as stack (stack.kind)}
		{#if stack.items.length > 0}
			{@const many = stack.items.length > 1}
			{@const open = fanned[stack.kind] || !many}
			<section class="flex flex-col gap-3" aria-label={stack.kind === 'beans' ? 'Beans' : 'Milk'}>
				<h2 class={ui.label}>
					{stack.kind === 'beans' ? 'Beans' : 'Milk'}{#if many}&nbsp;· {stack.items.length} open{/if}
				</h2>
				<div class={['stack', open ? 'fanned' : 'piled']} style:--behind={stack.items.length - 1}>
					{#each stack.items as s, i (s.id)}
						<div
							class="stack-item"
							style:--i={i}
							style:--tilt="{TILTS[Math.min(i, TILTS.length - 1)]}deg"
							style:view-transition-name={gliding ? `supply-${s.id}` : undefined}
							inert={!open && i > 0}
						>
							{@render supplyCard(s)}
						</div>
					{/each}
				</div>
				{#if many}
					<button
						type="button"
						class="flex min-h-11 press items-center justify-center gap-2 self-center pill border border-line px-4 text-sm font-medium"
						aria-expanded={open}
						onclick={() => toggleStack(stack.kind)}
					>
						{#if open}
							Stack them
						{:else}
							Show all {stack.items.length}
							{stack.kind === 'beans' ? 'bags' : 'milks'}
						{/if}
					</button>
				{/if}
			</section>
		{/if}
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
						{#if notesOf(s).length > 0}
							<p class="text-sm text-muted">
								{notesOf(s)
									.slice(0, 3)
									.map((n) => n.note)
									.join(' · ')}
							</p>
						{/if}
						{#if confirming === `reopen:${s.id}`}
							<div class="mt-2 flex flex-col gap-3 squircle-box bg-surface2 p-4">
								<p class="text-sm leading-relaxed">
									Reopen it? Its split is undone: everyone's share goes back to an estimate until
									it's finished again, and new {unit(s, 2)} may count against it.
								</p>
								<div class="flex gap-2">
									<button type="button" class={ui.secondary} onclick={() => (confirming = null)}>
										Keep it finished
									</button>
									<button
										type="button"
										class={ui.primary}
										disabled={busy}
										onclick={() => reopen(s)}
									>
										Reopen
									</button>
								</div>
							</div>
						{:else if s.can_reopen}
							<button
								type="button"
								class={[ui.link, 'self-start text-sm text-muted']}
								onclick={() => (confirming = `reopen:${s.id}`)}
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

{#snippet supplyCard(s: Supply)}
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
			<TastingNotes
				notes={notesOf(s)}
				disabled={busy}
				ontoggle={(note: string) => toggleNote(s, note)}
				onremove={(note: string) => removeNote(s, note)}
				canEdit={s.can_edit_notes}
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
{/snippet}

<style>
	/*
	 * A stack of supplies: piled, the cards behind the top one sit a little
	 * lower, smaller and tilted, alternating sides, with their content hidden so
	 * only their edges show. Fanned, a plain list. The switch between the two is
	 * a view transition (each card is named), so the cards glide.
	 */
	.stack.piled {
		display: grid;
		padding-bottom: calc(min(var(--behind), 3) * 0.7rem + 0.5rem);
	}
	.stack.piled > .stack-item {
		grid-area: 1 / 1;
		transform-origin: 50% 50%;
		transform: translateY(calc(min(var(--i), 3) * 0.7rem)) rotate(var(--tilt))
			scale(calc(1 - min(var(--i), 3) * 0.015));
	}
	/* The cards behind (--c-pile): lighter than the page in the dark, with a hairline, so their edges read. */
	.stack.piled > .stack-item:not(:first-child) :global(article) {
		background: var(--c-pile);
		box-shadow: inset 0 0 0 1px var(--c-pile-line);
	}
	.stack.piled > .stack-item:not(:first-child) :global(article > *) {
		visibility: hidden;
	}
	.stack.piled > .stack-item:first-child :global(article) {
		box-shadow:
			0 1px 2px rgb(30 14 4 / 0.12),
			0 10px 24px rgb(30 14 4 / 0.18);
	}
	.stack.fanned {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}
	/* The top card stays on top in both layouts, so while the cards glide the
	   others tuck under it (the transition keeps this painting order). */
	.stack-item {
		z-index: calc(10 - var(--i));
		view-transition-class: shelf-card;
	}
</style>
