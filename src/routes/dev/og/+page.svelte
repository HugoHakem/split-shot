<script lang="ts">
	/**
	 * The image a shared link shows (Open Graph, 1200 × 630): the wordmark and
	 * the slogan, on the light palette whatever the theme.
	 * `node scripts/og-image.js` photographs this page into static/og-image.png.
	 * Dev server only.
	 */
	import Wordmark from '#lib/components/Wordmark.svelte';
</script>

<svelte:head><title>Link preview · Split Shot</title></svelte:head>

<div class="card paper bg-bg text-text">
	<Wordmark class="mark" />
	<p class="slogan">Shared coffee, fairly split.</p>
</div>

<style>
	:global(body) {
		margin: 0;
	}
	.card {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		width: 1200px;
		height: 630px;
		overflow: hidden;
	}
	.card :global(.mark) {
		width: 400px;
	}
	.slogan {
		margin-top: 48px;
		font-family: var(--font-display);
		font-size: 56px;
		font-weight: 700;
		letter-spacing: -0.03em;
	}
</style>
