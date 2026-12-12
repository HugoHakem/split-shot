<script lang="ts">
	import { resolve } from '$app/paths';
	import Cup from '#lib/components/Cup.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import { coffee } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { TAPPED } from '#lib/onboarding.js';
	import { ui } from '#lib/ui.js';

	const SIZES = [
		{ value: 1, label: 'Single' },
		{ value: 2, label: 'Double' }
	] as const;

	let units = $state<1 | 2>(2);
	let pour = $state(0);
	let milkPour = $state(0);
	let error = $state<string | null>(null);
	let undoing = $state(false);
	// Milk with none on the shelf: say so where the tap happened, instead of nagging up front.
	let noMilk = $state(false);
	// Until this phone has logged a coffee, the line under the count says how.
	let tapped = $state(localStorage.getItem(TAPPED) !== null);

	const currency = $derived(group.group?.currency ?? 'GBP');
	const bag = $derived(coffee.current('beans'));
	const milk = $derived(coffee.current('milk'));
	const openBags = $derived(coffee.open('beans'));
	const openMilks = $derived(coffee.open('milk'));
	const asOptions = (list: typeof openBags) => list.map((s) => ({ value: s.id, label: s.name }));

	// One tap = one coffee; a double uses twice the beans, so it costs twice a single.
	const count = $derived(coffee.coffees.length);
	const doubles = $derived(coffee.coffees.filter((l) => l.units === 2).length);
	const singles = $derived(count - doubles);
	const milks = $derived(coffee.milks.length);
	const summary = $derived(
		count === 0 && !tapped && bag
			? 'tap the cup for your first coffee'
			: [
					count === 1 ? 'coffee' : 'coffees',
					doubles && `${doubles} double${doubles > 1 ? 's' : ''}`,
					singles && `${singles} single${singles > 1 ? 's' : ''}`,
					milks && `${milks} milk${milks > 1 ? 's' : ''}`
				]
					.filter(Boolean)
					.join(' · ')
	);
	const latest = $derived(coffee.today[0]);

	const credit = $derived(coffee.balance?.credit_cents ?? 0);
	const shotsLeft = $derived(bag ? Math.max(0, bag.expected_units - bag.units_logged) : 0);
	const portionsLeft = $derived(milk ? Math.max(0, milk.expected_units - milk.units_logged) : 0);
	/**
	 * Only worth a mention when it is nearly gone, time to buy the next one: the
	 * last fifth, and at most 5 left (a litre of milk is only about 6 portions).
	 */
	const low = (left: number, expected: number) =>
		left <= Math.min(5, Math.max(1, Math.round(expected / 5)));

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
		if (!tapped) {
			tapped = true;
			localStorage.setItem(TAPPED, '1');
		}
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
	<div class="mt-4 flex flex-col items-center">
		<span class="text-xs font-medium tracking-[0.08em] text-muted uppercase">Today</span>
		<span
			class="mt-1 font-display text-[88px] leading-[0.95] font-bold tracking-[-0.05em] tabular-nums"
		>
			{count}
		</span>
		<span class="mt-2 text-sm text-muted">{summary}</span>
		{#if coffee.balance}
			<p class="mt-2 text-sm text-muted">
				{#if credit < 0}
					You owe the pot
					<span class="font-medium text-text tabular-nums">{formatMoney(-credit, currency)}</span>
				{:else}
					<span class="font-medium text-text tabular-nums">{formatMoney(credit, currency)}</span>
					credit
				{/if}
				·
				<a href={resolve('/(app)/pot')} class={[ui.link, 'text-sm']}>Top up</a>
			</p>
		{/if}
	</div>

	<div class="mt-7">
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

	<div class="mt-6 flex items-center gap-2.5">
		<div class="w-[200px]">
			<Segmented
				label="Shot size"
				options={SIZES}
				value={units}
				onchange={(v) => (units = v as 1 | 2)}
			/>
		</div>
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
			Milk
		</button>
	</div>

	<div class="mt-5 flex w-full flex-col items-center gap-3 text-center">
		{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

		{#if openBags.length > 1 && bag}
			<div class="w-full">
				<Segmented
					label="Beans"
					options={asOptions(openBags)}
					value={bag.id}
					onchange={(id) => coffee.choose('beans', String(id))}
				/>
			</div>
		{/if}
		{#if openMilks.length > 1 && milk}
			<div class="w-full">
				<Segmented
					label="Milk"
					options={asOptions(openMilks)}
					value={milk.id}
					onchange={(id) => coffee.choose('milk', String(id))}
				/>
			</div>
		{/if}

		<div class="flex flex-col items-center gap-0.5">
			{#if bag}
				<a href={resolve('/(app)/shelf')} class="text-sm text-muted no-underline">
					<span class="font-medium text-text">{bag.name}</span>
					{#if bag && low(shotsLeft, bag.expected_units)}
						· nearly finished (~{shotsLeft} left)
					{/if}
				</a>
			{:else if coffee.loaded}
				<p class="text-sm text-muted">
					No open bag of beans.
					<a href={resolve('/(app)/shelf/new')} class={ui.link}>Add one</a>
				</p>
			{/if}
			{#if !milk && noMilk}
				<p class="text-sm text-muted" role="status">
					No milk on the shelf.
					<a href="{resolve('/(app)/shelf/new')}?kind=milk" class={ui.link}>Add some</a>
				</p>
			{/if}
			{#if milk}
				<a href={resolve('/(app)/shelf')} class="text-sm text-muted no-underline">
					<span class="font-medium text-text">{milk.name}</span>
					{#if low(portionsLeft, milk.expected_units)}
						· nearly finished (~{portionsLeft} left)
					{/if}
				</a>
			{/if}
			{#if latest}
				<button
					type="button"
					class={[ui.link, 'text-sm font-medium text-muted']}
					onclick={undo}
					disabled={undoing}
				>
					Undo last {latest.kind === 'milk' ? 'milk' : 'coffee'}
				</button>
			{/if}
		</div>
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
