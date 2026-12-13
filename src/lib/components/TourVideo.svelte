<script lang="ts">
	/**
	 * The app tour (recorded by `pnpm media`), in a phone-shaped frame. It plays
	 * muted and on a loop while it is on screen; with reduced motion it waits
	 * for a tap, with its controls showing.
	 */
	import { asset } from '$app/paths';
	import { onMount } from 'svelte';

	let { class: className = '' }: { class?: string } = $props();

	let video = $state<HTMLVideoElement>();
	let still = $state(false);

	onMount(() => {
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (still || !video) return;
		const el = video;
		const seen = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) void el.play().catch(() => (still = true));
				else el.pause();
			},
			{ threshold: 0.4 }
		);
		seen.observe(el);
		return () => seen.disconnect();
	});
</script>

<div
	class={[
		'overflow-hidden squircle-lg border-[6px] border-surface2 bg-surface2 shadow-[0_18px_40px_rgb(60_30_10/0.18)]',
		className
	]}
>
	<video
		bind:this={video}
		class="block aspect-[390/844] w-full"
		src={asset('media/tour.mp4')}
		poster={asset('media/cup.webp')}
		muted
		loop
		playsinline
		preload="metadata"
		controls={still}
		aria-label="A tour of Split Shot: a double poured, milk added with latte art, then the shelf, the pot and the League, ending on “Shared coffee, fairly split.”"
	></video>
</div>
