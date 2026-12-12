<script lang="ts">
	/**
	 * The espresso cup seen from above, on its saucer, handle at 3 o'clock.
	 * Tapping it pours: a stream of coffee curls in from the top-left corner of
	 * the screen and sinks into the cup (PourStream), the cup fills from the
	 * centre outwards (a tapered cup's surface widens as it fills), the dark
	 * espresso settles into crema, and with milk a latte-art heart is drawn.
	 * Each pour re-mounts the animated parts ({#key}) so rapid taps restart it.
	 */
	import PourStream from './PourStream.svelte';
	import type { Point } from '#lib/pour.js';

	interface Props {
		/** Increments on every pour; changing it replays the animation. */
		pour: number;
		units: 1 | 2;
		milk: boolean;
		/** Whether there is coffee in the cup at rest (any today). */
		filled: boolean;
		label: string;
		disabled?: boolean;
		onpour: () => void;
	}

	let { pour, units, milk, filled, label, disabled = false, onpour }: Props = $props();

	/** Splash drops: where they fly to from the centre (px) and their size. */
	const SPLASH: [number, number, number][] = [
		[-38, -30, 9],
		[30, -42, 7],
		[46, 8, 8],
		[18, 44, 6],
		[-30, 36, 7],
		[-50, -2, 5],
		[4, -54, 5]
	];
	const HEART =
		'M84 126 C 46 100, 42 58, 66 54 C 77 52, 84 61, 84 70 C 84 61, 91 52, 102 54 C 126 58, 122 100, 84 126 Z';

	// The look of the coffee follows the last pour, not the current toggle.
	let lastMilk = $state(false);
	let lastUnits = $state<1 | 2>(2);
	let wasFilled = $state(false);
	// No stream with reduced motion; the cup then fills at once.
	let still = $state(false);
	let stream = $state<{ to: Point } | null>(null);
	let coffee = $state<HTMLElement>();

	// A double pours longer.
	const timing = $derived(
		lastUnits === 2
			? { stream: 1650, land: 760, fill: 950 }
			: { stream: 1250, land: 580, fill: 700 }
	);

	function tap() {
		lastMilk = milk;
		lastUnits = units;
		wasFilled = filled;
		const rect = coffee?.getBoundingClientRect();
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		stream =
			rect && !still ? { to: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } } : null;
		onpour();
	}
</script>

<div
	class="relative"
	style:--land="{still ? 0 : timing.land}ms"
	style:--fill="{still ? 300 : timing.fill}ms"
>
	{#key pour}
		{#if pour > 0}
			<span
				aria-hidden="true"
				class="float pointer-events-none absolute inset-x-0 -top-2 flex items-baseline justify-center gap-1.5 text-accent-text"
			>
				<span class="font-display text-[28px] font-bold">+1</span>
				<span class="text-sm font-semibold">{lastUnits === 2 ? 'double' : 'single'}</span>
			</span>
		{/if}
		{#if stream}
			<PourStream to={stream.to} duration={timing.stream} ondone={() => (stream = null)} />
		{/if}
	{/key}
	<button
		type="button"
		onclick={tap}
		{disabled}
		aria-label={label}
		class="saucer relative block size-[260px] press rounded-full bg-saucer disabled:opacity-60"
	>
		<span
			class="handle absolute top-[117px] left-[196px] h-[26px] w-[56px] rounded-full bg-porcelain"
		></span>
		<span
			class="cup absolute top-[28px] left-[14px] flex size-[204px] items-center justify-center rounded-full bg-porcelain"
		>
			<span bind:this={coffee} class="inside relative size-[168px] overflow-hidden rounded-full">
				{#key pour}
					{#if pour > 0 && wasFilled}
						<!-- The previous coffee makes way for the new one. -->
						<span class="coffee filled drain absolute inset-0 rounded-full"></span>
					{/if}
					<span
						class={['coffee absolute inset-0 rounded-full', lastMilk && 'latte']}
						class:filled
						class:poured={pour > 0}
					>
						<span class="swirl absolute -inset-1/4"></span>
						<span class="bubble top-[50px] left-[58px] size-[9px]"></span>
						<span class="bubble top-[92px] left-[104px] size-[6px]"></span>
						{#if pour > 0}
							<span class="fresh absolute inset-0 rounded-full"></span>
						{/if}
					</span>
					{#if pour > 0}
						<span class="ripple absolute inset-2 rounded-full"></span>
						<!-- Splash where the stream lands. -->
						{#each SPLASH as [x, y, size], i (i)}
							<span
								class="drop absolute top-1/2 left-1/2 rounded-full"
								style:--x="{x}px"
								style:--y="{y}px"
								style:width="{size}px"
								style:height="{size}px"
							></span>
						{/each}
						{#if lastMilk}
							<svg viewBox="0 0 168 168" class="absolute inset-0 size-full" aria-hidden="true">
								<path class="heartfill" d={HEART} fill="#FBF3E6" />
								<path
									class="heart"
									pathLength="1000"
									d={HEART}
									fill="none"
									stroke="#FBF3E6"
									stroke-width="5"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</svg>
						{/if}
					{/if}
				{/key}
			</span>
		</span>
	</button>
</div>

<style>
	.saucer {
		box-shadow:
			0 0 0 1px var(--c-line),
			inset 0 -6px 14px rgb(0 0 0 / 0.08);
	}
	.cup {
		box-shadow:
			0 8px 18px rgb(30 14 4 / 0.28),
			inset 0 -3px 6px rgb(30 14 4 / 0.08);
	}
	.handle {
		box-shadow: 0 5px 10px rgb(30 14 4 / 0.22);
	}
	/* The empty cup: porcelain, shaded deeper towards the bottom. */
	.inside {
		background: radial-gradient(
			circle at 50% 45%,
			var(--c-porcelain) 0%,
			color-mix(in oklab, var(--c-porcelain), #6b4a2e 14%) 100%
		);
		box-shadow: inset 0 4px 10px rgb(60 30 10 / 0.22);
	}

	.coffee {
		background: radial-gradient(
			circle at 46% 44%,
			#f4d6a6 0%,
			#e2ae6e 16%,
			#c7864a 38%,
			#9a5a28 62%,
			#6b3714 84%,
			#4a230c 100%
		);
		box-shadow: inset 0 0 22px rgb(40 16 4 / 0.6);
		opacity: 0;
		transform: scale(0.9);
		transition:
			transform 200ms var(--ease-out),
			opacity 200ms var(--ease-out);
	}
	.coffee.latte {
		background: radial-gradient(
			circle at 46% 44%,
			#f1ddbf 0%,
			#d9b288 22%,
			#c08e5e 50%,
			#9c6a3e 78%,
			#7a4c26 100%
		);
	}
	.coffee.filled {
		opacity: 1;
		transform: scale(1);
	}
	/* Filling: the surface widens from where the stream lands. */
	.coffee.poured {
		animation: fill var(--fill) cubic-bezier(0.25, 0.7, 0.35, 1) var(--land) backwards;
	}
	/* Fresh espresso is dark; the crema rises through it. */
	.fresh {
		background: radial-gradient(circle at 50% 50%, #1e0b03 0%, #2e1306 55%, #4a210b 100%);
		animation: fade calc(var(--fill) * 1.3) ease-in-out calc(var(--land) + var(--fill) * 0.45) both;
	}
	.drop {
		opacity: 0;
		margin: -4px;
		background: radial-gradient(circle at 35% 35%, #8a4a1c, #2a1105 70%);
		animation: splash calc(var(--fill) * 0.7) cubic-bezier(0.2, 0.7, 0.4, 1) var(--land);
	}
	@keyframes splash {
		0% {
			opacity: 1;
			transform: translate(0, 0) scale(0.4);
		}
		45% {
			opacity: 1;
			transform: translate(var(--x), var(--y)) scale(1.25);
		}
		100% {
			opacity: 0;
			transform: translate(calc(var(--x) * 1.15), calc(var(--y) * 1.15)) scale(0.5);
		}
	}
	.ripple {
		opacity: 0;
		border: 2px solid rgb(255 232 200 / 0.55);
		animation: ripple var(--fill) ease-out var(--land);
	}

	.swirl {
		background: conic-gradient(
			from 20deg,
			rgb(255 232 196 / 0) 0deg,
			rgb(255 232 196 / 0.45) 35deg,
			rgb(255 232 196 / 0) 80deg,
			rgb(90 40 12 / 0.35) 150deg,
			rgb(255 232 196 / 0) 205deg,
			rgb(255 232 196 / 0.4) 260deg,
			rgb(255 232 196 / 0) 310deg
		);
		filter: blur(9px);
		mix-blend-mode: soft-light;
		animation: spin 16s linear infinite;
	}
	.bubble {
		position: absolute;
		border-radius: 9999px;
		background: radial-gradient(
			circle at 35% 35%,
			rgb(255 245 225 / 0.9),
			rgb(255 235 200 / 0.1) 70%
		);
	}

	.heart,
	.heartfill {
		opacity: 0;
	}
	.heart {
		stroke-dasharray: 1000;
		stroke-dashoffset: 1000;
		animation: heart 0.8s ease-in-out calc(var(--land) + var(--fill)) forwards;
	}
	.heartfill {
		animation: appear 0.5s ease-out calc(var(--land) + var(--fill) + 0.6s) forwards;
	}

	.float {
		opacity: 0;
		animation: float 1.1s ease-out forwards;
	}

	@keyframes fill {
		from {
			opacity: 0;
			transform: scale(0.06);
		}
		6% {
			opacity: 1;
		}
		to {
			transform: scale(1);
		}
	}
	.drain {
		animation: drain 200ms var(--ease-out) forwards;
	}
	@keyframes drain {
		to {
			opacity: 0;
			transform: scale(0.9);
		}
	}
	@keyframes fade {
		from {
			opacity: 1;
		}
		to {
			opacity: 0;
		}
	}
	@keyframes ripple {
		0% {
			opacity: 0.8;
			transform: scale(0.12);
		}
		100% {
			opacity: 0;
			transform: scale(1);
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes heart {
		0% {
			opacity: 1;
			stroke-dashoffset: 1000;
		}
		100% {
			opacity: 1;
			stroke-dashoffset: 0;
		}
	}
	@keyframes appear {
		to {
			opacity: 0.92;
		}
	}
	@keyframes float {
		0% {
			opacity: 0;
			transform: translateY(10px);
		}
		25% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translateY(-46px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.coffee,
		.coffee.poured,
		.drain,
		.swirl,
		.ripple,
		.drop,
		.float {
			animation: none;
			transition: none;
		}
		.fresh {
			display: none;
		}
		.heart {
			animation: none;
			opacity: 1;
			stroke-dashoffset: 0;
		}
		.heartfill {
			animation: none;
			opacity: 0.92;
		}
	}
</style>
