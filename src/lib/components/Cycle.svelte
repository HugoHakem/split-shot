<script lang="ts">
	/**
	 * A choice inside a sentence that changes on tap: each tap moves to the next
	 * option. On its own, the old word slips up and away as the new one rises in.
	 * With `stack`, the other options lie behind the chip as a small pile (like
	 * the Shelf's), and a tap swaps cards: the one underneath swings out and comes
	 * down on top, carrying its name, while the front card swings the other way to
	 * the back of the pile, and the cards between step forward.
	 */
	import { cubicInOut, cubicOut } from 'svelte/easing';
	import type { TransitionConfig } from 'svelte/transition';

	interface Props {
		/** What is being chosen, for screen readers ("Shot size"). */
		name: string;
		value: string;
		options: { value: string; label: string }[];
		onchange: (value: string) => void;
		/** Show the other options as a pile behind the chip. */
		stack?: boolean;
	}

	let { name, value, options, onchange, stack = false }: Props = $props();

	const index = $derived(
		Math.max(
			0,
			options.findIndex((o) => o.value === value)
		)
	);
	const current = $derived(options[index]);
	/** The cards behind the front one: at most two show, however many there are. */
	const behind = $derived(stack ? Math.min(options.length - 1, 2) : 0);

	/** The current word's exact width (a rounded-down one would cut it to "…"), for the chip to fit. */
	let box = $state<DOMRectReadOnly>();
	const fit = $derived(box?.width ?? 0);

	const SWAP = 420;
	/** While cards swap: the pile behind steps forward one place. */
	let swapping = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	function next() {
		if (behind) {
			swapping = true;
			clearTimeout(timer);
			timer = setTimeout(() => (swapping = false), still() ? 0 : SWAP);
		}
		onchange(options[(index + 1) % options.length].value);
	}

	// ── The pile: where each card lies (0 is the front) ──
	interface Pose {
		y: number;
		turn: number;
		scale: number;
	}
	/** Tilt of each card behind, alternating sides (as on the Shelf). */
	const TILTS = [-3.5, 3];
	/** Each card behind sits a little lower and smaller, tilted, so its lower edge shows. */
	const pose = (depth: number): Pose =>
		depth === 0
			? { y: 0, turn: 0, scale: 1 }
			: { y: depth * 5, turn: TILTS[depth - 1], scale: 1 - depth * 0.03 };
	const place = ({ y, turn, scale }: Pose) =>
		`translateY(${y}px) rotate(${turn}deg) scale(${scale})`;

	/**
	 * A card on its way between two places, swung out to one side: `p` runs
	 * 0 → 1, and the two swapping cards are furthest apart at the middle.
	 */
	function swing(p: number, side: 1 | -1, from: Pose, to: Pose) {
		const out = Math.sin(Math.PI * p);
		const at = (a: number, b: number) => a + (b - a) * p;
		return (
			`translateX(${side * out * 46}%) translateY(${at(from.y, to.y) - out * 4}px) ` +
			`rotate(${at(from.turn, to.turn) + side * out * 9}deg) scale(${at(from.scale, to.scale)})`
		);
	}
	/** The front card's shadow, or a back card's fill and hairline, blended by how far forward it is (1 = front). */
	const look = (front: number) =>
		`box-shadow: 0 1px 2px rgb(30 14 4 / ${0.12 * front}), 0 6px 14px rgb(30 14 4 / ${0.16 * front}), ` +
		`inset 0 0 0 1px color-mix(in oklab, var(--c-pile-line) ${(1 - front) * 100}%, transparent); ` +
		`background: color-mix(in oklab, var(--c-surface2) ${front * 100}%, var(--c-pile))`;

	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** The card underneath: out to the right, then down on top (over the other from halfway). */
	const fromBack: (node: Element) => TransitionConfig = () => ({
		duration: still() ? 0 : SWAP,
		easing: cubicInOut,
		css: (t) =>
			`z-index: ${t < 0.5 ? 2 : 4}; transform: ${swing(t, 1, pose(1), pose(0))}; ${look(t)}`
	});
	/** The front card: out to the left, then to the back of the pile. */
	const toBack: (node: Element) => TransitionConfig = () => ({
		duration: still() ? 0 : SWAP,
		easing: cubicInOut,
		css: (_t, u) =>
			`z-index: ${u < 0.5 ? 4 : 0}; transform: ${swing(u, -1, pose(0), pose(behind))}; ${look(1 - u)}`
	});

	/** Without a pile: the new word rises in from below… */
	const rise: (node: Element) => TransitionConfig = () => ({
		duration: still() ? 0 : 220,
		easing: cubicOut,
		css: (t) =>
			`opacity: ${t}; transform: translateY(${(1 - t) * 70}%); filter: blur(${(1 - t) * 2}px)`
	});
	/** …as the old one slips up and away, a little faster. */
	const leave: (node: Element) => TransitionConfig = () => ({
		duration: still() ? 0 : 160,
		easing: cubicOut,
		css: (t) =>
			`opacity: ${t}; transform: translateY(${(t - 1) * 70}%); filter: blur(${(1 - t) * 2}px)`
	});
</script>

<button
	type="button"
	class={['cycle relative inline-flex max-w-full shrink-0 press', behind && 'stacked']}
	aria-label="{name}: {current?.label}{options.length > 2
		? `, ${index + 1} of ${options.length}`
		: ''}. Tap for the next."
	style:margin-bottom="{behind * 5}px"
	onclick={next}
>
	{#if behind}
		<!-- The cards behind. During a swap the first becomes the card coming forward
		     (so it hides), and the others step forward one place. -->
		{#each { length: behind }, k (k)}
			{@const depth = k + 1}
			<span
				class={['edge', swapping && 'moving']}
				style:transform={place(pose(swapping && depth > 1 ? depth - 1 : depth))}
				style:opacity={swapping && depth === 1 ? 0 : 1}
				aria-hidden="true"
			></span>
		{/each}
		<!-- The front card, with its name: a new one comes forward with each tap. -->
		{#key value}
			<span class="card" in:fromBack out:toBack aria-hidden="true">
				<span class="label">{current?.label}</span>
			</span>
		{/key}
	{/if}
	<span class="face">
		<!-- Its width follows the word, smoothly, so the sentence around it glides rather than jumps. -->
		<span class="words" style:width={fit ? `${Math.ceil(fit) + 1}px` : undefined}>
			<span class="measure" aria-hidden="true" bind:contentRect={box}>{current?.label}</span>
			{#if !behind}
				{#key value}
					<span class="word" in:rise out:leave>{current?.label}</span>
				{/key}
			{/if}
		</span>
	</span>
</button>
<!-- Says the new choice aloud after a tap (the label alone isn't announced when it changes). -->
<span class="sr-only" aria-live="polite">{name}: {current?.label}</span>

<style>
	.cycle {
		min-height: 2.75rem;
		border-radius: calc(infinity * 1px);
	}
	.cycle:focus-visible {
		outline: 2px solid var(--c-accent);
		outline-offset: 2px;
	}
	/* The chip and its cards: pills, with smoother ends where supported. */
	.face,
	.card,
	.edge {
		border-radius: calc(infinity * 1px);
	}
	@supports (corner-shape: squircle) {
		.face,
		.card,
		.edge {
			corner-shape: superellipse(1.3);
		}
	}
	.face {
		position: relative;
		display: inline-flex;
		align-items: center;
		max-width: 100%;
		min-height: 2.75rem;
		padding: 0 0.875rem;
		background: var(--c-surface2);
		color: var(--c-text);
		font-weight: 600;
	}
	/* In a pile, the cards draw the chip; the face only gives it its size. */
	.stacked .face {
		background: none;
	}
	/* Like the Shelf's piles: the cards behind are solid with a hairline; the front one casts a soft shadow. */
	.edge,
	.card {
		position: absolute;
		inset: 0;
		background: var(--c-surface2);
	}
	.edge {
		z-index: 1;
		background: var(--c-pile);
		box-shadow: inset 0 0 0 1px var(--c-pile-line);
	}
	.edge.moving {
		transition: transform 420ms cubic-bezier(0.65, 0, 0.35, 1);
	}
	.card {
		z-index: 4;
		display: flex;
		align-items: center;
		padding: 0 0.875rem;
		color: var(--c-text);
		font-weight: 600;
		box-shadow:
			0 1px 2px rgb(30 14 4 / 0.12),
			0 6px 14px rgb(30 14 4 / 0.16);
	}
	.label,
	.word {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.label {
		flex: 1;
		text-align: center;
	}
	/* Old and new word share one place while they swap; the slide is clipped to the chip. */
	.words {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		overflow: hidden;
		max-width: 14rem;
		min-height: 2.75rem;
		transition: width 220ms var(--ease-out);
	}
	/* In a pile, the width keeps pace with the swap. */
	.stacked .words {
		transition: width 420ms cubic-bezier(0.65, 0, 0.35, 1);
	}
	.measure {
		position: absolute;
		visibility: hidden;
		white-space: nowrap;
	}
	.word {
		grid-area: 1 / 1;
		line-height: 2.75rem;
	}
	@media (prefers-reduced-motion: reduce) {
		.words,
		.stacked .words,
		.edge.moving {
			transition: none;
		}
	}
</style>
