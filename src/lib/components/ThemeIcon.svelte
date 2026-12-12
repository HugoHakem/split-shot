<script lang="ts">
	/**
	 * The theme icon: a sun in the light theme, a moon in the dark one. When the
	 * theme changes, the sun's core swells as a shadow slides in to carve the
	 * crescent and the rays turn away (or the reverse). Drawn in currentColor;
	 * still with reduced motion. Used by ThemeToggle and the profile's row.
	 */
	interface Props {
		class?: string;
	}

	let { class: className = 'size-[22px]' }: Props = $props();

	const id = $props.id();
</script>

<svg viewBox="0 0 24 24" class={className} aria-hidden="true">
	<mask id="{id}-shadow">
		<rect width="24" height="24" fill="white" />
		<circle class="shadow" cx="17" cy="7" r="6.5" fill="black" />
	</mask>
	<circle class="core" cx="12" cy="12" r="8.5" fill="currentColor" mask="url(#{id}-shadow)" />
	<g class="rays" stroke="currentColor" stroke-width="2" stroke-linecap="round">
		<path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5" />
		<path d="M5.3 5.3l1.75 1.75M16.95 16.95l1.75 1.75M5.3 18.7l1.75-1.75M16.95 7.05l1.75-1.75" />
	</g>
</svg>

<style>
	.core,
	.shadow,
	.rays {
		transform-box: view-box;
		transform-origin: 12px 12px;
		transition:
			transform 500ms var(--ease-out),
			opacity 300ms var(--ease-out);
	}

	/*
	 * The icon follows the same rules as the colours (layout.css), not script
	 * state, so it is right from the first frame on prerendered pages.
	 * Dark: a full disc with a shadow over its corner (a crescent); no rays.
	 */
	.rays {
		opacity: 0;
		transform: rotate(-60deg) scale(0.6);
	}

	/* Light: a small sun with rays; the shadow waits outside, up and right. */
	:global(:root[data-theme='light']) .core {
		transform: scale(0.55);
	}
	:global(:root[data-theme='light']) .shadow {
		transform: translate(9px, -9px);
	}
	:global(:root[data-theme='light']) .rays {
		opacity: 1;
		transform: none;
	}
	@media (prefers-color-scheme: light) {
		:global(:root:not([data-theme='dark'])) .core {
			transform: scale(0.55);
		}
		:global(:root:not([data-theme='dark'])) .shadow {
			transform: translate(9px, -9px);
		}
		:global(:root:not([data-theme='dark'])) .rays {
			opacity: 1;
			transform: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.core,
		.shadow,
		.rays {
			transition: none;
		}
	}
</style>
