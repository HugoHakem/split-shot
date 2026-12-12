<script lang="ts">
	/**
	 * The stream of milk from a jug held above the screen, a little to the right
	 * (the coffee comes from the left). Like the coffee, it is drawn over the
	 * whole page: it falls in from the top edge, follows where the milk lands
	 * (milkLanding), thins for the pull-through, then its tail drops into the cup.
	 */
	import { onMount } from 'svelte';
	import type { Art } from '#lib/art.js';
	import { MILK, milkLanding, milkPath, quad, type Point } from '#lib/milk.js';

	interface Props {
		/** Top-left of the coffee's 168 px box within the saucer. */
		offset: Point;
		/** The art being poured: the stream follows its parts. */
		art: Art;
		ondone: () => void;
	}

	let { offset, art, ondone }: Props = $props();
	const path = $derived(milkPath(art));

	/** Marks the saucer's top-left corner, to place the stream on the page. */
	let corner = $state<HTMLSpanElement>();
	let d = $state('');
	let width = $state(11);

	const STEPS = 36;
	const ease = (x: number) => 1 - (1 - x) ** 3;

	function draw(t: number, origin: Point) {
		const land = milkLanding(path, t);
		const head = { x: origin.x + offset.x + land.x, y: origin.y + offset.y + land.y };
		// The jug, just above the top edge; the stream curves a little as it falls.
		const top = { x: head.x + 48, y: -16 };
		const bend = { x: head.x + 40, y: head.y - Math.min(150, (head.y - top.y) * 0.4) };
		// The stream grows down while falling, and its top end drops after it when lifting.
		const from = t > MILK.lift ? ease(Math.min(1, (t - MILK.lift) / (MILK.end - MILK.lift))) : 0;
		const to = t < MILK.fall ? ease(t / MILK.fall) : 1;
		const points: Point[] = [];
		for (let i = 0; i <= STEPS; i++)
			points.push(quad(top, bend, head, from + ((to - from) * i) / STEPS));
		d = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
		// Thinner on the pull-through, as the jug is raised.
		width = t > MILK.pull - 40 && t < MILK.lift ? 5.5 : 11;
	}

	onMount(() => {
		const box = corner?.getBoundingClientRect();
		const origin = { x: box?.left ?? 0, y: box?.top ?? 0 };
		let alive = true;
		const start = performance.now();
		const frame = (now: number) => {
			if (!alive) return;
			const t = now - start;
			draw(t, origin);
			if (t < MILK.end) requestAnimationFrame(frame);
			else ondone();
		};
		requestAnimationFrame(frame);
		return () => {
			alive = false;
		};
	});
</script>

<span bind:this={corner} class="pointer-events-none absolute top-0 left-0" aria-hidden="true"
></span>
<svg aria-hidden="true" class="pointer-events-none fixed inset-0 z-50 size-full">
	<path {d} class="shadow" fill="none" stroke-width={width + 3} stroke-linecap="round" />
	<path {d} class="milk" fill="none" stroke-width={width} stroke-linecap="round" />
</svg>

<style>
	.milk {
		stroke: #fbf3e6;
		transition: stroke-width 160ms var(--ease-out);
	}
	.shadow {
		stroke: rgb(60 30 10 / 0.16);
		filter: blur(3px);
		transform: translate(2px, 4px);
		transition: stroke-width 160ms var(--ease-out);
	}
</style>
