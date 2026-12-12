<script lang="ts">
	import { resolve } from '$app/paths';
	import Cup from '#lib/components/Cup.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import { coffee } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { ui } from '#lib/ui.js';

	const SIZES = [
		{ value: 1, label: 'Single' },
		{ value: 2, label: 'Double' }
	] as const;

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
			coffee.today.length === 1 ? 'coffee' : 'coffees',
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
	<div class="mt-4 flex flex-col items-center">
		<span class="text-xs font-medium tracking-[0.08em] text-muted uppercase">Today</span>
		<span
			class="mt-1 font-display text-[88px] leading-[0.95] font-bold tracking-[-0.05em] tabular-nums"
		>
			{coffee.today.length}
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
			{milk}
			filled={coffee.today.length > 0}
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
			aria-pressed={milk}
			onclick={() => (milk = !milk)}
			class={[
				'flex min-h-13 press items-center gap-1.5 pill border px-4 text-sm transition-colors',
				milk
					? 'border-raised bg-raised font-semibold text-text'
					: 'border-line font-medium text-muted'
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
				<span class="font-medium text-text">{bag.name}</span>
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
				class={[ui.link, 'text-sm font-medium text-muted']}
				onclick={undo}
				disabled={undoing}
			>
				Undo last coffee
			</button>
		{/if}
	</div>
</div>
