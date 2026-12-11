<script lang="ts">
	/**
	 * The coffee stream: it flows from `from` (a corner of the screen) in one
	 * turn down into the cup at `to`, then its tail follows it in. Drawn on a
	 * fixed full-screen layer; the head and tail are moved every frame.
	 */
	import { onMount } from 'svelte';
	import { pourPath, visiblePart, type Point } from '#lib/pour.js';

	interface Props {
		from: Point;
		to: Point;
		/** Whole animation in ms; the stream lands about 40% in. */
		duration: number;
		onland?: () => void;
		ondone?: () => void;
	}

	let { from, to, duration, onland, ondone }: Props = $props();

	const id = $props.id();
	const pour = $derived(pourPath(from, to));
	let masks = $state<SVGPathElement[]>([]);
	let flow = $state(0);

	const LAND = 0.42;
	const easeOut = (x: number) => 1 - (1 - x) * (1 - x);
	const easeIn = (x: number) => x * x;
	const between = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

	function show(head: number, tail: number) {
		pour.pieces.forEach((piece, i) => {
			const part = visiblePart(piece, tail, head);
			const el = masks[i];
			if (!el) return;
			el.style.visibility = part ? 'visible' : 'hidden';
			if (part) {
				el.setAttribute('stroke-dasharray', part.dasharray);
				el.setAttribute('stroke-dashoffset', String(part.dashoffset));
			}
		});
	}

	onMount(() => {
		const started = performance.now();
		let landed = false;
		let alive = true;
		let frame = requestAnimationFrame(function step(now) {
			if (!alive) return;
			const t = Math.min(1, (now - started) / duration);
			const head = easeOut(between(t, 0, 0.45));
			const tail = easeIn(between(t, 0.3, 0.78));
			show(head, tail);
			flow = (now - started) / 600;
			if (!landed && t >= LAND) {
				landed = true;
				onland?.();
			}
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
		<mask id="{id}-flow" maskUnits="userSpaceOnUse">
			{#each pour.pieces as piece, i (i)}
				<path
					bind:this={masks[i]}
					d={piece.d}
					pathLength="1"
					fill="none"
					stroke="white"
					stroke-width={piece.width + 4}
					stroke-linecap="round"
					stroke-linejoin="round"
					visibility="hidden"
				/>
			{/each}
		</mask>
		<filter id="{id}-shadow" x="-10%" y="-10%" width="120%" height="120%">
			<feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#1e0b03" flood-opacity="0.35" />
		</filter>
	</defs>
	<g mask="url(#{id}-flow)" filter="url(#{id}-shadow)">
		<path d={pour.ribbon} fill="#3a1a08" />
	</g>
	<!-- A highlight running down the stream, so it reads as flowing liquid. -->
	<g mask="url(#{id}-flow)">
		{#each pour.pieces as piece, i (i)}
			<path
				d={piece.d}
				fill="none"
				stroke="rgb(236 178 112 / 0.45)"
				stroke-width={Math.max(1, piece.width * 0.22)}
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
			<path
				d={piece.d}
				fill="none"
				stroke="rgb(255 226 180 / 0.35)"
				stroke-width={Math.max(1, piece.width * 0.1)}
				stroke-linecap="round"
				stroke-dasharray="{piece.width * 0.9} {piece.width * 1.6}"
				stroke-dashoffset={-flow * piece.width * 6}
			/>
		{/each}
	</g>
</svg>
