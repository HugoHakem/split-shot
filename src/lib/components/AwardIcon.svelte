<script lang="ts">
	/**
	 * The League's award icons: simple line drawings in the tab bar's style,
	 * drawn in the current text colour.
	 */
	import type { AwardKey } from '#lib/awards.js';

	interface Props {
		award: AwardKey;
		size?: number;
		class?: string;
	}

	let { award, size = 20, class: className = '' }: Props = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	class={className}
>
	{#if award === 'top_shot'}
		<!-- A trophy. -->
		<path d="M8 4h8v5a4 4 0 0 1-8 0z" />
		<path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 4" />
		<path d="M16 6h2.5a2.5 2.5 0 0 1-2.6 4" />
		<path d="M12 13v4M9 20h6M10 17h4" />
	{:else if award === 'early_bird'}
		<!-- The sun coming up. -->
		<path d="M3 18h18M7 18a5 5 0 0 1 10 0" />
		<path d="M12 6v3M5.6 10.6 7.4 12M18.4 10.6 16.6 12M8 21h8" />
	{:else if award === 'night_owl'}
		<!-- A crescent moon and a star. -->
		<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
		<path d="M17 3v3M15.5 4.5h3" />
	{:else if award === 'snooze_button'}
		<!-- A clock, and a "z". -->
		<circle cx="11" cy="13" r="7" />
		<path d="M11 10v3l2 1.5" />
		<path d="M16 3h4l-4 4h4" />
	{:else if award === 'double_trouble'}
		<!-- Two cups. -->
		<path d="M2.5 10h7v3.5a3 3 0 0 1-3 3h-1a3 3 0 0 1-3-3z" />
		<path d="M12.5 10h7v3.5a3 3 0 0 1-3 3h-1a3 3 0 0 1-3-3z" />
		<path d="M19.5 11h.8a1.6 1.6 0 0 1 0 3.2h-.8M3 20h18" />
		<path d="M6 4.5v2.5M16 4.5v2.5" />
	{:else if award === 'latte_lover'}
		<!-- A milk jug. -->
		<path d="M9 3h6l-.5 3 2.5 4v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9l2.5-4z" />
		<path d="M7.5 9.5h9" />
	{:else if award === 'back_to_back'}
		<!-- A bolt of lightning. -->
		<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z" />
	{:else if award === 'one_and_done'}
		<!-- One cup, with a 1. -->
		<path d="M4.5 9h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" />
		<path d="M15.5 10h1.3a2.4 2.4 0 0 1 0 4.8h-1.5" />
		<path d="M9 12.3 10.5 11v4.5" />
	{:else if award === 'coffee_deprived'}
		<!-- An empty cup, tipped over. -->
		<path d="M5 8.5 13.5 4l2.6 5a5 5 0 0 1-2.1 6.7l-.9.5a5 5 0 0 1-6.7-2.1z" />
		<path d="M3 20h18" />
	{:else if award === 'comeback_kid'}
		<!-- An arrow coming back round. -->
		<path d="M9 14 4 9l5-5" />
		<path d="M4 9h10a6 6 0 0 1 0 12h-3" />
	{/if}
</svg>
