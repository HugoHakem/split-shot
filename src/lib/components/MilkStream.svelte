<script lang="ts">
	/**
	 * The stream of milk from a jug above the cup. Drawn in the saucer's own
	 * coordinates (0–260), from a jug held just above the rim. It falls in, follows where
	 * the milk lands (milkLanding), thins for the pull-through, then lifts away.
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

	let d = $state('');
	let width = $state(6);

	// The jug is held just above the rim: the stream fades in from there.
	const TOP = -64;
	const STEPS = 28;
	const ease = (x: number) => 1 - (1 - x) ** 3;

	function draw(t: number) {
		const land = milkLanding(path, t);
		const head = { x: land.x + offset.x, y: land.y + offset.y };
		const top = { x: head.x + 34, y: TOP };
		const bend = { x: head.x + 30, y: head.y - 70 };
		// The stream grows down while falling, and its top end drops after it when lifting.
		const from = t > MILK.lift ? ease(Math.min(1, (t - MILK.lift) / (MILK.end - MILK.lift))) : 0;
		const to = t < MILK.fall ? ease(t / MILK.fall) : 1;
		const points: Point[] = [];
		for (let i = 0; i <= STEPS; i++)
			points.push(quad(top, bend, head, from + ((to - from) * i) / STEPS));
		d = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
		// Thinner on the pull-through, as the jug is raised.
		width = t > MILK.pull - 40 && t < MILK.lift ? 4.5 : 9;
	}

	onMount(() => {
		let alive = true;
		const start = performance.now();
		const frame = (now: number) => {
			if (!alive) return;
			const t = now - start;
			draw(t);
			if (t < MILK.end) requestAnimationFrame(frame);
			else ondone();
		};
		requestAnimationFrame(frame);
		return () => {
			alive = false;
		};
	});
</script>

<svg
	aria-hidden="true"
	class="pointer-events-none absolute top-[-240px] left-0 overflow-visible"
	width="260"
	height="500"
	viewBox="0 -240 260 500"
>
	<defs>
		<linearGradient
			id="milk-fade"
			gradientUnits="userSpaceOnUse"
			x1="0"
			y1={TOP}
			x2="0"
			y2={TOP + 60}
		>
			<stop offset="0" stop-color="white" stop-opacity="0" />
			<stop offset="1" stop-color="white" />
		</linearGradient>
		<mask id="milk-mask" maskUnits="userSpaceOnUse" x="-100" y={TOP} width="460" height="400">
			<rect x="-100" y={TOP} width="460" height="400" fill="url(#milk-fade)" />
		</mask>
	</defs>
	<g mask="url(#milk-mask)">
		<path {d} class="shadow" fill="none" stroke-width={width + 3} stroke-linecap="round" />
		<path {d} class="milk" fill="none" stroke-width={width} stroke-linecap="round" />
	</g>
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
