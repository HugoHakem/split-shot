<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { group } from '#lib/group.svelte.js';
	import { auth } from '#lib/session.svelte.js';
	import { ui } from '#lib/ui.js';

	// People already in a group go straight to the cup.
	$effect(() => {
		if (!auth.ready || !auth.session) return;
		if (!group.loaded && !group.loading) void group.load();
		else if (group.loaded && group.group) void goto(resolve('/(app)/cup'), { replace: true });
	});
</script>

<svelte:head><title>Split Shot · your lab's coffee, fairly split</title></svelte:head>

<main
	class="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]"
>
	<header class="flex items-center justify-end">
		<ThemeToggle />
		<a
			href={resolve('/guide')}
			class="-mr-3 flex min-h-11 press items-center px-3 text-[15px] font-medium text-muted no-underline"
		>
			Guide
		</a>
	</header>

	<Wordmark class="hero mt-8 w-[300px] max-w-full self-center" />

	<div class="mt-10 flex flex-col gap-3.5">
		<h1 class="font-display text-5xl leading-[0.98] font-bold tracking-[-0.04em]">
			Your lab's coffee, fairly split.
		</h1>
		<p class="leading-relaxed text-muted">
			Tap the cup for every shot. Top up the pot now and then. When a bag runs out, everyone pays
			for what they drank.
		</p>
	</div>

	<div class="mt-auto flex flex-col gap-2.5 pt-8">
		<a href={resolve('/start')} class={ui.primary}>Start a group</a>
		<a href={resolve('/join')} class={ui.secondary}>I have an invite</a>
		<p class="text-center text-sm text-muted">
			Already in a group? <a href={resolve('/signin')} class={ui.link}>Sign in</a>
		</p>
	</div>
</main>

<style>
	/* The wordmark settles onto the page once, on first load. */
	:global(.hero) {
		animation: settle 600ms var(--ease-out) both;
	}
	@keyframes settle {
		from {
			opacity: 0;
			transform: translateY(8px) scale(0.97);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.hero) {
			animation: none;
		}
	}
</style>
