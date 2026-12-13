<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { group } from '#lib/group.svelte.js';

	// Stroke icons, 24×24: a cup, a bag, a pot (jar with a coin slot), bars. Without a pot,
	// the pot's tab is Balance, with two arrows going opposite ways (paying each other back).
	const BALANCE = ['M4 8h15', 'M15 4l4 4-4 4', 'M20 16H5', 'M9 12l-4 4 4 4'];
	const tabs = [
		{
			href: resolve('/(app)/cup'),
			label: 'Cup',
			paths: [
				'M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z',
				'M17 11h1.5a2.5 2.5 0 0 1 0 5H17',
				'M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3'
			]
		},
		{
			href: resolve('/(app)/shelf'),
			label: 'Shelf',
			paths: ['M7 3h10l1 4v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7z', 'M6 7h12', 'M10 12c2-1 3 2 4 1']
		},
		{
			href: resolve('/(app)/pot'),
			label: 'Pot',
			paths: [
				'M5 8h14v9a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z',
				'M8 8V6a4 4 0 0 1 8 0v2',
				'M12 12v5M10 14.5h4'
			]
		},
		{ href: resolve('/(app)/league'), label: 'League', paths: ['M6 20V11M12 20V5M18 20v-6'] }
	];

	/** The open tab, or -1 off the tabs (Me). */
	const active = $derived(tabs.findIndex((t) => page.url.pathname.startsWith(t.href)));
</script>

<nav
	style:view-transition-name="tab-bar"
	aria-label="Main"
	style:--shade="34px"
	class="sticky bottom-0 isolate z-10 grid grid-cols-4 border-t border-line bg-bg px-4 pt-1.5 pb-[max(1rem,env(safe-area-inset-bottom))]"
>
	<!-- A circle of crema behind the open tab's icon; it slides to the next tab tapped. -->
	<span class="pointer-events-none absolute inset-x-4 top-1.5 -z-10 h-13" aria-hidden="true">
		<span
			class="shade"
			style:transform="translateX({Math.max(active, 0) * 100}%)"
			style:opacity={active < 0 ? 0 : 1}
		></span>
	</span>
	{#each tabs as tab, i (tab.href)}
		{@const current = i === active}
		<a
			href={tab.href}
			aria-current={current ? 'page' : undefined}
			class={[
				'flex min-h-13 press flex-col items-center gap-0.5 text-[11px] leading-4 no-underline transition-colors',
				current ? 'font-semibold text-accent-text' : 'font-medium text-muted'
			]}
		>
			<!-- The icon's square, the size of the shade: the icon sits at the circle's centre. -->
			<span class="grid size-(--shade) place-items-center">
				<svg
					width="22"
					height="22"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.7"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					{#each tab.label === 'Pot' && !group.hasPot ? BALANCE : tab.paths as d (d)}<path
							{d}
						/>{/each}
				</svg>
			</span>
			<!-- Without a pot, its tab is where people see what they owe and settle up. -->
			{tab.label === 'Pot' && !group.hasPot ? 'Balance' : tab.label}
		</a>
	{/each}
</nav>

<style>
	/* A quarter of the bar wide (one tab); the circle sits at its top centre, on the icon's square. */
	.shade {
		position: absolute;
		inset: 0 auto 0 0;
		width: 25%;
		transition:
			transform 340ms var(--ease-out),
			opacity 200ms var(--ease-out);
	}
	.shade::before {
		content: '';
		position: absolute;
		top: 0;
		left: 50%;
		width: var(--shade);
		height: var(--shade);
		translate: -50% 0;
		border-radius: 50%;
		background: color-mix(in oklab, var(--c-accent) 20%, transparent);
	}
	@media (prefers-reduced-motion: reduce) {
		.shade {
			transition: none;
		}
	}
</style>
