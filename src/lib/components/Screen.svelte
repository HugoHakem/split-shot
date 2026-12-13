<script lang="ts">
	import type { Snippet } from 'svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';

	interface Props {
		title: string;
		eyebrow?: string;
		/** Where the back arrow goes; omit to hide it. */
		back?: string;
		children: Snippet;
	}

	let { title, eyebrow, back, children }: Props = $props();
</script>

<main
	class="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]"
>
	<!-- Back arrow on the left, the wordmark centred: these screens come before the app. -->
	<div class="grid min-h-11 grid-cols-[2.75rem_1fr_2.75rem] items-center">
		{#if back}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolved paths -->
			<a href={back} class="-ml-2 flex size-11 items-center justify-center rounded-full text-muted">
				<svg
					width="22"
					height="22"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M15 18l-6-6 6-6" />
				</svg>
				<span class="sr-only">Back</span>
			</a>
		{/if}
		<Wordmark class="col-start-2 h-10 w-auto justify-self-center" />
	</div>
	{#if eyebrow}<span class="mt-6 text-[15px] text-muted">{eyebrow}</span>{/if}
	<h1
		class={[
			'font-display text-[44px] leading-[1] font-bold tracking-[-0.04em]',
			eyebrow ? 'mt-2' : 'mt-6'
		]}
	>
		{title}
	</h1>
	{@render children()}
</main>
