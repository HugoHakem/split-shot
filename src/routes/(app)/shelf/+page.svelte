<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import FinishedBags from '#lib/components/FinishedBags.svelte';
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

	/**
	 * Open supplies by kind, the one in use first (the top of its stack), then the
	 * others in their usual order, going round: the next one forward is always the
	 * one after it (as on the Cup), and the old front goes to the back. Bags
	 * emptied into the grinder have their own section, above.
	 */
	const stacks = $derived(
		(['beans', 'milk'] as const).map((kind) => {
			const items = coffee.open(kind).filter((s) => !s.in_grinder_at);
			const at = Math.max(
				0,
				items.findIndex((s) => s.id === coffee.current(kind)?.id)
			);
			return { kind, items: [...items.slice(at), ...items.slice(0, at)] };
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
	// ── Bringing the next card forward (as the Cup's chips do) ──
	/** The pile being swapped, and its old front card, which keeps its face until it is behind. */
	let swapping = $state<SupplyKind | null>(null);
	let leaving = $state<string | null>(null);
	const SWAP = 420;
	const SWAP_EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
	/** Where a card at a depth lies, as the CSS places it (.stack.piled > .stack-item). */
	const pose = (depth: number) => {
		const d = Math.min(depth, 3);
		return `translateY(${d * 0.7}rem) rotate(${TILTS[Math.min(depth, TILTS.length - 1)]}deg) scale(${1 - d * 0.015})`;
	};
	/** Halfway through a swap: swung out to one side. */
	const swung = (side: number) =>
		`translateX(${side * 28}%) translateY(-6px) rotate(${side * 6}deg) scale(0.98)`;

	/**
	 * The card underneath comes forward and becomes the one in use: it swings out
	 * to one side and down on top, while the front card swings to the other side
	 * and to the back of the pile, and the cards between step forward.
	 * `side`: where the front card goes (-1 left, as after a swipe to the left).
	 */
	async function bringForward(kind: SupplyKind, side = -1, from = 'none') {
		const items = stacks.find((s) => s.kind === kind)?.items ?? [];
		if (items.length < 2 || swapping) return;
		const [outgoing, incoming] = items;
		coffee.choose(kind, incoming.id);
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		swapping = kind;
		leaving = outgoing.id;
		await tick();
		const card = (id: string) => document.querySelector<HTMLElement>(`[data-supply="${id}"]`);
		const timing = { duration: SWAP, easing: SWAP_EASE };
		const runs = [
			card(incoming.id)?.animate(
				[
					{ offset: 0, transform: pose(1), zIndex: 5 },
					{ offset: 0.5, transform: swung(-side), zIndex: 5 },
					{ offset: 0.5001, zIndex: 12 },
					{ offset: 1, zIndex: 12 }
				],
				timing
			),
			card(outgoing.id)?.animate(
				[
					{ offset: 0, transform: from, zIndex: 11 },
					{ offset: 0.5, transform: swung(side), zIndex: 11 },
					{ offset: 0.5001, zIndex: 1 },
					{ offset: 1, zIndex: 1 }
				],
				timing
			)
		];
		await Promise.all(runs.flatMap((r) => (r ? [r.finished.catch(() => {})] : [])));
		swapping = null;
		leaving = null;
	}

	/**
	 * Swipe the front card sideways to bring the next one forward. It follows the
	 * finger; let go past a third of its width (or with a flick) and the cards
	 * swap, otherwise it springs back. Vertical scrolling is left alone.
	 */
	function swipe(kind: SupplyKind) {
		return (node: HTMLElement) => {
			let id: number | null = null;
			let x0 = 0;
			let y0 = 0;
			let t0 = 0;
			let dx = 0;
			let dragging = false;
			const down = (e: PointerEvent) => {
				if (e.button !== 0 || swapping) return;
				id = e.pointerId;
				x0 = e.clientX;
				y0 = e.clientY;
				t0 = performance.now();
				dx = 0;
				dragging = false;
			};
			const move = (e: PointerEvent) => {
				if (e.pointerId !== id) return;
				dx = e.clientX - x0;
				const dy = e.clientY - y0;
				if (!dragging) {
					if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) id = null;
					else if (Math.abs(dx) > 10) {
						dragging = true;
						node.setPointerCapture(e.pointerId);
					}
					return;
				}
				node.style.transform = `translateX(${dx}px) rotate(${dx * 0.03}deg)`;
			};
			const up = (e: PointerEvent) => {
				if (e.pointerId !== id) return;
				id = null;
				if (!dragging) return;
				dragging = false;
				// The drag isn't a tap on whatever it started on.
				node.addEventListener('click', (c) => c.stopPropagation(), { capture: true, once: true });
				const fast = Math.abs(dx) / (performance.now() - t0) > 0.5;
				const from = node.style.transform;
				node.style.transform = '';
				if (Math.abs(dx) > node.offsetWidth / 3 || (fast && Math.abs(dx) > 40)) {
					void bringForward(kind, Math.sign(dx), from);
				} else {
					node.animate([{ transform: from }, { transform: 'none' }], {
						duration: 220,
						easing: 'cubic-bezier(0.23, 1, 0.32, 1)'
					});
				}
			};
			node.addEventListener('pointerdown', down);
			node.addEventListener('pointermove', move);
			node.addEventListener('pointerup', up);
			node.addEventListener('pointercancel', up);
			return () => {
				node.removeEventListener('pointerdown', down);
				node.removeEventListener('pointermove', move);
				node.removeEventListener('pointerup', up);
				node.removeEventListener('pointercancel', up);
			};
		};
	}

	/** Finished supplies, the most recently finished first. */
	const finished = $derived(
		coffee.supplies
			.filter((s) => s.finished_at)
			.sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''))
	);
	/** The history is beans only: cartons come and go too often to be worth keeping in view. */
	const finishedBeans = $derived(finished.filter((s) => s.kind === 'beans'));
	/** The last carton finished, while it can still be reopened (finished by mistake). */
	const lastMilk = $derived(finished.find((s) => s.kind === 'milk' && s.can_reopen));
	const finishedOn = (s: Supply) =>
		s.finished_at
			? new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(
					new Date(s.finished_at)
				)
			: '';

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
	/** The bag is empty but its beans are in the grinder (or, back out: marked by mistake). */
	const toGrinder = (s: Supply, into = true) =>
		run(() => supabase.rpc('set_in_grinder', { p_bag: s.id, p_in: into }));
	const reopen = (s: Supply) => run(() => supabase.rpc('reopen_supply', { p_supply: s.id }));
	const remove = (s: Supply) => run(() => supabase.rpc('void_supply', { p_supply: s.id }));
	const notesOf = tastingNotes;
	const toggleNote = (s: Supply, note: string) =>
		run(() => supabase.rpc('toggle_bean_note', { p_bag: s.id, p_note: note }));
	const removeNote = (s: Supply, note: string) =>
		run(() => supabase.rpc('remove_bean_note', { p_bag: s.id, p_note: note }));
	const rate = (s: Supply, rating: number | null) =>
		run(() => supabase.rpc('rate_bean_bag', { p_bag: s.id, p_rating: rating ?? undefined }));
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
	{:else if coffee.lastBeans}
		<div class={[ui.card, 'flex flex-col items-start gap-3']}>
			<p class="font-semibold">The last beans are in the grinder</p>
			<p class="text-sm leading-relaxed text-muted">
				No bag is left on the shelf. Bought the next one? Add it: it's ground once the grinder is
				empty.
			</p>
			<a href={resolve('/(app)/shelf/new')} class={ui.link}>Add the next bag</a>
		</div>
	{/if}

	{#if coffee.inGrinder.length > 0}
		<section class="flex flex-col gap-3" aria-label="In the grinder">
			<h2 class={ui.label}>In the grinder</h2>
			{#each coffee.inGrinder as s (s.id)}
				{@render supplyCard(s)}
			{/each}
		</section>
	{/if}

	{#each stacks as stack (stack.kind)}
		{#if stack.items.length > 0 || (stack.kind === 'milk' && lastMilk)}
			{@const many = stack.items.length > 1}
			{@const open = fanned[stack.kind] || !many}
			<section class="flex flex-col gap-3" aria-label={stack.kind === 'beans' ? 'Beans' : 'Milk'}>
				<h2 class={ui.label}>
					{stack.kind === 'beans' ? 'Beans' : 'Milk'}{#if many}&nbsp;· {stack.items.length} open{/if}
				</h2>
				{#if stack.items.length > 0}
					<div
						class={['stack', open ? 'fanned' : 'piled', swapping === stack.kind && 'swapping']}
						style:--behind={stack.items.length - 1}
					>
						{#each stack.items as s, i (s.id)}
							<div
								class={['stack-item', leaving === s.id && 'leaving']}
								data-supply={s.id}
								style:--i={i}
								style:--tilt="{TILTS[Math.min(i, TILTS.length - 1)]}deg"
								style:view-transition-name={gliding ? `supply-${s.id}` : undefined}
								inert={!open && i > 0}
								{@attach !open && i === 0 ? swipe(stack.kind) : undefined}
							>
								{@render supplyCard(s)}
							</div>
						{/each}
						{#if !open}
							<!-- The edges of the cards behind: tap them to bring the next one forward. -->
							<button
								type="button"
								class="pile-next"
								aria-label="Bring {stack.items[1].name} forward"
								onclick={() => bringForward(stack.kind)}
							></button>
						{/if}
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
				{/if}
				{#if stack.kind === 'milk' && lastMilk}
					<!-- Milk isn't kept in the history: a carton finished by mistake can be reopened here, while it still can. -->
					{#if confirming === `reopen:${lastMilk.id}`}
						<div class="flex flex-col gap-3 squircle-box bg-surface2 p-4">
							<p class="text-sm leading-relaxed">
								Reopen {lastMilk.name}? Its split is undone: everyone's share goes back to an
								estimate until it's finished again, and new milks may count against it.
							</p>
							<div class="flex gap-2">
								<button type="button" class={ui.secondary} onclick={() => (confirming = null)}>
									Keep it finished
								</button>
								<button
									type="button"
									class={ui.primary}
									disabled={busy}
									onclick={() => reopen(lastMilk)}
								>
									Reopen
								</button>
							</div>
						</div>
					{:else}
						<p class="flex min-h-11 items-center gap-1.5 text-sm text-muted">
							{lastMilk.name} finished {finishedOn(lastMilk)} ·
							<button
								type="button"
								class={[ui.link, 'text-sm']}
								onclick={() => (confirming = `reopen:${lastMilk.id}`)}
							>
								Reopen
							</button>
						</p>
					{/if}
				{/if}
			</section>
		{/if}
	{/each}

	{#if finishedBeans.length > 0}
		<FinishedBags supplies={finishedBeans} {currency} {busy} onreopen={reopen} />
	{/if}
</div>

{#snippet supplyCard(s: Supply)}
	{@const left = Math.max(0, s.expected_units - Number(s.units_logged))}
	<article class={[ui.card, 'flex flex-col gap-4']} aria-label={s.name}>
		<div class="flex items-start justify-between gap-3">
			<div class="min-w-0">
				<span class={ui.label}>
					{#if s.in_grinder_at}
						{s.id === coffee.current('beans')?.id ? 'Now brewing · bag empty' : 'Bag empty'}
					{:else if isBeans(s)}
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
				onrate={(r: number | null) => rate(s, r)}
			/>
			<TastingNotes
				notes={notesOf(s)}
				disabled={busy}
				ontoggle={(note: string) => toggleNote(s, note)}
				onremove={(note: string) => removeNote(s, note)}
				canEdit={s.can_edit_notes}
			/>
		{/if}

		{#if confirming === s.id && isBeans(s) && !s.in_grinder_at}
			<!-- An empty bag isn't always finished: its last beans may be in the grinder's tank. -->
			<div class="flex flex-col gap-3 squircle-box bg-surface2 p-4">
				<p class="text-sm leading-relaxed">
					Are its last beans in the grinder? Then it stays open until they're ground. Once it's
					finished, its cost is split by what each person logged.
				</p>
				<div class="flex flex-col gap-2">
					<button type="button" class={ui.primary} disabled={busy} onclick={() => toGrinder(s)}>
						They're in the grinder
					</button>
					<button type="button" class={ui.secondary} disabled={busy} onclick={() => finish(s)}>
						All ground: finish it
					</button>
					<button
						type="button"
						class={[ui.link, 'self-center text-muted']}
						onclick={() => (confirming = null)}
					>
						Not yet
					</button>
				</div>
			</div>
		{:else if confirming === s.id}
			<div class="flex flex-col gap-3 squircle-box bg-surface2 p-4">
				<p class="text-sm leading-relaxed">
					{s.in_grinder_at ? 'Is the grinder empty?' : 'Is it finished?'} Its cost is then split by what
					each person logged, and the price per {unit(s, 1)} is fixed.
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
					{s.in_grinder_at ? 'Grinder is empty' : isBeans(s) ? 'Bag is empty' : 'Milk is finished'}
				</button>
				{#if s.in_grinder_at}
					<button
						type="button"
						class={[ui.link, 'text-muted']}
						disabled={busy}
						onclick={() => toGrinder(s, false)}
					>
						Undo: still in the bag
					</button>
				{/if}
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
		--pad: calc(min(var(--behind), 3) * 0.7rem + 0.5rem);
		position: relative;
		padding-bottom: var(--pad);
	}
	.stack.piled > .stack-item {
		position: relative;
		transform-origin: 50% 50%;
		transform: translateY(calc(min(var(--i), 3) * 0.7rem)) rotate(var(--tilt))
			scale(calc(1 - min(var(--i), 3) * 0.015));
	}
	/* The cards behind take the front card's size exactly, whatever their own content. */
	.stack.piled > .stack-item:not(:first-child) {
		position: absolute;
		inset: 0 0 var(--pad) 0;
	}
	.stack.piled > .stack-item:not(:first-child) :global(article) {
		height: 100%;
		overflow: hidden;
	}
	/* While cards swap, those between step forward one place. */
	.stack.swapping > .stack-item {
		transition: transform 420ms cubic-bezier(0.65, 0, 0.35, 1);
	}
	/* The tap target over the edges of the cards behind (and a little below, to be easy to hit). */
	.pile-next {
		position: absolute;
		inset: auto 0 -0.75rem 0;
		z-index: 1;
		height: calc(var(--pad) + 1.25rem);
		cursor: pointer;
	}
	/* The front card follows a swipe; vertical scrolling stays the page's. */
	.stack.piled > .stack-item:first-child {
		touch-action: pan-y;
	}
	/* The cards behind (--c-pile): lighter than the page in the dark, with a hairline, so their edges read. */
	.stack.piled > .stack-item:not(:first-child) :global(article) {
		background: var(--c-pile);
		box-shadow: inset 0 0 0 1px var(--c-pile-line);
	}
	.stack.piled > .stack-item:not(:first-child) :global(article > *) {
		visibility: hidden;
	}
	/* The old front card keeps its face while it swings to the back. */
	.stack.piled > .stack-item.leaving :global(article) {
		background: var(--c-surface);
	}
	.stack.piled > .stack-item.leaving :global(article > *) {
		visibility: visible;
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
