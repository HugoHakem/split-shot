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

<!-- The shadow sits on a wrapper: where squircles are clipped (Safari), a clip would cut it.
     The frame is padding, not a border (the fallback redraws only thin borders), and the
     screen inside has its own squircle, 6 px tighter, so the two edges run parallel. -->
<div class={['frame', className]}>
	<div class="squircle-lg bg-surface2 p-1.5">
		<div class="screen overflow-hidden squircle-lg" data-squircle-radius="22">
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
	</div>
</div>

<style>
	.frame {
		filter: drop-shadow(0 18px 40px rgb(60 30 10 / 0.18));
	}
	/* The frame's radius less its 6 px (both ways squircle-lg is drawn: see layout.css). */
	.screen {
		border-radius: calc(1.5rem - 6px);
	}
	@supports (corner-shape: squircle) {
		.screen {
			border-radius: calc(2.75rem - 6px);
		}
	}
</style>
