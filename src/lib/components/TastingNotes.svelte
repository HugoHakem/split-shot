<script lang="ts">
	import {
		NOTE_DEFAULTS,
		NOTE_MAX as MAX,
		tidyNote,
		type TastingNote
	} from '#lib/coffee.svelte.js';
	import { ui } from '#lib/ui.js';

	/**
	 * A bag's tasting notes: five at most, those printed on the bag (marked) and
	 * words members added, most picked first. Tapping a note says you taste it
	 * too; tap again to take it back. While the bag has room, "Add a note" offers
	 * the defaults and a field for your own word (up to 20 letters). The owner and
	 * whoever added the bag can remove notes ("Edit").
	 */
	interface Props {
		notes: TastingNote[];
		/** Pick or unpick a note (adding it when new); resolves once saved. */
		ontoggle: (note: string) => Promise<void>;
		/** Remove a note from the bag, with everyone's picks of it. */
		onremove?: (note: string) => Promise<void>;
		/** Whether this member may remove notes. */
		canEdit?: boolean;
		disabled?: boolean;
	}

	let { notes, ontoggle, onremove, canEdit = false, disabled = false }: Props = $props();

	let open = $state(false);
	let editing = $state(false);
	/** The add panel shows while asked for and the bag has room (it closes itself once full). */
	const adding = $derived(open && !editing && notes.length < MAX);
	let word = $state('');

	const full = $derived(notes.length >= MAX);
	const unused = $derived(NOTE_DEFAULTS.filter((d) => !notes.some((n) => n.note === d)));
	const valid = $derived(tidyNote(word) !== null);

	const label = (note: string) => note.charAt(0).toUpperCase() + note.slice(1);

	async function add(event: SubmitEvent) {
		event.preventDefault();
		if (!valid || full) return;
		const note = tidyNote(word);
		if (!note) return;
		word = '';
		const known = notes.find((n) => n.note === note);
		if (known?.mine) return;
		await ontoggle(note);
	}
</script>

<div class="flex flex-col gap-2" role="group" aria-label="Tasting notes">
	{#if notes.length > 0 || open}
		<div class="flex flex-wrap gap-2">
			{#each notes as n (n.note)}
				{#if editing}
					<button
						type="button"
						class="flex min-h-11 press items-center gap-1.5 pill border border-line px-3 text-sm font-medium"
						aria-label="Remove {label(n.note)}"
						{disabled}
						onclick={() => onremove?.(n.note)}
					>
						{label(n.note)}
						<svg
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2.4"
							stroke-linecap="round"
							aria-hidden="true"
						>
							<path d="M6 6l12 12M18 6 6 18" />
						</svg>
					</button>
				{:else}
					<button
						type="button"
						class={[
							'flex min-h-11 press items-center gap-1.5 pill border px-3 text-sm font-medium',
							n.mine ? 'border-accent bg-accent text-on-accent' : 'border-line'
						]}
						aria-pressed={n.mine}
						aria-label="{label(n.note)}{n.on_bag ? ', on the bag' : ''}{n.count
							? `, ${n.count} ${n.count === 1 ? 'taster' : 'tasters'}`
							: ''}"
						{disabled}
						onclick={() => ontoggle(n.note)}
					>
						{#if n.on_bag}
							<!-- Printed on the bag: the Shelf's bag. -->
							<svg
								width="13"
								height="13"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								class="opacity-70"
								aria-hidden="true"
							>
								<path d="M7 3h10l1 4v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7z" /><path d="M6 7h12" />
							</svg>
						{/if}
						{label(n.note)}
						{#if n.count > 0}<span class="tabular-nums opacity-70">{n.count}</span>{/if}
					</button>
				{/if}
			{/each}
			{#if adding}
				{#each unused as d (d)}
					<button
						type="button"
						class="flex min-h-11 press items-center pill border border-dashed border-line px-3 text-sm text-muted"
						aria-label="Add {label(d)}"
						{disabled}
						onclick={() => ontoggle(d)}
					>
						{label(d)}
					</button>
				{/each}
			{/if}
		</div>
	{/if}

	{#if adding}
		<form class="flex items-center gap-2" onsubmit={add}>
			<label class="min-w-0 flex-1">
				<span class="sr-only">Your own note</span>
				<input
					class="min-h-11 w-full squircle border border-line bg-surface px-3 text-base"
					name="note"
					placeholder="Your own word"
					maxlength="20"
					autocomplete="off"
					bind:value={word}
				/>
			</label>
			<button
				type="submit"
				class="min-h-11 pill bg-accent px-4 text-sm font-semibold text-on-accent disabled:opacity-50"
				disabled={disabled || !valid}
			>
				Add
			</button>
		</form>
	{/if}

	{#if notes.length > 0 && !editing}
		<p class="text-xs text-muted">
			{full
				? `Five notes on this bag: tap the ones you taste.`
				: `Tap a note you taste too. ${MAX - notes.length} more can be added.`}
		</p>
	{/if}

	<div class="flex gap-4">
		{#if !full && !editing}
			<button
				type="button"
				class={[ui.link, 'text-sm']}
				aria-expanded={adding}
				onclick={() => (open = !adding)}
			>
				{adding ? 'Done' : notes.length > 0 ? 'Add a note' : 'Add tasting notes'}
			</button>
		{/if}
		{#if canEdit && notes.length > 0 && !adding}
			<button
				type="button"
				class={[ui.link, 'text-sm text-muted']}
				aria-pressed={editing}
				onclick={() => {
					editing = !editing;
					open = false;
				}}
			>
				{editing ? 'Done' : 'Remove notes'}
			</button>
		{/if}
	</div>
</div>
