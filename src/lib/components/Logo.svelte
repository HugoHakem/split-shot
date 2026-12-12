<script lang="ts">
	/**
	 * Split Shot's small mark, the app icon's design: the cup from above, its
	 * crema in two equal halves, on a dark rounded tile. The same in both themes:
	 * the tile stands out on light pages and the cream cup on dark ones (a light
	 * version's white-on-latte cup was too faint). Fixed colours, like the icon.
	 * The landing page uses the full wordmark (Wordmark.svelte).
	 */
	interface Props {
		class?: string;
	}

	let { class: className = '' }: Props = $props();
</script>

<svg viewBox="0 0 64 64" class={className} aria-hidden="true">
	<rect width="64" height="64" rx="14" fill="#17100C" />
	<g fill="#F6E7D2">
		<rect x="47" y="27" width="11" height="10" rx="5" />
		<circle cx="29" cy="32" r="23" />
	</g>
	<circle cx="29" cy="32" r="18.5" fill="#C7864A" />
	<path fill="#E9B97A" d="M10.5 32a18.5 18.5 0 0 0 37 0Z" transform="rotate(-45 29 32)" />
</svg>
