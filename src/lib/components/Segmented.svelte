<script lang="ts">
	import type { Snippet } from 'svelte';

	type Value = string | number;

	/**
	 * A row of options with one raised pill that slides to the chosen one.
	 * `children`, if given, fills one extra cell at the end (e.g. an "Other" field);
	 * when `value` matches no option the pill hides.
	 */
	interface Props {
		options: readonly { value: Value; label: string }[];
		value: Value | null;
		label: string;
		onchange: (value: Value) => void;
		children?: Snippet;
	}

	let { options, value, label, onchange, children }: Props = $props();

	const cells = $derived(options.length + (children ? 1 : 0));
	const index = $derived(options.findIndex((o) => o.value === value));
</script>

<div
	role="group"
	aria-label={label}
	class="relative grid pill bg-surface2 p-1"
	style:grid-template-columns="repeat({cells}, minmax(0, 1fr))"
>
	<span
		aria-hidden="true"
		class={[
			'indicator pointer-events-none absolute top-1 bottom-1 left-1 pill bg-raised',
			index < 0 && 'opacity-0'
		]}
		style:width="calc((100% - 0.5rem) / {cells})"
		style:transform="translateX({Math.max(0, index) * 100}%)"
	></span>
	{#each options as option (option.value)}
		<button
			type="button"
			aria-pressed={option.value === value}
			onclick={() => onchange(option.value)}
			class={[
				'relative min-h-11 press pill px-3 text-sm transition-colors',
				option.value === value ? 'font-semibold text-text' : 'font-medium text-muted'
			]}
		>
			{option.label}
		</button>
	{/each}
	{#if children}
		<div class="relative">{@render children()}</div>
	{/if}
</div>

<style>
	.indicator {
		box-shadow:
			0 1px 2px rgb(80 50 20 / 0.12),
			0 4px 10px rgb(80 50 20 / 0.08);
		transition:
			transform 240ms var(--ease-in-out),
			opacity 150ms ease;
	}
	@media (prefers-reduced-motion: reduce) {
		.indicator {
			transition: opacity 150ms ease;
		}
	}
</style>
