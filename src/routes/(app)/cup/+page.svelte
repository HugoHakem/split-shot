<script lang="ts">
	import { resolve } from '$app/paths';
	import Cup from '#lib/components/Cup.svelte';
	import Cycle from '#lib/components/Cycle.svelte';
	import { coffee, type Supply } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { pot } from '#lib/pot.svelte.js';
	import { ui } from '#lib/ui.js';
	import { cubicOut } from 'svelte/easing';

	const SIZES = [
		{ value: '1', label: 'single' },
		{ value: '2', label: 'double' }
	];

	let units = $state<1 | 2>(2);
	let pour = $state(0);
	let milkPour = $state(0);
	let error = $state<string | null>(null);
	let undoing = $state(false);
	// Milk with none on the shelf: say so where the tap happened, instead of nagging up front.
	let noMilk = $state(false);

	const currency = $derived(group.group?.currency ?? 'GBP');
	const bag = $derived(coffee.current('beans'));
	const milk = $derived(coffee.current('milk'));
	const openBags = $derived(coffee.open('beans'));
	const openMilks = $derived(coffee.open('milk'));
	const asOptions = (list: Supply[]) => list.map((s) => ({ value: s.id, label: s.name }));

	// One tap = one coffee; a double uses twice the beans, so it costs twice a single.
	const count = $derived(coffee.coffees.length);
	const doubles = $derived(coffee.coffees.filter((l) => l.units === 2).length);
	const singles = $derived(count - doubles);
	const milks = $derived(coffee.milks.length);
	/** "a double", "2 singles"… */
	const some = (n: number, word: string) => (n === 1 ? `a ${word}` : `${n} ${word}s`);
	/** What today's count is made of, in words: "a double, 2 singles and 1 milk". */
	const detail = $derived.by(() => {
		const parts = [
			doubles && some(doubles, 'double'),
			singles && some(singles, 'single'),
			milks && `${milks} milk${milks > 1 ? 's' : ''}`
		].filter((p): p is string => Boolean(p));
		return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
	});
	const latest = $derived(coffee.today[0]);

	// The count rolls like a counter: up when a coffee is logged, down on Undo. Not when the
	// page first loads its numbers (0 → today's count), only once they're there.
	let rollDir = 0;
	let rollFrom = 0;
	let rollReady = false;
	$effect.pre(() => {
		const n = count;
		rollDir = rollReady ? Math.sign(n - rollFrom) : 0;
		rollFrom = n;
		rollReady = coffee.loaded;
	});
	/** As the words in Cycle: the new count rises in, the old one slips away a little faster
	 *  (the other way round on Undo). Opacity only with reduced motion. */
	function roll(_node: Element, { leaving }: { leaving: boolean }) {
		if (rollDir === 0) return { duration: 0 };
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const travel = (leaving ? -rollDir : rollDir) * 70;
		return {
			duration: leaving ? 160 : 220,
			easing: cubicOut,
			css: (t: number) =>
				still
					? `opacity: ${t}`
					: `opacity: ${t}; transform: translateY(${(1 - t) * travel}%); filter: blur(${(1 - t) * 2}px)`
		};
	}

	// The chip says what the Pot or Balance page says: with a pot, credit left (counting the open
	// bag); without one, where you stand on finished bags, payments on their way included.
	const credit = $derived(
		group.hasPot ? (coffee.balance?.credit_cents ?? 0) : (pot.myPosition ?? 0)
	);
	const showBalance = $derived(group.hasPot ? coffee.balance !== null : pot.myPosition !== null);
	$effect(() => {
		// Without a pot, the payments on their way live with the pot's data.
		if (group.group && !group.hasPot) pot.load().catch(() => {});
	});

	const label = $derived(`Log a ${units === 1 ? 'single' : 'double'}`);

	async function act(run: () => Promise<void>) {
		error = null;
		navigator.vibrate?.(12);
		try {
			await run();
		} catch (e) {
			error = errorMessage(e);
		}
	}

	function logShot() {
		pour += 1;
		void act(() => coffee.log(units));
	}

	function logMilk() {
		if (!milk) {
			noMilk = true;
			return;
		}
		noMilk = false;
		milkPour += 1;
		void act(() => coffee.logMilk());
	}

	async function undo() {
		undoing = true;
		error = null;
		try {
			await coffee.undo();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			undoing = false;
		}
	}
</script>

<svelte:head><title>Cup · Split Shot</title></svelte:head>

<div class="flex flex-1 flex-col items-center">
	<!-- Today, as a sentence (with Undo); then where you stand with the pot, as a chip to top up. -->
	<div class="mt-3 flex flex-col items-center text-center">
		<p class="flex items-baseline gap-2.5">
			<!-- A window the digits roll through (old and new share one cell while they swap). -->
			<span
				class="-my-2 inline-grid overflow-hidden py-2 font-display text-[64px] leading-none font-bold tracking-[-0.05em] tabular-nums"
			>
				{#key count}
					<span class="[grid-area:1/1]" in:roll={{ leaving: false }} out:roll={{ leaving: true }}>
						{count}
					</span>
				{/key}
			</span>
			<span class="font-display text-2xl font-semibold tracking-[-0.02em] text-muted">
				{count === 1 ? 'coffee' : 'coffees'} today
			</span>
		</p>
		<!-- What today's count is made of, with Undo beside it: the line is always there (empty
		     before the first log), so logging or undoing never moves the page. -->
		<p class="flex min-h-11 items-center gap-1.5 text-sm text-muted">
			{#if detail}
				<span>{detail}</span>
				{#if latest}
					<span aria-hidden="true">·</span>
					<button
						type="button"
						class="-mx-2 flex min-h-11 press items-center px-2 font-semibold text-accent-text"
						aria-label="Undo last {latest.kind === 'milk' ? 'milk' : 'coffee'}"
						onclick={undo}
						disabled={undoing}
					>
						Undo
					</button>
				{/if}
			{:else}
				&nbsp;
			{/if}
		</p>
		{#if showBalance}
			<a
				href={resolve('/(app)/pot')}
				class={[
					'mt-1 inline-flex min-h-11 press items-center gap-1.5 pill px-4 text-sm no-underline',
					credit < 0 ? 'bg-warn/12 text-warn' : 'bg-surface2 text-muted'
				]}
			>
				{#if credit < 0}
					You owe
					<span class="font-semibold tabular-nums">{formatMoney(-credit, currency)}</span>
				{:else}
					<span class="font-semibold text-text tabular-nums">{formatMoney(credit, currency)}</span>
					{group.hasPot ? 'credit' : 'owed to you'}
				{/if}
				<span aria-hidden="true">·</span>
				<span class={['font-semibold', credit >= 0 && 'text-accent-text']}>
					{group.hasPot ? 'Top up' : 'Settle up'}
				</span>
			</a>
		{/if}
	</div>

	<!-- The cup takes the room there is: on a tall phone it gets more air around it. -->
	<div class="flex flex-1 items-center py-6">
		<Cup
			{pour}
			{units}
			{milkPour}
			filled={count > 0}
			latte={latest?.kind === 'milk'}
			{label}
			disabled={!bag}
			onpour={logShot}
		/>
	</div>

	<!-- The choices: the coffee, then the milk, set apart by space alone. -->
	<div class="flex w-full flex-col items-center gap-6 pb-2">
		<!-- What a tap on the cup logs, said as a sentence: its words are the choices, already made. -->
		<div class="flex w-full flex-col items-center gap-0.5 text-center">
			{#if bag}
				<!-- Always two lines, so a tap that changes a word never reflows the sentence. -->
				<p class="flex max-w-full flex-col items-center gap-1 text-sm text-muted">
					<span class="inline-flex items-center gap-x-1.5">
						Tap the cup for a
						<Cycle
							name="Shot size"
							value={String(units)}
							options={SIZES}
							onchange={(v: string) => (units = v === '1' ? 1 : 2)}
						/>
					</span>
					<span class="inline-flex max-w-full items-center gap-x-1.5">
						of
						{#if openBags.length > 1}
							<Cycle
								name="Beans"
								stack
								value={bag.id}
								options={asOptions(openBags)}
								onchange={(id: string) => coffee.choose('beans', id)}
							/>
						{:else}
							<span class="font-semibold text-text">{bag.name}</span>
						{/if}
					</span>
				</p>
				{#if coffee.lastBeans}
					<!-- Stock, said quietly: what's in the grinder is all that's left. -->
					<p class="flex items-center text-xs text-muted">
						The last beans are in the grinder ·&nbsp;<a
							href={resolve('/(app)/shelf/new')}
							class={[ui.link, 'text-xs']}
						>
							Add the next bag
						</a>
					</p>
				{/if}
			{:else if coffee.loaded}
				<p class="flex min-h-11 items-center text-sm text-muted">
					No open bag of beans.&nbsp;<a href={resolve('/(app)/shelf/new')} class={ui.link}>
						Add one
					</a>
				</p>
			{/if}
		</div>

		<!-- Milk is its own log, with its own carton. -->
		<div class="flex w-full flex-col items-center gap-1 text-center">
			<div class="flex max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-sm">
				<button
					type="button"
					onclick={logMilk}
					aria-label={milk ? `Add milk (${milk.name})` : 'Add milk (none on the shelf)'}
					class={[
						'relative isolate flex min-h-13 press items-center gap-1.5 overflow-hidden pill border border-line px-4 text-sm font-medium text-text',
						!milk && 'opacity-50'
					]}
				>
					<!-- Each portion: a wave of milk rises through the pill while the carton tips to pour it. -->
					{#key milkPour}
						{#if milkPour}<span class="milk-wave" aria-hidden="true"></span>{/if}
						<svg
							class={[milkPour && 'milk-tip']}
							width="16"
							height="16"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<path d="M8 2h8M9 2v3l-3 4v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9l-3-4V2" /><path
								d="M6 13h12"
							/>
						</svg>
					{/key}
					Add milk
				</button>
				{#if milk && openMilks.length > 1}
					<Cycle
						name="Milk"
						stack
						value={milk.id}
						options={asOptions(openMilks)}
						onchange={(id: string) => coffee.choose('milk', id)}
					/>
				{:else if milk}
					<span class="text-sm font-semibold text-text">{milk.name}</span>
				{/if}
			</div>
			{#if !milk && noMilk}
				<p class="text-sm text-muted" role="status">
					No milk on the shelf.
					<a href="{resolve('/(app)/shelf/new')}?kind=milk" class={ui.link}>Add some</a>
				</p>
			{/if}
		</div>

		{#if error}<p class={[ui.error, 'text-center']} role="alert">{error}</p>{/if}
	</div>
</div>

<style>
	/* A wave of milk: rises from below with a rounded crest, covers the pill, then thins away. */
	.milk-wave {
		position: absolute;
		inset: 100% -12% auto;
		z-index: -1;
		height: 150%;
		border-radius: 50% 50% 0 0 / 28% 28% 0 0;
		background: color-mix(in oklab, var(--c-porcelain) 40%, transparent);
		animation: milk-rise 1000ms ease-out forwards;
	}
	@keyframes milk-rise {
		0% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-82%);
			opacity: 1;
		}
		100% {
			transform: translateY(-86%);
			opacity: 0;
		}
	}
	/* The carton tips forward to pour, and rights itself. */
	.milk-tip {
		transform-origin: 30% 90%;
		animation: milk-tip 620ms var(--ease-in-out);
	}
	@keyframes milk-tip {
		40% {
			transform: rotate(-24deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.milk-wave {
			display: none;
		}
		.milk-tip {
			animation: none;
		}
	}
</style>
