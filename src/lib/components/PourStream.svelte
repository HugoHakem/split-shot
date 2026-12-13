<script lang="ts">
	/**
	 * The coffee stream: it flows in from beyond the top-left corner, sweeps in
	 * one wide turn across the upper screen and sinks into the cup at `to`, then
	 * its tail follows it in. A bold, flat stroke of coffee with a soft shadow
	 * and one soft highlight; its edges wobble a little as it flows. Only the
	 * visible stretch is drawn, every frame, with rounded ends.
	 *
	 * The softness comes from faint copies of the shape stacked from wide to
	 * narrow, not from blur filters: a blur over the whole screen, redone every
	 * frame as the shape changes, made the pour stutter (in Safari above all).
	 */
	import { onMount } from 'svelte';
	import { indexAt, ribbon, streamPath, type Point } from '#lib/pour.js';

	interface Props {
		to: Point;
		/** Whole animation in ms; the stream lands about 45% in. */
		duration: number;
		ondone?: () => void;
	}

	let { to, duration, ondone }: Props = $props();

	// Sized to the screen: thick, entering from beyond the top-left corner.
	const vw = window.innerWidth;
	const width = Math.min(130, Math.max(70, vw * 0.24));
	const seed = Math.random();
	const stream = $derived(
		streamPath({ x: -width * 0.6, y: -width * 0.9 }, to, {
			width,
			reach: Math.min(to.x, vw - to.x),
			seed
		})
	);

	/** Faint copies, widest first, in steps too small to see: `steps` from `wide` to `narrow`. */
	const layers = (steps: number, wide: number, narrow: number, alpha: number) =>
		Array.from({ length: steps }, (_, i) => ({
			scale: wide + ((narrow - wide) * i) / (steps - 1),
			alpha
		}));
	// Together about as dark as the old blurred shadow at its middle, fading out at the edges.
	const SHADOW = layers(7, 1.12, 0.98, 0.032);
	const SHINE = layers(6, 0.3, 0.05, 0.06);

	let shadows = $state<SVGPathElement[]>([]);
	let body = $state<SVGPathElement>();
	let shines = $state<SVGPathElement[]>([]);

	const easeOut = (x: number) => 1 - Math.pow(1 - x, 2.2);
	const easeIn = (x: number) => x * x;
	const between = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

	function draw(head: number, tail: number, elapsed: number) {
		const last = stream.points.length - 1;
		const start = indexAt(stream, tail);
		const end = indexAt(stream, head);
		const round: [boolean, boolean] = [start > 0, end < last];
		const phase = elapsed / 70;
		SHADOW.forEach(({ scale }, i) =>
			shadows[i]?.setAttribute('d', ribbon(stream, scale, -0.1, phase, start, end, round))
		);
		body?.setAttribute('d', ribbon(stream, 1, 0, phase, start, end, round));
		SHINE.forEach(({ scale }, i) =>
			shines[i]?.setAttribute('d', ribbon(stream, scale, 0.26, phase, start, end, round))
		);
	}

	onMount(() => {
		const started = performance.now();
		let alive = true;
		let frame = requestAnimationFrame(function step(now) {
			if (!alive) return;
			const elapsed = now - started;
			const t = Math.min(1, elapsed / duration);
			draw(easeOut(between(t, 0, 0.48)), easeIn(between(t, 0.3, 0.82)), elapsed);
			if (t < 1) frame = requestAnimationFrame(step);
			else ondone?.();
		});
		return () => {
			alive = false;
			cancelAnimationFrame(frame);
		};
	});
</script>

<svg class="pointer-events-none fixed inset-0 z-50 size-full" aria-hidden="true">
	<g transform="translate(4 10)">
		{#each SHADOW as { alpha }, i (i)}
			<path bind:this={shadows[i]} fill="rgb(40 16 4 / {alpha})" />
		{/each}
	</g>
	<path bind:this={body} fill="#4a210b" />
	{#each SHINE as { alpha }, i (i)}
		<path bind:this={shines[i]} fill="rgb(255 222 180 / {alpha})" />
	{/each}
</svg>
