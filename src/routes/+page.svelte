<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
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
	class="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-8"
>
	<span class="font-display text-lg font-bold">Split Shot</span>

	<div
		aria-hidden="true"
		class="mt-12 flex size-[220px] items-center justify-center self-center rounded-full bg-saucer shadow-[0_0_0_1px_var(--c-line)]"
	>
		<span class="flex size-[172px] items-center justify-center rounded-full bg-porcelain">
			<span class="latte relative size-[142px] overflow-hidden rounded-full">
				<svg viewBox="0 0 168 168" class="absolute inset-0 size-full">
					<path
						fill="#FBF3E6"
						fill-opacity="0.92"
						d="M84 126 C 46 100, 42 58, 66 54 C 77 52, 84 61, 84 70 C 84 61, 91 52, 102 54 C 126 58, 122 100, 84 126 Z"
					/>
				</svg>
			</span>
		</span>
	</div>

	<div class="mt-11 flex flex-col gap-3.5">
		<h1 class="font-display text-5xl leading-[0.98] font-extrabold tracking-[-0.04em]">
			Your lab's coffee, fairly split.
		</h1>
		<p class="leading-relaxed text-muted">
			Tap the cup for every shot. Top up the pot now and then. When a bag runs out, everyone pays
			for exactly what they drank.
		</p>
	</div>

	<div class="mt-auto flex flex-col gap-2.5 pt-8">
		<a href={resolve('/start')} class={ui.primary}>Start a group</a>
		<a href={resolve('/join')} class={ui.secondary}>I have an invite</a>
		<p class="text-center text-[13px] leading-snug text-muted">
			New phone? Open your group's invite link again and pick your name, or
			<a href={resolve('/signin')} class={ui.link}>sign in with email</a>.
		</p>
	</div>
</main>

<style>
	.latte {
		background: radial-gradient(
			circle at 46% 44%,
			#f1ddbf 0%,
			#d9b288 22%,
			#c08e5e 50%,
			#9c6a3e 78%,
			#7a4c26 100%
		);
		box-shadow: inset 0 0 20px rgb(40 16 4 / 0.55);
	}
</style>
