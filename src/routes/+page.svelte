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

	// The opening plays once per visit: later loads in this tab start finished
	// (app.html reads the flag before the page draws). A tap skips it.
	$effect(() => {
		try {
			sessionStorage.setItem('intro', '1');
		} catch {
			// No storage: the opening plays each time.
		}
	});

	function skipIntro() {
		document.documentElement.classList.add('intro-seen');
	}
</script>

<svelte:head><title>Split Shot · shared coffee, fairly split</title></svelte:head>

<svelte:window onpointerdown={skipIntro} />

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

	<!-- The wordmark and its words, centred in the space between the header and
	     the buttons: the wordmark leads, the headline backs it up. -->
	<div class="flex flex-1 flex-col items-center justify-center py-[min(2rem,2dvh)] text-center">
		<Wordmark intro class="w-[min(290px,34dvh)] max-w-full" />

		<div class="after-intro mt-[min(3rem,4dvh)] flex flex-col items-center gap-3">
			<h1
				class="font-display text-[clamp(28px,4.5dvh,34px)] leading-[1.02] font-bold tracking-[-0.035em]"
			>
				Shared coffee,<br />fairly split.
			</h1>
			<p class="max-w-[30ch] leading-relaxed text-muted">
				Tap the cup for every shot. Top up the pot now and then. When a bag runs out, everyone pays
				for what they drank.
			</p>
		</div>
	</div>

	<div class="after-intro buttons flex flex-col gap-2.5">
		<a href={resolve('/start')} class={ui.primary}>Start a group</a>
		<a href={resolve('/join')} class={ui.secondary}>I have an invite</a>
		<p class="text-center text-sm text-muted">
			Already in a group? <a href={resolve('/signin')} class={ui.link}>Sign in</a>
		</p>
	</div>
</main>

<style>
	/* After the opening's impact (Wordmark.svelte), the words, then the buttons. */
	@media (prefers-reduced-motion: no-preference) {
		.after-intro {
			animation: arrive 480ms var(--ease-out) 1950ms both;
		}
		.buttons {
			animation-delay: 2050ms;
		}
		:global(.intro-seen) .after-intro {
			animation: none;
		}
	}
	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
</style>
