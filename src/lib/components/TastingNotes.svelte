<script lang="ts">
	import type { TastingNote } from '#lib/coffee.svelte.js';
	import { ui } from '#lib/ui.js';

	/**
	 * Tasting notes on a bag of beans: the notes people picked, most picked first,
	 * each a chip you tick or untick; "Add a note" opens the defaults and a field
	 * for your own word (up to 20 letters).
	 */
	interface Props {
		notes: TastingNote[];
		/** Tick or untick a note; resolves once saved. */
		ontoggle: (note: string) => Promise<void>;
		disabled?: boolean;
	}

	let { notes, ontoggle, disabled = false }: Props = $props();

	const DEFAULTS = [
		'chocolate',
		'nutty',
		'caramel',
		'fruity',
		'citrus',
		'floral',
		'bright',
		'smooth',
		'bitter'
	];
	/** The most notes one person can tick on a bag (as in the database). */
	const MAX = 5;

	let open = $state(false);
	let word = $state('');

	const mineCount = $derived(notes.filter((n) => n.mine).length);
	const unused = $derived(DEFAULTS.filter((d) => !notes.some((n) => n.note === d)));
	const full = $derived(mineCount >= MAX);
	/** The word as the database will keep it. */
	const tidy = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
	const valid = $derived(/^\p{L}[\p{L} '-]{0,19}$/u.test(tidy(word)));

	const label = (note: string) => note.charAt(0).toUpperCase() + note.slice(1);

	async function add(event: SubmitEvent) {
		event.preventDefault();
		if (!valid || full) return;
		const note = tidy(word);
		if (notes.some((n) => n.note === note && n.mine)) {
			word = '';
			return;
		}
		await ontoggle(note);
		word = '';
	}
</script>

<div class="flex flex-col gap-2" role="group" aria-label="Tasting notes">
	{#if notes.length > 0 || open}
		<div class="flex flex-wrap gap-2">
			{#each notes as n (n.note)}
				<button
					type="button"
					class={[
						'flex min-h-11 press items-center gap-1.5 pill border px-3 text-sm font-medium',
						n.mine ? 'border-accent bg-accent text-on-accent' : 'border-line'
					]}
					aria-pressed={n.mine}
					disabled={disabled || (!n.mine && full)}
					onclick={() => ontoggle(n.note)}
				>
					{label(n.note)}
					{#if n.count > 1}<span class="tabular-nums opacity-70">{n.count}</span>{/if}
				</button>
			{/each}
			{#if open}
				{#each unused as d (d)}
					<button
						type="button"
						class="flex min-h-11 press items-center pill border border-dashed border-line px-3 text-sm text-muted"
						aria-pressed="false"
						disabled={disabled || full}
						onclick={() => ontoggle(d)}
					>
						{label(d)}
					</button>
				{/each}
			{/if}
		</div>
	{/if}

	{#if open}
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
				disabled={disabled || !valid || full}
			>
				Add
			</button>
		</form>
		<p class="text-xs text-muted">
			{full
				? `That's your ${MAX}: untick one to pick another.`
				: `Up to ${MAX} each. Tap a note again to untick it.`}
		</p>
	{/if}

	<button
		type="button"
		class={[ui.link, 'self-start text-sm']}
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		{open ? 'Done' : notes.length > 0 ? 'Add a note' : 'Add tasting notes'}
	</button>
</div>
