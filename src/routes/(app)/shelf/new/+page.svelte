<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Segmented from '#lib/components/Segmented.svelte';
	import {
		coffee,
		NOTE_DEFAULTS,
		NOTE_MAX,
		tidyNote,
		type SupplyKind
	} from '#lib/coffee.svelte.js';
	import { errorMessage, parseMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const KINDS = [
		{ value: 'beans', label: 'Beans' },
		{ value: 'milk', label: 'Milk' }
	] as const;
	const SIZES: Record<SupplyKind, { value: number; label: string }[]> = {
		beans: [
			{ value: 250, label: '250 g' },
			{ value: 500, label: '500 g' },
			{ value: 1000, label: '1 kg' }
		],
		milk: [
			{ value: 1000, label: '1 L' },
			{ value: 2000, label: '2 L' },
			{ value: 4000, label: '4 L' }
		]
	};

	const initialKind: SupplyKind = page.url.searchParams.get('kind') === 'milk' ? 'milk' : 'beans';
	let kind = $state<SupplyKind>(initialKind);

	let name = $state('');
	let roaster = $state('');
	let origin = $state('');
	/** The tasting notes printed on the bag (beans), five at most. */
	let notes = $state<string[]>([]);
	let noteWord = $state('');
	const noteChoices = $derived([
		...NOTE_DEFAULTS,
		...notes.filter((n) => !NOTE_DEFAULTS.includes(n))
	]);
	const label = (note: string) => note.charAt(0).toUpperCase() + note.slice(1);
	function toggleNote(note: string) {
		if (notes.includes(note)) notes = notes.filter((n) => n !== note);
		else if (notes.length < NOTE_MAX) notes = [...notes, note];
	}
	function addNote() {
		const note = tidyNote(noteWord);
		if (note && !notes.includes(note) && notes.length < NOTE_MAX) notes = [...notes, note];
		noteWord = '';
	}
	let size = $state(SIZES[initialKind][0].value);
	const presets = $derived(SIZES[kind]);
	const isPreset = $derived(presets.some((p) => p.value === size));

	function pickKind(k: SupplyKind) {
		kind = k;
		size = SIZES[k][0].value;
	}
	let price = $state('');
	// Pot money by default for whoever runs the pot; everyone else records a bag they paid for.
	let fromPot = $state(group.isTreasurer);
	let busy = $state(false);
	let error = $state<string | null>(null);

	/** Bags emptied into the grinder: a new bag waits until they're ground, unless the grinder is empty. */
	const grinder = $derived(coffee.inGrinder);
	const grinderNames = $derived(
		new Intl.ListFormat(undefined, { type: 'conjunction' }).format(grinder.map((s) => s.name))
	);
	let grinderEmpty = $state(false);

	const currencySymbol = $derived(
		new Intl.NumberFormat(undefined, {
			style: 'currency',
			currency: group.group?.currency ?? 'GBP'
		})
			.formatToParts(0)
			.find((p) => p.type === 'currency')?.value ?? ''
	);
	const yieldText = $derived(
		kind === 'beans'
			? `About ${Math.floor(size / Number(group.group?.grams_per_unit ?? 9))} single shots.`
			: `About ${Math.floor(size / (group.group?.ml_per_portion ?? 150))} milky coffees.`
	);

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
			const { error: rpcError } = await supabase.rpc('add_supply', {
				p_kind: kind,
				p_name: name,
				p_size: size,
				p_price_cents: cents,
				p_paid_from_pot: fromPot,
				p_roaster: (kind === 'beans' && roaster) || undefined,
				p_origin: (kind === 'beans' && origin) || undefined,
				p_notes: kind === 'beans' && notes.length > 0 ? notes : undefined
			});
			if (rpcError) throw rpcError;
			// The grinder ran dry: what was in it is finished, split by what each person logged.
			if (kind === 'beans' && grinderEmpty) {
				for (const s of grinder) {
					const { error: finishError } = await supabase.rpc('finish_supply', { p_supply: s.id });
					if (finishError) throw finishError;
				}
			}
			await coffee.load();
			await goto(resolve('/(app)/shelf'), { replace: true });
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Add to the shelf · Split Shot</title></svelte:head>

<form class="flex flex-1 flex-col gap-5 py-6" onsubmit={save}>
	<div class="flex items-center gap-2">
		<a
			href={resolve('/(app)/shelf')}
			class="-ml-2 flex size-11 press items-center justify-center rounded-full text-muted"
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
			<span class="sr-only">Back to the shelf</span>
		</a>
		<h1 class="font-display text-[34px] leading-none font-bold tracking-[-0.03em]">
			{kind === 'beans' ? 'Add a bag' : 'Add milk'}
		</h1>
	</div>

	<Segmented
		label="What"
		options={KINDS}
		value={kind}
		onchange={(v) => pickKind(v as SupplyKind)}
	/>

	<label class="flex flex-col gap-2">
		<span class={ui.label}>Name</span>
		<input
			class={ui.input}
			name="name"
			bind:value={name}
			required
			maxlength="40"
			placeholder={kind === 'beans' ? 'Gichathaini' : 'Oat, whole, semi…'}
			autocomplete="off"
		/>
	</label>

	{#if kind === 'beans'}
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

		<!-- The notes printed on the bag: members can then say they taste them too. -->
		<fieldset class="flex flex-col gap-2">
			<legend class={[ui.label, 'mb-2']}>Tasting notes on the bag</legend>
			<div class="flex flex-wrap gap-2">
				{#each noteChoices as n (n)}
					{@const picked = notes.includes(n)}
					<button
						type="button"
						class={[
							'flex min-h-11 press items-center pill border px-3 text-sm font-medium',
							picked ? 'border-accent bg-accent text-on-accent' : 'border-line text-muted'
						]}
						aria-pressed={picked}
						disabled={!picked && notes.length >= NOTE_MAX}
						onclick={() => toggleNote(n)}
					>
						{label(n)}
					</button>
				{/each}
			</div>
			{#if notes.length < NOTE_MAX}
				<div class="flex items-center gap-2">
					<label class="min-w-0 flex-1">
						<span class="sr-only">Another note</span>
						<input
							class="min-h-11 w-full squircle border border-line bg-surface px-3 text-base"
							name="note"
							placeholder="Another, as printed"
							maxlength="20"
							autocomplete="off"
							bind:value={noteWord}
							onkeydown={(e) => {
								if (e.key === 'Enter') {
									e.preventDefault();
									addNote();
								}
							}}
						/>
					</label>
					<button
						type="button"
						class="min-h-11 pill border border-line px-4 text-sm font-semibold disabled:opacity-50"
						disabled={tidyNote(noteWord) === null}
						onclick={addNote}
					>
						Add
					</button>
				</div>
			{/if}
			<p class="text-sm text-muted">
				Optional, up to {NOTE_MAX}. Everyone can then tap the ones they taste{notes.length <
				NOTE_MAX
					? ', or add their own while there’s room'
					: ''}.
			</p>
		</fieldset>
	{/if}

	<fieldset class="flex flex-col gap-2">
		<legend class={[ui.label, 'mb-2']}>{kind === 'beans' ? 'Weight' : 'Volume'}</legend>
		<Segmented
			label={kind === 'beans' ? 'Weight' : 'Volume'}
			options={presets}
			value={isPreset ? size : null}
			onchange={(v) => (size = Number(v))}
		>
			<label>
				<span class="sr-only">
					{kind === 'beans' ? 'Other weight in grams' : 'Other volume in ml'}
				</span>
				<input
					class={[
						'min-h-11 w-full pill bg-transparent px-2 text-center text-sm text-text placeholder:text-muted focus:bg-raised focus:outline-none',
						!isPreset && 'bg-raised font-semibold'
					]}
					name="size"
					type="number"
					min="50"
					max="10000"
					step="1"
					inputmode="numeric"
					placeholder={kind === 'beans' ? '… g' : '… ml'}
					value={isPreset ? '' : size}
					oninput={(e) => {
						const v = Number(e.currentTarget.value);
						if (v >= 50) size = v;
					}}
				/>
			</label>
		</Segmented>
		<p class="text-sm text-muted">{yieldText}</p>
	</fieldset>

	{#if kind === 'beans' && grinder.length > 0}
		<fieldset class="flex flex-col gap-2">
			<legend class={[ui.label, 'mb-2']}>{grinderNames} in the grinder</legend>
			<Segmented
				label="The grinder"
				options={[
					{ value: 'left', label: 'Some left' },
					{ value: 'empty', label: 'It’s empty' }
				]}
				value={grinderEmpty ? 'empty' : 'left'}
				onchange={(v) => (grinderEmpty = v === 'empty')}
			/>
			<p class="text-sm text-muted">
				{grinderEmpty
					? `${grinderNames} will be finished, and the coffees from now on count against this bag.`
					: `Coffees keep counting against ${grinderNames} until the grinder is empty.`}
			</p>
		</fieldset>
	{/if}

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
				placeholder={kind === 'beans' ? '18.50' : '1.80'}
				autocomplete="off"
			/>
		</div>
	</label>

	{#if group.hasPot}
		<fieldset class="flex flex-col gap-2">
			<legend class={[ui.label, 'mb-2']}>Paid with</legend>
			<label
				class={[
					'flex min-h-14 items-center gap-3 squircle border px-4',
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
					'flex min-h-14 items-center gap-3 squircle border px-4',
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
	{:else}
		<p class="text-sm leading-relaxed text-muted">
			You paid for it: whoever drinks from it pays you back once it's finished (Settle up).
		</p>
	{/if}

	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	<button type="submit" class={[ui.primary, 'mt-auto']} disabled={busy}>
		{busy ? 'Adding…' : kind === 'beans' ? 'Add bag' : 'Add milk'}
	</button>
</form>
