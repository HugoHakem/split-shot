<script lang="ts">
	/**
	 * Split Shot's small mark: the cup from above, espresso and crema split by a
	 * line of porcelain (the app icon's design), for headers. The landing page
	 * uses the full wordmark (Wordmark.svelte).
	 */
	interface Props {
		class?: string;
	}

	let { class: className = '' }: Props = $props();
</script>

<svg viewBox="60 60 392 392" class={className} aria-hidden="true">
	<circle cx="256" cy="256" r="196" fill="#2A1D16" />
	<g transform="translate(-20 0)">
		<rect x="340" y="230" width="104" height="52" rx="26" fill="#F6E7D2" />
		<circle cx="256" cy="256" r="134" fill="#F6E7D2" />
		<circle cx="256" cy="256" r="106" fill="#7A4521" />
		<path d="M331 181A106 106 0 0 1 181 331Z" fill="#E9B97A" />
		<path d="M331 181L181 331" stroke="#F6E7D2" stroke-width="7" />
	</g>
</svg>
