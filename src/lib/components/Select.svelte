<script lang="ts">
	/**
	 * A native select styled like the app's inputs, with the app's chevron in
	 * place of the browser's arrow (inset like the field's text).
	 */
	import type { Snippet } from 'svelte';
	import type { HTMLSelectAttributes } from 'svelte/elements';
	import { ui } from '#lib/ui.js';

	interface Props extends Omit<HTMLSelectAttributes, 'value' | 'children'> {
		value?: string;
		children: Snippet;
	}

	let { value = $bindable(), children, class: className, ...rest }: Props = $props();
</script>

<div class="relative">
	<select bind:value class={[ui.input, 'appearance-none pr-12', className]} {...rest}>
		{@render children()}
	</select>
	<svg
		width="18"
		height="18"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2.2"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted"
		aria-hidden="true"
	>
		<path d="m6 9 6 6 6-6" />
	</svg>
</div>
