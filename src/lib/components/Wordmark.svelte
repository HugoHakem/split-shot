<script lang="ts">
	/**
	 * The Split Shot wordmark: SPLIT stacked on SHOT, sharing the S and the T.
	 * The middle letters form an espresso machine, and two streams pour into a
	 * cup shaped like the O. Drawn for the project; the lettering takes the
	 * page's text colour and the espresso its accent, so it follows the theme.
	 * .github/assets/wordmark-{light,dark}.svg are fixed-colour copies for the README.
	 * The wordmark and the opening are reserved to the project (README, "Name and
	 * visuals"): the code is AGPL, the design is not licensed for other brands.
	 *
	 * With `intro`, it plays the landing page's opening, about 2.4 s:
	 *   0.0 s  an espresso machine, seen from the front
	 *   0.45 s it turns to the side in one movement (0.6 s): each piece of the
	 *          machine morphs from the front drawing through the turning one to
	 *          the side one without stopping there; the gauge, needle and slit
	 *          ride along; the side face lightens while the front face darkens
	 *   0.9 s  the cup slides in under the brew head
	 *   1.15 s two streams pour
	 *   1.6 s  impact: the espresso rises and a few drops jump out; the machine's
	 *          body and top bend into P-H and L; S and T pop out together from
	 *          the centre, well tilted, past their place, and settle back
	 * The drawings are in design/opening/, turned into shapes and movements by
	 * scripts/wordmark-intro.js (#lib/wordmark-intro.ts). Timing is CSS, except
	 * the morphs, which are SVG's own animation (the only way to change a shape
	 * in every browser); they are lined up with the CSS clock once the page runs.
	 * Skipped with reduced motion, or once `intro-seen` is on <html> (set for
	 * the rest of the visit, or by a tap; see app.html and the landing page).
	 */
	import { L_FROM, L_TO, PH_FROM, PH_TO, TURN_DETAILS, TURN_PIECES } from '#lib/wordmark-intro.js';

	interface Props {
		class?: string;
		intro?: boolean;
		/** The streams pour on a loop: the app's loading screen. */
		pouring?: boolean;
	}

	let { class: className = '', intro = false, pouring = false }: Props = $props();

	/** The I and the spout bar: the machine's head, in both views. */
	const MACHINE =
		'M 722.24 648.52 C 717.48 646.43 714.72 634.68 718.18 631.22 C 718.83 630.57 719.17 629.84 718.93 629.61 C 718.70 629.38 666.47 628.74 602.88 628.19 C 478.91 627.11 482.57 627.29 480.50 622.29 C 478.98 618.59 479.98 590.67 481.71 588.77 C 484.02 586.21 507.61 586.66 625.00 591.50 C 645.08 592.33 678.83 593.67 700.00 594.48 C 721.17 595.29 746.25 596.26 755.73 596.63 L 772.96 597.31 773.23 490.33 L 773.50 383.35 776.18 379.30 C 781.45 371.34 784.89 370.50 812.00 370.50 C 838.47 370.50 842.09 371.32 847.64 378.60 C 853.13 385.79 852.91 380.63 852.94 503.00 L 852.97 616.50 850.73 620.50 C 846.77 627.57 842.33 629.00 824.29 629.00 C 808.43 629.00 807.90 629.13 810.68 632.20 C 813.58 635.40 813.06 643.39 809.73 646.73 L 806.96 649.50 766.23 649.73 C 732.69 649.92 724.93 649.70 722.24 648.52 Z';

	/** Drops thrown out of the cup at the impact: where they land, relative. */
	const DROPS = [
		{ r: 7, dx: -110, dy: -120 },
		{ r: 5, dx: -40, dy: -170 },
		{ r: 6, dx: 60, dy: -160 },
		{ r: 5, dx: 120, dy: -110 }
	];

	let svg: SVGSVGElement;

	// The morph runs on SVG's clock, which starts when the SVG appears; the rest
	// runs on CSS's. Once the page runs, set SVG's clock to CSS's (it differs
	// when the page was opened from another one in the app).
	$effect(() => {
		if (!intro) return;
		const clock = svg.querySelector('.side')?.getAnimations().at(-1);
		if (typeof clock?.currentTime === 'number') svg.setCurrentTime(clock.currentTime / 1000);
	});
</script>

<svg
	bind:this={svg}
	viewBox="120 361 1013 606"
	class={[className, intro && 'intro', pouring && 'pouring']}
	role="img"
	aria-label="Split Shot"
>
	<!-- S -->
	<path
		class="ink pop s"
		fill-rule="evenodd"
		d="M 161.71 948.94 C 148.78 946.97 138.44 939.44 133.14 928.12 L 130.50 922.50 130.21 877.13 C 129.89 826.35 129.93 825.94 136.73 818.00 C 138.74 815.65 142.66 812.67 145.44 811.37 L 150.50 809.02 201.20 809.01 C 259.61 809.00 259.99 808.96 267.01 802.14 C 277.72 791.76 280.14 764.48 272.42 741.13 C 268.79 730.15 263.51 723.55 229.42 687.36 C 159.91 613.59 154.47 607.27 145.67 590.23 C 139.44 578.16 133.74 560.61 130.99 545.00 C 127.93 527.67 126.85 464.80 129.37 450.36 C 135.46 415.39 151.66 391.24 177.50 378.61 C 196.70 369.22 199.03 369.00 278.26 369.00 C 354.55 369.00 351.88 368.74 359.28 376.96 C 365.81 384.23 366.17 386.43 365.81 417.01 C 365.46 446.99 365.16 448.28 357.04 455.23 C 350.40 460.92 349.56 461.00 299.50 461.00 C 267.66 461.00 252.55 461.35 249.86 462.16 C 232.91 467.24 225.95 493.63 236.04 514.50 C 240.77 524.27 253.69 539.69 290.52 579.50 C 328.48 620.54 338.14 633.27 350.46 658.50 C 362.25 682.64 363.84 689.38 365.00 720.00 C 366.23 752.48 366.21 827.66 364.97 844.00 C 360.56 901.73 334.90 936.79 289.02 947.76 C 281.50 949.56 172.39 950.57 161.71 948.94 Z"
	/>
	<!-- P and H (the P’s stem runs into the H) -->
	<path
		class="ink settle ph"
		fill-rule="evenodd"
		d="M 397.59 949.92 C 391.03 948.32 387.31 945.34 384.39 939.37 L 381.69 933.85 382.42 662.34 C 383.02 439.68 383.39 390.03 384.49 386.37 C 386.45 379.86 390.23 375.53 396.74 372.33 L 402.50 369.50 467.00 369.20 C 507.98 369.00 534.42 369.28 539.50 369.94 C 559.81 372.60 574.68 386.94 577.93 407.02 C 579.60 417.26 579.28 521.53 577.56 531.18 C 574.34 549.24 561.61 562.74 543.31 567.51 C 538.76 568.69 530.42 569.00 502.95 569.00 L 468.32 569.00 467.66 621.25 C 467.30 649.99 466.70 693.25 466.34 717.39 C 465.70 759.40 465.76 761.35 467.53 762.64 C 470.42 764.76 510.26 764.60 512.03 762.47 C 513.03 761.26 513.15 754.78 512.58 731.93 C 511.81 700.72 512.05 698.44 516.77 692.13 C 521.86 685.31 525.71 684.46 549.97 684.80 C 573.91 685.13 576.66 685.75 582.70 692.12 C 589.73 699.55 589.29 692.77 589.92 802.00 C 590.47 895.63 590.59 900.67 592.37 904.00 C 596.88 912.46 600.93 914.80 613.19 916.07 C 624.16 917.21 627.79 918.83 634.65 925.69 C 645.87 936.92 646.47 947.02 636.09 950.07 C 633.71 950.77 614.75 951.02 580.00 950.81 C 506.18 950.37 512.51 956.08 512.50 890.00 L 512.50 845.50 486.79 845.23 L 461.08 844.97 460.79 890.90 L 460.50 936.83 457.49 941.11 C 451.64 949.44 447.93 950.47 423.03 950.69 C 411.19 950.80 399.74 950.45 397.59 949.92 Z M 521.99 487.51 C 527.14 484.84 528.00 482.55 527.99 471.53 C 527.96 453.08 527.78 452.98 491.00 453.06 C 453.04 453.13 452.64 453.34 453.21 472.65 C 453.52 483.36 454.62 486.06 459.50 488.05 C 463.42 489.66 518.77 489.17 521.99 487.51 Z"
	/>
	<!-- L -->
	<path
		class="ink settle l"
		fill-rule="evenodd"
		d="M 637.00 586.05 C 598.90 585.42 598.41 585.33 594.94 577.68 C 592.02 571.24 591.98 387.84 594.91 381.40 C 598.63 373.20 600.69 372.54 623.65 372.19 C 639.66 371.95 644.52 372.19 647.32 373.36 C 654.57 376.39 654.13 371.30 654.33 455.86 C 654.42 497.64 654.73 532.04 655.00 532.30 C 655.27 532.55 676.20 533.15 701.50 533.63 C 761.28 534.76 757.34 532.67 756.81 563.01 L 756.50 580.96 753.73 583.73 L 750.96 586.50 710.73 586.55 C 688.60 586.57 655.42 586.35 637.00 586.05 Z"
	/>
	<!-- T -->
	<path
		class="ink pop t"
		fill-rule="evenodd"
		d="M 978.73 949.96 C 969.95 947.78 965.07 943.81 960.37 935.00 C 958.56 931.62 958.48 923.53 958.00 696.50 L 957.50 461.50 921.50 461.00 C 880.91 460.44 881.31 460.51 873.80 452.20 C 867.89 445.66 867.50 443.38 867.50 415.50 C 867.50 385.91 867.93 383.68 875.03 376.80 C 883.03 369.06 875.62 369.50 997.00 369.50 C 1117.18 369.50 1109.89 369.09 1117.61 376.21 C 1124.93 382.95 1125.51 385.74 1125.45 414.00 C 1125.39 441.69 1124.75 445.59 1119.19 452.09 C 1112.10 460.37 1109.35 460.98 1078.75 460.99 L 1052.00 461.00 1052.00 694.46 C 1052.00 926.38 1051.99 927.96 1049.98 933.33 C 1047.55 939.83 1042.29 945.51 1036.07 948.37 C 1030.98 950.71 986.73 951.93 978.73 949.96 Z"
	/>
	<!-- I and the machine’s spout bar -->
	<path class="ink settle" fill-rule="evenodd" d={MACHINE} />
	<!-- the cup (O) and its handle -->
	<path
		class="ink cup"
		fill-rule="evenodd"
		d="M 728.50 958.41 C 726.85 958.18 721.96 957.51 717.64 956.92 C 638.45 946.20 584.09 856.31 609.97 778.87 C 622.79 740.50 656.14 705.01 681.07 703.23 C 697.89 702.02 704.20 707.85 704.15 724.55 C 704.12 736.27 702.84 738.68 693.88 743.99 C 672.62 756.58 657.07 781.61 653.92 808.30 C 646.52 871.04 707.18 918.08 769.50 897.92 C 804.23 886.69 828.00 854.40 828.00 818.45 C 828.00 789.24 812.64 760.21 788.79 744.36 C 779.76 738.35 778.71 736.02 779.16 722.89 C 779.53 712.39 780.56 709.91 786.36 705.58 C 790.19 702.72 802.09 702.15 809.27 704.48 C 826.59 710.11 853.91 736.98 865.33 759.64 L 867.93 764.79 878.41 764.25 C 897.58 763.28 911.28 768.07 923.08 779.90 C 952.09 808.97 942.02 856.65 903.50 872.60 C 896.87 875.35 895.73 875.50 881.88 875.50 L 867.27 875.50 863.66 882.50 C 843.87 920.96 806.00 949.25 764.69 956.44 C 755.73 958.00 733.95 959.19 728.50 958.41 Z M 896.50 845.44 C 922.14 833.25 914.34 793.05 886.00 791.30 C 876.83 790.73 876.60 791.01 878.04 800.89 C 879.21 808.85 878.83 833.78 877.39 843.89 L 876.76 848.27 884.63 847.81 C 889.43 847.53 894.06 846.61 896.50 845.44 Z"
	/>
	<!-- the espresso in the cup -->
	<path
		class="crema coffee"
		fill-rule="evenodd"
		d="M 721.31 889.57 C 705.46 886.57 691.96 880.68 681.46 872.20 C 673.16 865.49 673.24 865.33 685.70 864.35 C 713.53 862.16 806.58 863.71 805.72 866.35 C 804.12 871.28 782.95 883.38 768.50 887.62 C 757.43 890.88 733.42 891.87 721.31 889.57 Z"
	/>
	<!-- the streams -->
	<path
		class="crema stream"
		fill-rule="evenodd"
		d="M 716.67 843.25 C 712.03 778.52 713.93 748.47 725.49 704.15 C 729.56 688.52 732.35 672.48 731.49 669.59 C 731.31 668.99 730.91 665.67 730.59 662.20 L 730.02 655.90 735.76 656.20 L 741.50 656.50 742.01 663.50 C 742.84 675.01 741.51 684.32 735.64 708.00 C 724.24 754.04 722.19 789.06 727.61 845.25 L 728.26 852.00 722.78 852.00 L 717.30 852.00 716.67 843.25 Z"
	/>
	<path
		class="crema stream right"
		fill-rule="evenodd"
		d="M 753.64 850.25 C 754.11 849.29 754.53 818.12 754.58 781.00 C 754.65 723.38 754.90 712.11 756.29 703.99 C 759.46 685.57 764.68 671.19 772.18 660.25 L 775.10 656.00 782.05 656.00 C 790.20 656.00 790.14 655.90 785.04 661.69 C 777.05 670.77 771.37 683.60 767.88 700.50 C 765.65 711.26 765.60 712.93 765.51 777.50 C 765.45 813.80 765.04 845.41 764.58 847.75 L 763.74 852.00 758.27 852.00 C 753.39 852.00 752.88 851.81 753.64 850.25 Z"
	/>

	{#if intro}
		<!-- The turn: front, turning, side. The side's body and top bend into P-H
		     and L at the impact; the front and turning drawings paint on top. -->
		<g class="only-intro turn">
			<g class="side">
				<path class="ink" fill-rule="evenodd" d={PH_FROM}>
					<animate
						attributeName="d"
						values="{PH_FROM};{PH_TO}"
						begin="1.6s"
						dur="0.45s"
						fill="freeze"
						calcMode="spline"
						keyTimes="0;1"
						keySplines="0.23 1 0.32 1"
					/>
				</path>
				<path class="ink" d={L_FROM}>
					<animate
						attributeName="d"
						values="{L_FROM};{L_TO}"
						begin="1.62s"
						dur="0.45s"
						fill="freeze"
						calcMode="spline"
						keyTimes="0;1"
						keySplines="0.23 1 0.32 1"
					/>
				</path>
				<path class="ink" fill-rule="evenodd" d={MACHINE} />
			</g>
			<!-- The turn: each piece morphs front → turning → side in one movement,
			     eased in, and out through the middle pose without stopping. -->
			<g class="pieces">
				{#each TURN_PIECES as piece, i (i)}
					<!-- A piece on the front face also gets a shadow copy that morphs
					     with it and fades in as the face turns away. -->
					{#each piece.dim ? ['ink', 'shade dim'] : ['ink'] as paint (paint)}
						<path class={paint} d={piece.front}>
							<animate
								attributeName="d"
								values="{piece.front};{piece.turning};{piece.side}"
								begin="0.45s"
								dur="0.6s"
								fill="freeze"
								calcMode="spline"
								keyTimes="0;0.5;1"
								keySplines="0.45 0 0.8 0.6;0.2 0.4 0.55 1"
							/>
						</path>
					{/each}
				{/each}
				<!-- The I and spout bar fade in as the turn ends, where the
				     portafilter has become the spouts. -->
				<path class="ink head-in" fill-rule="evenodd" d={MACHINE} />
			</g>
			<!-- Details drawn as in the turning pose, carried onto the other two. -->
			{#each TURN_DETAILS as detail (detail.name)}
				<path
					class={['detail', detail.paint, detail.name, detail.fade && `fade-${detail.fade}`]}
					d={detail.d}
					style:--front={detail.front}
					style:--side={detail.side}
				/>
			{/each}
		</g>
		{#each DROPS as drop, i (i)}
			<circle
				class="only-intro crema drop"
				cx="742"
				cy="858"
				r={drop.r}
				style:--dx="{drop.dx}px"
				style:--dy="{drop.dy}px"
				style:animation-delay="{1600 + i * 18}ms"
			/>
		{/each}
	{/if}
</svg>

<style>
	.ink {
		fill: var(--c-text);
	}
	.crema {
		fill: var(--c-accent);
	}
	.hole {
		fill: var(--c-bg);
	}
	/* The side face in shadow while the machine turns. */
	.shade {
		fill: color-mix(in oklab, var(--c-text) 85%, var(--c-bg));
	}
	.only-intro {
		display: none;
	}

	/* The opening (timeline in the comment above). */
	@media (prefers-reduced-motion: no-preference) {
		.intro .only-intro {
			display: inline;
		}
		/* S and T lean past the edges while they settle. */
		.intro {
			overflow: visible;
		}

		/* The machine appears, then turns (0.45–1.05 s, the pieces' morph in the
		   markup). At 1.05 s the side's own pieces, the same silhouette, take over. */
		.intro .turn {
			transform-box: view-box;
			animation:
				fade-up 300ms var(--ease-out) both,
				hide 1ms 2070ms both;
		}
		.intro .pieces {
			animation: hide 1ms 1050ms both;
		}
		.intro .side {
			animation:
				show 1ms 1050ms both,
				hide 1ms 2070ms both;
		}

		/* Details ride along with the same easing as the morph: in from the
		   front pose, through the turning pose (as drawn), out to the side one. */
		.intro .detail {
			transform-box: view-box;
			transform-origin: 0 0;
			animation: ride 600ms linear 450ms both;
		}
		/* As it turns, the side face's shadow lifts and the front face's deepens. */
		.intro .detail.fade-out {
			animation:
				ride 600ms linear 450ms both,
				lift 600ms linear 450ms both;
		}
		.intro .detail.fade-in {
			animation:
				ride 600ms linear 450ms both,
				deepen 600ms var(--ease-in-out) 450ms both;
		}
		/* The right leg and group head sit on the front face: they darken too. */
		.intro .pieces .dim {
			animation: deepen 600ms var(--ease-in-out) 450ms both;
		}
		.intro .head-in {
			animation: show 180ms var(--ease-out) 870ms both;
		}
		/* The slit stays under the group head until the impact. */
		.intro .detail.slit {
			animation:
				ride 600ms linear 450ms both,
				hide 120ms 1600ms both;
		}
		.intro .settle {
			animation: show 1ms 2070ms both;
		}

		/* The cup slides in under the brew head. */
		.intro .cup {
			animation: slide-in 320ms var(--ease-out) 900ms both;
		}

		/* Falling: slow at the spout, faster as it drops. */
		.intro .stream {
			animation: pour 450ms cubic-bezier(0.55, 0, 1, 0.45) 1150ms both;
		}
		.intro .stream.right {
			animation-delay: 1180ms;
		}

		.intro .coffee {
			animation: rise 560ms var(--ease-out) 1600ms both;
		}

		.intro .drop {
			transform-box: fill-box;
			transform-origin: center;
			animation: splash 520ms var(--ease-out) both;
		}

		/* S and T pop out together from the centre, small and leaning in toward
		   the cup, swing outward past their place as if thrown by the splash, and
		   settle back upright on their base. */
		.intro .pop {
			transform-box: fill-box;
			transform-origin: 50% 100%;
			animation: pop-out 750ms linear 1650ms both;
		}
		.intro .s {
			--from: 90px;
			--tilt: 12deg;
		}
		.intro .t {
			--from: -90px;
			--tilt: -12deg;
		}

		:global(.intro-seen) .intro * {
			animation: none;
		}
		:global(.intro-seen) .intro .only-intro {
			display: none;
		}
	}

	@keyframes fade-up {
		from {
			opacity: 0;
			transform: translateY(24px);
		}
	}
	@keyframes ride {
		0% {
			transform: var(--front);
			animation-timing-function: cubic-bezier(0.45, 0, 0.8, 0.6);
		}
		50% {
			transform: none;
			animation-timing-function: cubic-bezier(0.2, 0.4, 0.55, 1);
		}
		100% {
			transform: var(--side);
		}
	}
	@keyframes lift {
		to {
			opacity: 0;
		}
	}
	@keyframes deepen {
		from {
			opacity: 0;
		}
		to {
			opacity: 0.9;
		}
	}
	@keyframes show {
		from {
			opacity: 0;
		}
	}
	@keyframes hide {
		to {
			opacity: 0;
		}
	}
	@keyframes slide-in {
		from {
			opacity: 0;
			transform: translateX(90px);
		}
	}
	@keyframes pour {
		from {
			clip-path: inset(0 0 100% 0);
		}
		to {
			clip-path: inset(0 0 0 0);
		}
	}

	/* Loading: the streams fall from the spout, run a moment, then stop at the
	   top and drain into the cup, again and again. */
	@media (prefers-reduced-motion: no-preference) {
		.pouring .stream {
			animation: pour-loop 1800ms cubic-bezier(0.45, 0, 0.55, 1) infinite;
		}
		.pouring .stream.right {
			animation-delay: 60ms;
		}
	}
	@keyframes pour-loop {
		0% {
			clip-path: inset(0 0 100% 0);
		}
		35%,
		65% {
			clip-path: inset(0 0 0 0);
		}
		100% {
			clip-path: inset(100% 0 0 0);
		}
	}
	@keyframes rise {
		from {
			clip-path: inset(100% 0 0 0);
		}
		to {
			clip-path: inset(0 0 0 0);
		}
	}
	@keyframes splash {
		0% {
			opacity: 0;
			transform: translate(0, 0) scale(0.5);
		}
		10% {
			opacity: 1;
		}
		55% {
			opacity: 1;
			transform: translate(calc(var(--dx) * 0.75), var(--dy)) scale(1);
		}
		100% {
			opacity: 0;
			transform: translate(var(--dx), calc(var(--dy) * 0.55)) scale(0.7);
		}
	}
	@keyframes pop-out {
		0% {
			opacity: 0;
			transform: translateX(var(--from)) rotate(var(--tilt)) scale(0.6);
			animation-timing-function: var(--ease-out);
		}
		45% {
			opacity: 1;
			transform: translateX(calc(var(--from) * -0.15)) rotate(calc(var(--tilt) * -0.33)) scale(1.04);
			animation-timing-function: ease-in-out;
		}
		75% {
			transform: translateX(calc(var(--from) * 0.03)) rotate(calc(var(--tilt) * 0.1));
			animation-timing-function: ease-in-out;
		}
		100% {
			transform: none;
		}
	}
</style>
