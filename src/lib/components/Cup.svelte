<script lang="ts">
	/**
	 * The espresso cup seen from above, on its saucer, handle at 3 o'clock.
	 * Tapping it pours: a stream of coffee curls in from the top-left corner of
	 * the screen and sinks into the cup (PourStream), the cup fills from the
	 * centre outwards (a tapered cup's surface widens as it fills), the dark
	 * espresso settles into crema. Milk is its own tap: a stream from a jug
	 * above draws a latte art part by part, then pulls through it; each tap
	 * draws the next in a shuffled rotation, kept on the device (the arts in
	 * art.ts, the timeline in milk.ts, the stream in MilkStream).
	 * Milk before any coffee fills the cup with steamed milk instead.
	 * Each pour re-mounts the animated parts ({#key}) so rapid taps restart it.
	 */
	import MilkStream from './MilkStream.svelte';
	import PourStream from './PourStream.svelte';
	import { artById, artTransform, deal, type Art, type Rotation } from '#lib/art.js';
	import { MILK, pouredAt } from '#lib/milk.js';
	import type { Point } from '#lib/pour.js';

	interface Props {
		/** Increments on every pour; changing it replays the animation. */
		pour: number;
		units: 1 | 2;
		/** Increments on every milk tap; changing it replays the milk pour. */
		milkPour: number;
		/** Whether there is coffee in the cup at rest (any today). */
		filled: boolean;
		/** Whether the latest tap was milk: the cup shows latte art (or milk alone). */
		latte: boolean;
		label: string;
		disabled?: boolean;
		onpour: () => void;
	}

	let { pour, units, milkPour, filled, latte, label, disabled = false, onpour }: Props = $props();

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
	/** Crema bubbles: where (px), how big, and how long after the crema settles they form. */
	const BUBBLES = [
		{ x: 58, y: 50, size: 9, after: 0, pops: false },
		{ x: 104, y: 92, size: 6, after: 110, pops: false },
		{ x: 80, y: 116, size: 5, after: 200, pops: true }
	];
	/** How long each row of leaves, and the heart, take to bloom. */
	const BLOOM = 300;
	/** A part's fill: one of the art's gradients (defined below), or a plain colour. */
	const fill = (a: Art, paint: string) =>
		paint.startsWith('#') ? paint : `url(#art-${a.id}-${paint})`;
	/** Where the coffee's box sits within the saucer. */
	const INSIDE = { x: 40, y: 46 };

	let lastUnits = $state<1 | 2>(2);
	let wasFilled = $state(false);
	// No stream with reduced motion; the cup then fills at once.
	let still = $state(false);
	let stream = $state<{ to: Point } | null>(null);
	let milkStream = $state(false);
	// Milk with no coffee in the cup fills it with steamed milk instead of drawing.
	let milkAlone = $state(false);
	let lastMilkPour = 0;
	// The art in the cup: the one poured last, then the next of the rotation on each milk tap.
	const ROTATION_KEY = 'split-shot:latte-art';
	let rotation = loadRotation();
	let art = $state<Art>(artById(rotation.last)!);

	function loadRotation(): Rotation {
		let saved: Rotation = { queue: [] };
		try {
			const parsed = JSON.parse(localStorage.getItem(ROTATION_KEY) ?? 'null') as Rotation | null;
			if (Array.isArray(parsed?.queue)) saved = parsed;
		} catch {
			// Unreadable: start a new round.
		}
		// Nothing poured yet on this device: the first art is a random one.
		return artById(saved.last) ? saved : deal(saved);
	}
	function nextArt(): Art {
		rotation = deal(rotation);
		try {
			localStorage.setItem(ROTATION_KEY, JSON.stringify(rotation));
		} catch {
			// Private mode: the rotation lasts as long as the page.
		}
		return artById(rotation.last)!;
	}

	// A new milk tap: pick the art and start the stream (unless motion is reduced).
	$effect.pre(() => {
		if (milkPour === lastMilkPour) return;
		lastMilkPour = milkPour;
		art = nextArt();
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		milkAlone = !filled;
		milkStream = !still;
	});
	let coffee = $state<HTMLElement>();

	// A double pours longer.
	const timing = $derived(
		lastUnits === 2
			? { stream: 1650, land: 760, fill: 950 }
			: { stream: 1250, land: 580, fill: 700 }
	);

	function tap() {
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
			class="handle absolute top-[117px] left-[212px] h-[26px] w-[38px] rounded-full bg-porcelain"
		></span>
		<span
			class="cup absolute top-[28px] left-[22px] flex size-[204px] items-center justify-center rounded-full bg-porcelain"
		>
			<span bind:this={coffee} class="inside relative size-[168px] overflow-hidden rounded-full">
				{#key pour}
					{#if pour > 0 && wasFilled}
						<!-- The previous coffee makes way for the new one. -->
						<span class="coffee filled drain absolute inset-0 rounded-full"></span>
					{/if}
					<span class="coffee absolute inset-0 rounded-full" class:filled class:poured={pour > 0}>
						<span class="swirl absolute -inset-1/4"></span>
						<!-- Crema bubbles: under milk foam there are none. After a pour they form
						     one after another as the crema settles, and the smallest pops. -->
						{#if !latte}
							{#each BUBBLES as b, i (i)}
								{#if !b.pops || pour > 0}
									<span
										class={['bubble', pour > 0 && 'forming', b.pops && 'pops']}
										style:top="{b.y}px"
										style:left="{b.x}px"
										style:width="{b.size}px"
										style:height="{b.size}px"
										style:--after="{b.after}ms"
									></span>
								{/if}
							{/each}
						{/if}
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
					{/if}
				{/key}
				{#if latte}
					{#key milkPour}
						{@const animated = milkPour > 0 && !still}
						{#if milkAlone || !filled}
							<span
								class={['milky absolute inset-0 rounded-full', animated && 'pouring']}
								style:--at="{MILK.a}ms"
							></span>
						{:else}
							<svg
								viewBox="0 0 168 168"
								class={['rosetta absolute inset-0 size-full', animated && 'pouring']}
								aria-hidden="true"
							>
								<defs>
									<filter id="foam" x="-10%" y="-10%" width="120%" height="120%">
										<feGaussianBlur stdDeviation="0.37" />
									</filter>
									{#each Object.entries(art.paints) as [key, paint] (key)}
										<linearGradient
											id="art-{art.id}-{key}"
											x1={paint.x1}
											y1={paint.y1}
											x2={paint.x2}
											y2={paint.y2}
										>
											{#each paint.stops as [offset, colour] (offset)}
												<stop {offset} stop-color={colour} />
											{/each}
										</linearGradient>
									{/each}
								</defs>
								<!-- Darker crema where the milk pushed it aside, just below each shape. -->
								<g transform="translate(1 2)">
									<g transform={artTransform(art)}>
										{#each art.parts.filter((p) => p.shade !== false) as part (part.id)}
											<path
												class="layer shade"
												d={part.d}
												style:transform-origin={part.origin}
												style:--at="{pouredAt(part.step)}ms"
												style:--for="{BLOOM}ms"
											/>
										{/each}
									</g>
								</g>
								<g filter="url(#foam)">
									<g transform={artTransform(art)}>
										{#each art.parts as part (part.id)}
											<path
												class="layer"
												d={part.d}
												fill={fill(art, part.paint)}
												fill-opacity={part.opacity}
												style:transform-origin={part.origin}
												style:--at="{pouredAt(part.step)}ms"
												style:--for="{BLOOM}ms"
											/>
										{/each}
										<!-- Drawn as the jug pulls through. -->
										<path
											class="stem"
											d={art.stem.d}
											fill={fill(art, art.stem.paint)}
											style:transform-origin={art.stem.origin}
											style:--at="{MILK.pull}ms"
											style:--for="{MILK.lift - MILK.pull}ms"
										/>
									</g>
								</g>
							</svg>
						{/if}
					{/key}
				{/if}
			</span>
		</span>
	</button>
	{#if milkStream}
		{#key milkPour}
			<MilkStream offset={INSIDE} {art} ondone={() => (milkStream = false)} />
		{/key}
	{/if}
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
		/* Blurred once into its own layer, then only turned: never re-blurred each frame. */
		will-change: transform;
	}
	.bubble.forming {
		animation: form 420ms var(--ease-out) calc(var(--land) + var(--fill) + var(--after)) backwards;
	}
	/* A few seconds later the smallest bubble pops: a quick swell, then gone. */
	.bubble.forming.pops {
		animation:
			form 420ms var(--ease-out) calc(var(--land) + var(--fill) + var(--after)) backwards,
			pop 180ms ease-out calc(var(--land) + var(--fill) + 3400ms) forwards;
	}
	@keyframes form {
		from {
			opacity: 0;
			transform: scale(0.3);
		}
	}
	@keyframes pop {
		to {
			opacity: 0;
			transform: scale(1.5);
		}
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

	/* Latte art: milk foam on the crema. */
	.layer {
		transform-box: fill-box;
		transform-origin: 50% 100%;
	}
	.layer.shade {
		fill: #6b3410;
		fill-opacity: 0.3;
	}
	.stem {
		transform-box: fill-box;
	}
	/* Each push blooms from where the milk lands, then settles. */
	.pouring .layer {
		opacity: 0;
		animation: bloom var(--for) cubic-bezier(0.2, 0.8, 0.3, 1) var(--at) forwards;
	}
	/* The stem runs down from the heart as the jug pulls through. */
	.pouring .stem {
		opacity: 0;
		transform: scale(0);
		animation: pull var(--for) var(--ease-in-out) var(--at) forwards;
	}
	@keyframes pull {
		to {
			opacity: 1;
			transform: scale(1);
		}
	}
	.milky {
		background: radial-gradient(
			circle at 46% 42%,
			#fffaf1 0%,
			#f6ead6 45%,
			#e8d4b4 85%,
			#d9bf98 100%
		);
		box-shadow: inset 0 0 18px rgb(120 80 40 / 0.25);
	}
	.milky.pouring {
		animation: fill 900ms cubic-bezier(0.25, 0.7, 0.35, 1) var(--at) backwards;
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
	@keyframes bloom {
		0% {
			opacity: 0;
			transform: scale(0.3, 0.2);
		}
		25% {
			opacity: 1;
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.coffee,
		.coffee.poured,
		.drain,
		.swirl,
		.ripple,
		.drop,
		.bubble.forming {
			animation: none;
			transition: none;
		}
		.fresh {
			display: none;
		}
		.pouring .layer,
		.pouring .stem,
		.milky.pouring {
			animation: none;
			opacity: 1;
			transform: none;
		}
	}
</style>
