<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import TourVideo from '#lib/components/TourVideo.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { hasStoredSession } from '#lib/stored-session.js';
	import { ui } from '#lib/ui.js';
	import { onMount } from 'svelte';

	// People already in a group go straight to the cup. Only a device that has
	// signed in before loads the database client to find out: first-time visitors
	// get the page without it.
	onMount(() => {
		if (!hasStoredSession()) return;
		void (async () => {
			const [{ auth }, { group }] = await Promise.all([
				import('#lib/session.svelte.js'),
				import('#lib/group.svelte.js'),
				// So the Cup's data starts loading with the group (see loadOnChoose).
				import('#lib/coffee.svelte.js')
			]);
			await auth.init();
			if (!auth.session) return;
			if (!group.loaded && !group.loading) await group.load();
			if (group.group) await goto(resolve('/(app)/cup'), { replace: true });
		})().catch(() => {
			// Offline or signed out elsewhere: the landing page is the right place.
		});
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
			· <a href="#tour" class={ui.link}>See it in action</a>
		</p>
	</div>
</main>

<!-- Below the opening: the app in action, for people deciding whether to try it. -->
<section
	id="tour"
	class="mx-auto flex max-w-md scroll-mt-6 flex-col items-center gap-6 px-6 pt-10 pb-[max(3rem,env(safe-area-inset-bottom))]"
	aria-labelledby="tour-title"
>
	<div class="flex flex-col items-center gap-2 text-center">
		<h2 id="tour-title" class="font-display text-[28px] leading-tight font-bold tracking-[-0.03em]">
			See it in action
		</h2>
		<p class="max-w-[32ch] leading-relaxed text-muted">
			A tap for each coffee, milk with latte art, bags split by what people drank, and a monthly
			league.
		</p>
	</div>
	<TourVideo class="w-[min(270px,72vw)]" />
	<a href={resolve('/start')} class={[ui.primary, 'w-full']}>Start a group</a>
</section>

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
