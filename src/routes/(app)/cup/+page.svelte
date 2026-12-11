<script lang="ts">
	import { resolve } from '$app/paths';
	import Cup from '#lib/components/Cup.svelte';
	import { coffee } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { ui } from '#lib/ui.js';

	let units = $state<1 | 2>(2);
	let milk = $state(false);
	let pour = $state(0);
	let error = $state<string | null>(null);
	let undoing = $state(false);

	const currency = $derived(group.group?.currency ?? 'GBP');
	const bag = $derived(coffee.openBag);

	// One tap = one coffee; a double uses twice the beans, so it costs twice a single.
	const doubles = $derived(coffee.today.filter((s) => s.units === 2).length);
	const singles = $derived(coffee.today.length - doubles);
	const summary = $derived(
		[
			coffee.today.length === 1 ? 'coffee today' : 'coffees today',
			doubles && `${doubles} double${doubles > 1 ? 's' : ''}`,
			singles && `${singles} single${singles > 1 ? 's' : ''}`
		]
			.filter(Boolean)
			.join(' · ')
	);

	const credit = $derived(coffee.balance?.credit_cents ?? 0);
	const shotsLeft = $derived(bag ? Math.max(0, bag.expected_units - bag.units_logged) : 0);

	const label = $derived(
		`Log a ${units === 1 ? 'single' : 'double'}${milk ? ' with milk' : ' shot'}`
	);

	async function logShot() {
		error = null;
		pour += 1;
		navigator.vibrate?.(12);
		try {
			await coffee.log(units, milk);
		} catch (e) {
			error = errorMessage(e);
		}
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
	<div class="mt-6 flex flex-col items-center gap-1.5">
		<span
			class="font-display text-[88px] leading-[0.95] font-extrabold tracking-[-0.05em] tabular-nums"
		>
			{coffee.today.length}
		</span>
		<span class="text-sm text-muted">{summary}</span>
		{#if coffee.balance}
			<a
				href={resolve('/(app)/pot')}
				class={[
					'mt-1 pill px-3 py-1 text-sm font-semibold no-underline',
					credit < 0 ? 'bg-surface2 text-warn' : 'bg-surface2 text-accent-text'
				]}
			>
				{credit < 0
					? `${formatMoney(-credit, currency)} to top up`
					: `${formatMoney(credit, currency)} credit`}
			</a>
		{/if}
	</div>

	<div class="mt-7">
		<Cup
			{pour}
			{units}
			{milk}
			filled={coffee.today.length > 0}
			{label}
			disabled={!bag}
			onpour={logShot}
		/>
	</div>

	<div class="mt-6 flex items-center gap-2.5">
		<div
			role="group"
			aria-label="Shot size"
			class="grid w-[200px] grid-cols-2 pill bg-surface2 p-1"
		>
			<button
				type="button"
				aria-pressed={units === 1}
				onclick={() => (units = 1)}
				class={[
					'min-h-11 pill text-sm font-semibold',
					units === 1 ? 'bg-accent text-on-accent' : 'text-muted'
				]}
			>
				Single
			</button>
			<button
				type="button"
				aria-pressed={units === 2}
				onclick={() => (units = 2)}
				class={[
					'min-h-11 pill text-sm font-semibold',
					units === 2 ? 'bg-accent text-on-accent' : 'text-muted'
				]}
			>
				Double
			</button>
		</div>
		<button
			type="button"
			aria-pressed={milk}
			onclick={() => (milk = !milk)}
			class={[
				'flex min-h-13 items-center gap-1.5 pill border px-4 text-sm font-semibold',
				milk ? 'border-porcelain bg-porcelain text-on-accent' : 'border-line text-muted'
			]}
		>
			<svg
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
			Milk
		</button>
	</div>

	<div class="mt-5 flex flex-col items-center gap-1 text-center">
		{#if error}<p class={ui.error} role="alert">{error}</p>{/if}
		{#if bag}
			<a href={resolve('/(app)/bags')} class="text-sm text-muted no-underline">
				<span class="font-semibold text-text">{bag.name}</span>
				· ~{shotsLeft} shot{shotsLeft === 1 ? '' : 's'} left
			</a>
		{:else if coffee.loaded}
			<p class="text-sm text-muted">
				No open bag of beans.
				<a href={resolve('/(app)/bags/new')} class={ui.link}>Add one</a>
			</p>
		{/if}
		{#if coffee.today.length > 0}
			<button
				type="button"
				class={[ui.link, 'text-sm text-muted']}
				onclick={undo}
				disabled={undoing}
			>
				Undo last coffee
			</button>
		{/if}
	</div>
</div>
