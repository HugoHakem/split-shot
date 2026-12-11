<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { coffee } from '#lib/coffee.svelte.js';
	import { errorMessage, parseMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const WEIGHTS = [250, 500, 1000];

	let name = $state('');
	let roaster = $state('');
	let origin = $state('');
	let weight = $state(250);
	let price = $state('');
	// Pot money by default for whoever runs the pot; everyone else records a bag they paid for.
	let fromPot = $state(group.isTreasurer);
	let busy = $state(false);
	let error = $state<string | null>(null);

	const currencySymbol = $derived(
		new Intl.NumberFormat(undefined, {
			style: 'currency',
			currency: group.group?.currency ?? 'GBP'
		})
			.formatToParts(0)
			.find((p) => p.type === 'currency')?.value ?? ''
	);
	const shots = $derived(Math.floor(weight / Number(group.group?.grams_per_unit ?? 8)));

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const cents = parseMoney(price);
		if (!cents) {
			error = 'Enter the price, for example 18.50.';
			return;
		}
		busy = true;
		error = null;
		try {
			const { error: rpcError } = await supabase.rpc('add_bean_bag', {
				p_name: name,
				p_weight_grams: weight,
				p_price_cents: cents,
				p_paid_from_pot: fromPot,
				p_roaster: roaster || undefined,
				p_origin: origin || undefined
			});
			if (rpcError) throw rpcError;
			await coffee.load();
			await goto(resolve('/(app)/bags'), { replace: true });
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Add a bag · Split Shot</title></svelte:head>

<form class="flex flex-1 flex-col gap-5 py-6" onsubmit={save}>
	<div class="flex items-center gap-2">
		<a
			href={resolve('/(app)/bags')}
			class="-ml-2 flex size-11 items-center justify-center rounded-full text-muted"
		>
			<svg
				width="22"
				height="22"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M15 18l-6-6 6-6" />
			</svg>
			<span class="sr-only">Back to bags</span>
		</a>
		<h1 class="font-display text-[34px] leading-none font-extrabold tracking-[-0.03em]">
			Add a bag
		</h1>
	</div>

	<label class="flex flex-col gap-2">
		<span class={ui.label}>Name</span>
		<input
			class={ui.input}
			name="name"
			bind:value={name}
			required
			maxlength="80"
			placeholder="Gichathaini"
			autocomplete="off"
		/>
	</label>

	<div class="grid grid-cols-2 gap-3">
		<label class="flex flex-col gap-2">
			<span class={ui.label}>Roaster</span>
			<input
				class={ui.input}
				name="roaster"
				bind:value={roaster}
				maxlength="80"
				placeholder="Optional"
			/>
		</label>
		<label class="flex flex-col gap-2">
			<span class={ui.label}>Origin</span>
			<input
				class={ui.input}
				name="origin"
				bind:value={origin}
				maxlength="80"
				placeholder="Optional"
			/>
		</label>
	</div>

	<fieldset class="flex flex-col gap-2">
		<legend class={[ui.label, 'mb-2']}>Weight</legend>
		<div class="flex gap-2">
			{#each WEIGHTS as w (w)}
				<button
					type="button"
					aria-pressed={weight === w}
					onclick={() => (weight = w)}
					class={[
						'min-h-11 flex-1 rounded-full border text-sm font-semibold',
						weight === w ? 'border-accent bg-accent text-on-accent' : 'border-line text-muted'
					]}
				>
					{w >= 1000 ? `${w / 1000} kg` : `${w} g`}
				</button>
			{/each}
			<label class="flex-1">
				<span class="sr-only">Other weight in grams</span>
				<input
					class="min-h-11 w-full rounded-full border border-line bg-surface px-3 text-center text-sm text-text focus:border-accent focus:outline-none"
					name="weight"
					type="number"
					min="50"
					max="5000"
					step="1"
					inputmode="numeric"
					placeholder="… g"
					value={WEIGHTS.includes(weight) ? '' : weight}
					oninput={(e) => {
						const v = Number(e.currentTarget.value);
						if (v >= 50) weight = v;
					}}
				/>
			</label>
		</div>
		<p class="text-sm text-muted">About {shots} single shots.</p>
	</fieldset>

	<label class="flex flex-col gap-2">
		<span class={ui.label}>Price</span>
		<div class="relative">
			<span class="pointer-events-none absolute inset-y-0 left-4 flex items-center text-muted">
				{currencySymbol}
			</span>
			<input
				class={[ui.input, 'pl-9']}
				name="price"
				bind:value={price}
				required
				inputmode="decimal"
				placeholder="18.50"
				autocomplete="off"
			/>
		</div>
	</label>

	<fieldset class="flex flex-col gap-2">
		<legend class={[ui.label, 'mb-2']}>Paid with</legend>
		<label
			class={[
				'flex min-h-14 items-center gap-3 rounded-2xl border px-4',
				fromPot ? 'border-accent bg-surface2' : 'border-line',
				!group.isTreasurer && 'opacity-50'
			]}
		>
			<input
				type="radio"
				name="paid"
				checked={fromPot}
				disabled={!group.isTreasurer}
				onchange={() => (fromPot = true)}
				class="accent-(--c-accent)"
			/>
			<span class="flex-1">
				<span class="font-medium">Money from the pot</span>
				{#if !group.isTreasurer}
					<span class="block text-xs text-muted">
						Only {group.treasurer?.display_name ?? 'whoever runs the pot'} can spend pot money
					</span>
				{/if}
			</span>
		</label>
		<label
			class={[
				'flex min-h-14 items-center gap-3 rounded-2xl border px-4',
				!fromPot ? 'border-accent bg-surface2' : 'border-line'
			]}
		>
			<input
				type="radio"
				name="paid"
				checked={!fromPot}
				onchange={() => (fromPot = false)}
				class="accent-(--c-accent)"
			/>
			<span class="flex-1">
				<span class="font-medium">I paid for it myself</span>
				<span class="block text-xs text-muted">You get it back as credit</span>
			</span>
		</label>
	</fieldset>

	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	<button type="submit" class={[ui.primary, 'mt-auto']} disabled={busy}>
		{busy ? 'Adding…' : 'Add bag'}
	</button>
</form>
