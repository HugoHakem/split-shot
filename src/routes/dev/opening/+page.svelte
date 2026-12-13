<script lang="ts">
	/**
	 * The landing page's opening with a timeline: drag to any moment, play at
	 * full speed or slowed down. The drawings are in design/opening/ (rebuild
	 * with `node scripts/wordmark-intro.js`); the timing is in Wordmark.svelte,
	 * and this page picks up edits to either as you save. Dev server only. With
	 * reduced motion turned on in the system, the opening does not play.
	 */
	import Wordmark from '#lib/components/Wordmark.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';

	const END = 2700;
	const MARKS = [
		{ at: 0, label: 'Front' },
		{ at: 450, label: 'Turn' },
		{ at: 900, label: 'Cup' },
		{ at: 1150, label: 'Pour' },
		{ at: 1600, label: 'Impact' },
		{ at: 1650, label: 'S and T' },
		{ at: 2400, label: 'Done' }
	];
	const SPEEDS = [1, 0.5, 0.25, 0.1];

	let box: HTMLDivElement;
	let time = $state(0);
	let speed = $state(1);
	let playing = $state(true);

	/** Show the opening at `ms`: every CSS animation and SVG's clock. */
	function seek(ms: number) {
		const svg = box?.querySelector('svg');
		if (!svg) return;
		for (const animation of svg.getAnimations({ subtree: true })) {
			animation.pause();
			animation.currentTime = ms;
		}
		svg.pauseAnimations();
		svg.setCurrentTime(ms / 1000);
	}

	// Playing is done by seeking on every frame, so any speed works for both clocks.
	$effect(() => {
		document.documentElement.classList.remove('intro-seen');
		if (!playing) return;
		let last = performance.now();
		let frame = requestAnimationFrame(function step(now) {
			time = Math.min(END, time + (now - last) * speed);
			last = now;
			seek(time);
			if (time >= END) playing = false;
			else frame = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(frame);
	});

	function play() {
		if (time >= END) time = 0;
		playing = true;
	}

	function scrub(event: Event) {
		playing = false;
		time = Number((event.currentTarget as HTMLInputElement).value);
		seek(time);
	}
</script>

<svelte:head><title>Opening · Split Shot</title></svelte:head>

<main class="mx-auto flex min-h-dvh max-w-2xl flex-col gap-8 px-6 py-8">
	<header class="flex items-center justify-between">
		<h1 class="font-display text-2xl font-bold tracking-[-0.03em]">The opening</h1>
		<ThemeToggle />
	</header>

	<div bind:this={box} class="flex justify-center py-6">
		<Wordmark intro class="w-full max-w-[420px]" />
	</div>

	<div class="flex flex-col gap-3">
		<div class="flex items-center gap-4">
			<button
				type="button"
				class="min-h-11 min-w-20 press pill bg-accent px-4 font-semibold text-on-accent"
				onclick={() => (playing ? (playing = false) : play())}
			>
				{playing ? 'Pause' : 'Play'}
			</button>
			<span class="font-mono text-sm text-muted tabular-nums">
				{Math.round(time).toString().padStart(4, ' ')} ms
			</span>
			<label class="ml-auto flex items-center gap-2 text-sm text-muted">
				Speed
				<select bind:value={speed} class="min-h-11 squircle border border-line bg-surface px-3">
					{#each SPEEDS as s (s)}<option value={s}>{s}×</option>{/each}
				</select>
			</label>
		</div>
		<input
			type="range"
			min="0"
			max={END}
			step="10"
			value={time}
			oninput={scrub}
			aria-label="Time"
			class="w-full accent-[var(--c-accent)]"
		/>
		<div class="flex flex-wrap gap-2">
			{#each MARKS as mark (mark.at)}
				<button
					type="button"
					class="min-h-11 press pill border border-line px-3 text-sm"
					onclick={() => {
						playing = false;
						time = mark.at;
						seek(time);
					}}
				>
					{mark.label} <span class="text-muted">{mark.at}</span>
				</button>
			{/each}
		</div>
	</div>
</main>
