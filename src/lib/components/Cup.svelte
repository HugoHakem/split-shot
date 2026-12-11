<script lang="ts">
	/**
	 * The espresso cup seen from above. Tapping it pours a shot: a dark stream
	 * spirals in, the crema floods and settles, and with milk a latte-art heart
	 * is drawn on top. Each pour re-mounts the overlay ({#key}) so the CSS
	 * animations restart on rapid taps.
	 */
	interface Props {
		/** Increments on every pour; changing it replays the animation. */
		pour: number;
		units: 1 | 2;
		milk: boolean;
		label: string;
		disabled?: boolean;
		onpour: () => void;
	}

	let { pour, units, milk, label, disabled = false, onpour }: Props = $props();

	const SPIRAL =
		'M84 6 L102.8 9.4 L119.9 17.2 L134.5 28.8 L145.5 43.4 L152.6 60 L155.3 77.6 L153.6 95 L147.8 111.3 L138.4 125.4 L126 136.6 L111.4 144.3 L95.6 148.1 L79.7 147.9 L64.5 143.9 L51.1 136.4 L40 126.1 L32 113.5 L27.4 99.6 L26.4 85.3 L28.8 71.4 L34.5 58.8 L43 48.2 L53.6 40.1 L65.6 35 L78.3 33.1 L90.7 34.3 L102.3 38.5 L112.2 45.2 L120 53.9 L125.3 64.1 L127.9 75 L127.7 86 L124.8 96.3 L119.7 105.3 L112.6 112.6 L104.2 117.8 L95 120.7 L85.7 121.2 L76.7 119.5 L68.8 115.7 L62.2 110.2 L57.3 103.4 L54.4 95.9 L53.4 88.1 L54.4 80.7 L57.1 73.9 L61.3 68.3 L66.5 64 L72.4 61.3 L78.6 60.2 L84.5 60.6 L89.9 62.5 L94.5 65.5 L97.9 69.4 L100.1 73.9 L101.1 78.4 L100.9 82.9 L99.6 86.8 L97.5 90.1 L94.7 92.6 L91.7 94.1 L88.5 94.6 L85.6 94.4 L83.2 93.4 L81.2 91.9 L80 90.1 L79.4 88.2 L79.5 86.4 L80.1 85 L81 84';
	const HEART =
		'M84 126 C 46 100, 42 58, 66 54 C 77 52, 84 61, 84 70 C 84 61, 91 52, 102 54 C 126 58, 122 100, 84 126 Z';

	// The look of the crema follows the last pour, not the current toggle.
	let lastMilk = $state(false);
	let lastUnits = $state<1 | 2>(2);

	function tap() {
		lastMilk = milk;
		lastUnits = units;
		onpour();
	}
</script>

<div class="relative">
	{#key pour}
		{#if pour > 0}
			<span
				aria-hidden="true"
				class="float pointer-events-none absolute inset-x-0 -top-2 flex items-baseline justify-center gap-1.5 text-accent-text"
			>
				<span class="font-display text-[28px] font-extrabold">+1</span>
				<span class="text-sm font-semibold">{lastUnits === 2 ? 'double' : 'single'}</span>
			</span>
		{/if}
	{/key}
	<button
		type="button"
		onclick={tap}
		{disabled}
		aria-label={label}
		class="flex size-[260px] items-center justify-center rounded-full bg-saucer shadow-[0_0_0_1px_var(--c-line)] transition-transform active:scale-[0.98] disabled:opacity-60"
	>
		<span
			class="flex size-[204px] items-center justify-center rounded-full bg-porcelain shadow-[0_6px_18px_rgb(30_14_4/0.25)]"
		>
			<span
				class={['crema relative size-[168px] overflow-hidden rounded-full', lastMilk && 'latte']}
			>
				<span class="swirl absolute -inset-1/4"></span>
				<span class="bubble top-[50px] left-[58px] size-[9px]"></span>
				<span class="bubble top-[92px] left-[104px] size-[6px]"></span>
				{#key pour}
					{#if pour > 0}
						<span class={['pour absolute inset-0', lastUnits === 2 && 'dbl', lastMilk && 'milk']}>
							<span class="flood absolute inset-0 rounded-full"></span>
							<svg viewBox="0 0 168 168" class="absolute inset-0 size-full" aria-hidden="true">
								<path
									class="spiral"
									pathLength="1000"
									d={SPIRAL}
									fill="none"
									stroke="#2A1105"
									stroke-width="9"
									stroke-linecap="round"
								/>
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
							<span class="stream absolute top-[70px] left-[70px] size-7 rounded-full"></span>
							<span class="pour-ring absolute inset-1.5 rounded-full"></span>
						</span>
					{/if}
				{/key}
			</span>
		</span>
	</button>
</div>

<style>
	.crema {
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
		animation: breathe 6s ease-in-out infinite;
	}
	.crema.latte {
		background: radial-gradient(
			circle at 46% 44%,
			#f1ddbf 0%,
			#d9b288 22%,
			#c08e5e 50%,
			#9c6a3e 78%,
			#7a4c26 100%
		);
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

	.flood {
		opacity: 0;
		background: radial-gradient(
			circle,
			#2a1105 0%,
			#4e230b 50%,
			rgb(110 55 20 / 0.7) 75%,
			rgb(110 55 20 / 0) 100%
		);
		animation: flood 1.2s ease-out forwards;
	}
	.spiral {
		opacity: 0;
		stroke-dasharray: 1000;
		stroke-dashoffset: 1000;
		animation: spiral 0.95s cubic-bezier(0.35, 0.1, 0.3, 1) forwards;
	}
	.stream {
		opacity: 0;
		background: radial-gradient(circle, #1e0b03 0%, #3a1a08 55%, rgb(58 26 8 / 0) 100%);
		animation: stream 0.9s ease-in-out;
	}
	.pour-ring {
		opacity: 0;
		border: 3px solid rgb(255 238 210 / 0.75);
		animation: pour-ring 1.1s ease-out 0.55s;
	}
	.heart,
	.heartfill {
		opacity: 0;
	}
	.heart {
		stroke-dasharray: 1000;
		stroke-dashoffset: 1000;
	}
	.milk .heart {
		animation: heart 0.8s ease-in-out 0.9s forwards;
	}
	.milk .heartfill {
		animation: fill 0.5s ease-out 1.5s forwards;
	}

	/* A double pours longer. */
	.dbl .spiral {
		animation-duration: 1.35s;
	}
	.dbl .flood {
		animation-duration: 1.6s;
	}
	.dbl .stream {
		animation-duration: 1.3s;
	}
	.dbl.milk .heart {
		animation-delay: 1.3s;
	}
	.dbl.milk .heartfill {
		animation-delay: 1.9s;
	}

	.float {
		opacity: 0;
		animation: float 1.1s ease-out forwards;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes breathe {
		50% {
			transform: scale(1.015);
		}
	}
	@keyframes spiral {
		0% {
			opacity: 1;
			stroke-dashoffset: 1000;
		}
		70% {
			opacity: 1;
			stroke-dashoffset: 0;
		}
		100% {
			opacity: 0;
			stroke-dashoffset: 0;
		}
	}
	@keyframes flood {
		0% {
			opacity: 0.95;
			transform: scale(0);
		}
		55% {
			opacity: 0.85;
			transform: scale(1);
		}
		100% {
			opacity: 0;
			transform: scale(1.05);
		}
	}
	@keyframes stream {
		0% {
			opacity: 0;
			transform: scale(0.4);
		}
		15% {
			opacity: 1;
			transform: scale(1);
		}
		80% {
			opacity: 1;
			transform: scale(0.9);
		}
		100% {
			opacity: 0;
			transform: scale(0.3);
		}
	}
	@keyframes pour-ring {
		0% {
			transform: scale(0.15);
			opacity: 0.8;
		}
		100% {
			transform: scale(1);
			opacity: 0;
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
	@keyframes fill {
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
		.crema,
		.swirl,
		.flood,
		.spiral,
		.stream,
		.pour-ring,
		.float {
			animation: none;
		}
		.milk .heart {
			animation: none;
			opacity: 1;
			stroke-dashoffset: 0;
		}
		.milk .heartfill {
			animation: none;
			opacity: 0.92;
		}
	}
</style>
