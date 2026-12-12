<script lang="ts">
	interface Props {
		/** The caller's rating, 1–5, or null. */
		value: number | null;
		/** The group's average, shown when the caller has not rated. */
		average?: number | null;
		label: string;
		/** A new rating, or null when the caller taps their own rating again (to take it back). */
		onrate?: (rating: number | null) => void;
	}

	let { value, average = null, label, onrate }: Props = $props();

	const shown = $derived(value ?? Math.round(average ?? 0));
</script>

<div role="group" aria-label={label} class="flex items-center">
	{#each [1, 2, 3, 4, 5] as star (star)}
		<button
			type="button"
			class="-mx-0.5 flex size-11 press items-center justify-center disabled:cursor-default"
			aria-label={value === star ? `${star} out of 5 (tap again to remove)` : `${star} out of 5`}
			aria-pressed={value === star}
			disabled={!onrate}
			onclick={() => onrate?.(value === star ? null : star)}
		>
			<svg
				width="22"
				height="22"
				viewBox="0 0 24 24"
				aria-hidden="true"
				class={star <= shown && value ? 'text-accent' : 'text-muted'}
			>
				<path
					fill={star <= shown ? 'currentColor' : 'none'}
					stroke="currentColor"
					stroke-width="1.4"
					stroke-linejoin="round"
					d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"
				/>
			</svg>
		</button>
	{/each}
</div>
