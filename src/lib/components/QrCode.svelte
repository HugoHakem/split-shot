<script lang="ts">
	/**
	 * A QR code in the app's hand: ink on porcelain (dark on light in both themes,
	 * so it always scans), modules with soft corners and the three corner eyes as
	 * rounded squares. Error correction Q (about a quarter can be lost), which
	 * keeps the softened shapes readable; the standard four-module quiet zone.
	 */
	import { encode } from 'uqr';

	interface Props {
		/** What the code holds: the invite link. */
		value: string;
		/** What it is, for screen readers. */
		label: string;
		class?: string;
	}

	let { value, label, class: className = '' }: Props = $props();

	const QUIET = 4;
	/** Each module's corner radius, in modules: soft, still square enough to scan. */
	const R = 0.28;

	const qr = $derived(encode(value, { ecc: 'Q', border: 0 }));

	/** The three 7×7 finder patterns (top left, top right, bottom left). */
	const eyes = $derived([
		[0, 0],
		[qr.size - 7, 0],
		[0, qr.size - 7]
	]);
	const inEye = (x: number, y: number) =>
		eyes.some(([ex, ey]) => x >= ex && x < ex + 7 && y >= ey && y < ey + 7);

	/** Every dark module outside the eyes, as one path of rounded squares. */
	const modules = $derived.by(() => {
		const side = 1 - 2 * R;
		const square = (x: number, y: number) =>
			`M${x + R} ${y}h${side}a${R} ${R} 0 0 1 ${R} ${R}v${side}a${R} ${R} 0 0 1 -${R} ${R}` +
			`h-${side}a${R} ${R} 0 0 1 -${R} -${R}v-${side}a${R} ${R} 0 0 1 ${R} -${R}z`;
		let d = '';
		qr.data.forEach((row, y) =>
			row.forEach((dark, x) => {
				if (dark && !inEye(x, y)) d += square(x, y);
			})
		);
		return d;
	});
</script>

<svg
	viewBox="{-QUIET} {-QUIET} {qr.size + 2 * QUIET} {qr.size + 2 * QUIET}"
	role="img"
	aria-label={label}
	class={className}
	shape-rendering="geometricPrecision"
>
	<rect
		x={-QUIET}
		y={-QUIET}
		width={qr.size + 2 * QUIET}
		height={qr.size + 2 * QUIET}
		rx="3"
		fill="var(--c-porcelain)"
	/>
	<path d={modules} fill="var(--c-ink)" />
	{#each eyes as [x, y] (`${x},${y}`)}
		<rect
			x={x + 0.5}
			y={y + 0.5}
			width="6"
			height="6"
			rx="1.7"
			fill="none"
			stroke="var(--c-ink)"
			stroke-width="1"
		/>
		<rect x={x + 2} y={y + 2} width="3" height="3" rx="0.9" fill="var(--c-ink)" />
	{/each}
</svg>
