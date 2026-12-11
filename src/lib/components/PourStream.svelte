<script lang="ts">
	/**
	 * The coffee stream: it flows in from beyond the top-left corner, sweeps
	 * across the upper screen and round the cup in a loose scribble, loops over
	 * itself and sinks into the cup at `to`, then its tail follows it in. Shaded
	 * like a round stream (dark edges, warm core, a glossy highlight on the side
	 * facing the light), its edges wobble as it flows; where it crosses itself
	 * the deeper part passes under. Drawn on a fixed full-screen layer.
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

	const id = $props.id();

	// Sized to the screen.
	const vw = window.innerWidth;
	const width = Math.min(130, Math.max(70, vw * 0.24));
	const seed = Math.random();
	const stream = $derived(streamPath(to, { width, reach: Math.min(to.x, vw - to.x), seed }));
	/** The two parts, the deeper one drawn first. */
	// They overlap a little so the join doesn't show: the upper one's shadow and
	// dark base stop halfway through (`shade`), its blurred shading fades out
	// over the lower one's identical shading.
	const OVERLAP = 8;
	const parts = $derived([
		{ start: stream.split - OVERLAP, end: stream.points.length - 1, shade: Infinity, under: true },
		{ start: 0, end: stream.split + OVERLAP, shade: stream.split, under: false }
	]);

	/** Bands across the stream, back to front: [share of width, shift to the light, fill]. */
	const BANDS: [number, number, string][] = [
		[1.12, -0.14, 'rgb(30 11 3 / 0.22)'],
		[1, 0, '#2a1206'],
		[0.8, 0.05, '#4a220c'],
		[0.5, 0.14, '#6e3715'],
		[0.24, 0.26, '#9a5a2a'],
		[0.09, 0.36, 'rgb(255 222 175 / 0.7)']
	];
	/** Streaks running down the stream: [share of width, speed, opacity]. */
	const STREAKS: [number, number, number][] = [
		[0.12, 0.9, 0.26],
		[0.06, 0.65, 0.18]
	];

	let clips = $state<SVGPathElement[]>([]);
	let bands = $state<SVGPathElement[]>([]);
	let streaks = $state<SVGPathElement[]>([]);

	const easeOut = (x: number) => 1 - Math.pow(1 - x, 2.2);
	const easeIn = (x: number) => x * x;
	const between = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

	function draw(head: number, tail: number, elapsed: number) {
		const last = stream.points.length - 1;
		const from = indexAt(stream, tail);
		const to = indexAt(stream, head);
		const phase = elapsed / 70;
		parts.forEach((part, p) => {
			// The visible stretch of this part, rounded off where the stream ends.
			const start = Math.max(from, part.start);
			const end = Math.min(to, part.end);
			const round: [boolean, boolean] = [start === from && from > 0, end === to && to < last];
			BANDS.forEach(([share, shift], i) => {
				const stop = i <= 1 ? Math.min(end, part.shade) : end;
				bands[p * BANDS.length + i]?.setAttribute(
					'd',
					ribbon(stream, share, shift, phase, start, stop, [round[0], round[1] && stop === end])
				);
			});
			clips[p]?.setAttribute('d', ribbon(stream, 1, 0, phase, start, end, round));
		});
		streaks.forEach((el, k) => {
			const speed = STREAKS[k % STREAKS.length][1];
			el?.setAttribute('stroke-dashoffset', String(-elapsed * speed));
		});
	}

	onMount(() => {
		const started = performance.now();
		let alive = true;
		let frame = requestAnimationFrame(function step(now) {
			if (!alive) return;
			const elapsed = now - started;
			const t = Math.min(1, elapsed / duration);
			draw(easeOut(between(t, 0, 0.5)), easeIn(between(t, 0.3, 0.85)), elapsed);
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
	<defs>
		{#each parts, p (p)}
			<clipPath id="{id}-part{p}"><path bind:this={clips[p]} /></clipPath>
		{/each}
		<filter id="{id}-shadow"><feGaussianBlur stdDeviation="5" /></filter>
		<filter id="{id}-soft"><feGaussianBlur stdDeviation="1.4" /></filter>
		<filter id="{id}-streak"><feGaussianBlur stdDeviation="2" /></filter>
	</defs>
	<g>
		{#each parts as part, p (p)}
			<g>
				<g filter="url(#{id}-shadow)">
					<path bind:this={bands[p * BANDS.length]} fill={BANDS[0][2]} />
				</g>
				<path bind:this={bands[p * BANDS.length + 1]} fill={BANDS[1][2]} />
				<g filter="url(#{id}-soft)">
					{#each BANDS.slice(2) as band, i (i)}
						<path bind:this={bands[p * BANDS.length + i + 2]} fill={band[2]} />
					{/each}
				</g>
				<!-- Streaks running down the stream, so it reads as flowing. -->
				<g filter="url(#{id}-streak)" clip-path="url(#{id}-part{p})">
					{#each stream.pieces as piece, j (j)}
						{#if piece.under === part.under}
							{#each STREAKS as [share, , opacity], k (k)}
								<path
									bind:this={streaks[j * STREAKS.length + k]}
									d={piece.d}
									fill="none"
									stroke="rgb(255 228 190 / {opacity})"
									stroke-width={piece.width * share}
									stroke-linecap="round"
									stroke-dasharray="{piece.width * (0.6 + k * 0.5)} {piece.width * (1.2 + k * 0.8)}"
								/>
							{/each}
						{/if}
					{/each}
				</g>
			</g>
		{/each}
	</g>
</svg>
