<script lang="ts">
	import Cup from '#lib/components/Cup.svelte';

	// Phase 1: the cup works locally. Logging to the database arrives with the schema (phase 4).
	let units = $state<1 | 2>(2);
	let milk = $state(false);
	let shots = $state(0);
	let pour = $state(0);

	const label = $derived(
		`Log a ${units === 1 ? 'single' : 'double'}${milk ? ' with milk' : ' shot'}`
	);

	function logShot() {
		shots += units;
		pour += 1;
		navigator.vibrate?.(12);
	}
</script>

<svelte:head><title>Cup · Split Shot</title></svelte:head>

<div class="flex flex-1 flex-col items-center">
	<div class="mt-6 flex flex-col items-center gap-1.5">
		<span class="text-[13px] font-semibold tracking-wide text-muted uppercase">This session</span>
		<span
			class="font-display text-[88px] leading-[0.95] font-extrabold tracking-[-0.05em] tabular-nums"
		>
			{shots}
		</span>
		<span class="text-sm text-muted">shots · not saved yet</span>
	</div>

	<div class="mt-7">
		<Cup {pour} {units} {milk} {label} onpour={logShot} />
	</div>

	<div class="mt-6 flex items-center gap-2.5">
		<div
			role="group"
			aria-label="Shot size"
			class="grid w-[200px] grid-cols-2 rounded-full bg-surface2 p-1"
		>
			<button
				type="button"
				aria-pressed={units === 1}
				onclick={() => (units = 1)}
				class={[
					'min-h-11 rounded-full text-sm font-semibold',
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
					'min-h-11 rounded-full text-sm font-semibold',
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
				'flex min-h-13 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold',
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
</div>
