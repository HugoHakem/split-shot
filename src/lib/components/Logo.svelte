<script lang="ts">
	/**
	 * Split Shot's cup from above: espresso and crema split by a line of
	 * porcelain. `mark` is the flat version of the app icon (favicon, headers);
	 * `hero` is the shaded one for the landing page, on its saucer.
	 */
	interface Props {
		variant?: 'mark' | 'hero';
		class?: string;
	}

	let { variant = 'mark', class: className = '' }: Props = $props();

	// The split runs corner to corner through the coffee's centre.
	const C = { x: 124, y: 130, r: 84 };
	const d = C.r * Math.SQRT1_2;
	const [ax, ay, bx, by] = [C.x + d, C.y - d, C.x - d, C.y + d].map((n) => Math.round(n * 10) / 10);
</script>

{#if variant === 'mark'}
	<svg viewBox="60 60 392 392" class={className} aria-hidden="true">
		<circle cx="256" cy="256" r="196" fill="#2A1D16" />
		<g transform="translate(-20 0)">
			<rect x="340" y="230" width="104" height="52" rx="26" fill="#F6E7D2" />
			<circle cx="256" cy="256" r="134" fill="#F6E7D2" />
			<circle cx="256" cy="256" r="106" fill="#7A4521" />
			<path d="M331 181A106 106 0 0 1 181 331Z" fill="#E9B97A" />
			<path d="M331 181L181 331" stroke="#F6E7D2" stroke-width="7" />
		</g>
	</svg>
{:else}
	<svg viewBox="0 0 260 260" class={className} aria-hidden="true">
		<defs>
			<radialGradient id="logo-espresso" cx="40%" cy="38%" r="70%">
				<stop offset="0" stop-color="#6b3714" />
				<stop offset="0.55" stop-color="#3f1d09" />
				<stop offset="1" stop-color="#220d03" />
			</radialGradient>
			<radialGradient id="logo-crema" cx="62%" cy="66%" r="62%">
				<stop offset="0" stop-color="#f1cf98" />
				<stop offset="0.45" stop-color="#d9a262" />
				<stop offset="1" stop-color="#a8652c" />
			</radialGradient>
			<radialGradient id="logo-depth" cx="50%" cy="50%" r="50%">
				<stop offset="0.78" stop-color="#1e0b03" stop-opacity="0" />
				<stop offset="1" stop-color="#1e0b03" stop-opacity="0.45" />
			</radialGradient>
			<filter id="logo-lift" x="-20%" y="-20%" width="140%" height="150%">
				<feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#1e0e04" flood-opacity="0.28" />
			</filter>
		</defs>
		<circle class="saucer" cx="130" cy="130" r="126" />
		<g filter="url(#logo-lift)">
			<rect class="porcelain" x="212" y="117" width="38" height="26" rx="13" />
			<circle class="porcelain" cx={C.x} cy={C.y} r="102" />
		</g>
		<circle cx={C.x} cy={C.y} r={C.r} fill="url(#logo-espresso)" />
		<path d="M{ax} {ay} A{C.r} {C.r} 0 0 1 {bx} {by} Z" fill="url(#logo-crema)" />
		<circle cx="150" cy="160" r="3.2" fill="#fbe9c8" fill-opacity="0.7" />
		<circle cx="163" cy="146" r="2" fill="#fbe9c8" fill-opacity="0.6" />
		<circle cx="139" cy="178" r="1.6" fill="#fbe9c8" fill-opacity="0.6" />
		<circle cx={C.x} cy={C.y} r={C.r} fill="url(#logo-depth)" />
		<line class="split" x1={ax} y1={ay} x2={bx} y2={by} />
	</svg>
{/if}

<style>
	.saucer {
		fill: var(--c-saucer);
		stroke: var(--c-line);
	}
	.porcelain {
		fill: var(--c-porcelain);
	}
	.split {
		stroke: var(--c-porcelain);
		stroke-width: 5;
		stroke-linecap: round;
	}
</style>
