<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Screen from '#lib/components/Screen.svelte';
	import { connection } from '#lib/connection.svelte.js';
	import { ui } from '#lib/ui.js';

	// A wrong address, or the app could not load (most often: no connection).
	const notFound = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{notFound ? 'Not found' : 'Something went wrong'} · Split Shot</title>
</svelte:head>

<Screen title={notFound ? 'Nothing here' : 'Something went wrong'} back={resolve('/')}>
	<p class="mt-4 leading-relaxed text-muted">
		{#if notFound}
			This page doesn't exist. Check the link, or go back to your cup.
		{:else if !connection.online}
			You're offline. Split Shot needs a connection to load your group.
		{:else}
			The app hit a snag. Trying again usually fixes it.
		{/if}
	</p>
	<div class="mt-auto flex flex-col gap-2.5">
		{#if !notFound}
			<button type="button" class={ui.primary} onclick={() => location.reload()}>Try again</button>
		{/if}
		<a href={resolve('/')} class={notFound ? ui.primary : ui.secondary}>Go to Split Shot</a>
	</div>
</Screen>
