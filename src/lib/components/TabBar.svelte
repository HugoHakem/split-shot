<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	// Stroke icons, 24×24: a cup, a bag, a pot (jar with a coin slot), bars.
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
</script>

<nav
	style:view-transition-name="tab-bar"
	aria-label="Main"
	class="sticky bottom-0 z-10 grid grid-cols-4 border-t border-line bg-bg px-4 pt-1.5 pb-[max(1rem,env(safe-area-inset-bottom))]"
>
	{#each tabs as tab (tab.href)}
		{@const current = page.url.pathname.startsWith(tab.href)}
		<a
			href={tab.href}
			aria-current={current ? 'page' : undefined}
			class={[
				'flex min-h-13 press flex-col items-center justify-center gap-1 text-[11px] no-underline transition-colors',
				current ? 'font-semibold text-accent-text' : 'font-medium text-muted'
			]}
		>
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
				{#each tab.paths as d (d)}<path {d} />{/each}
			</svg>
			{tab.label}
		</a>
	{/each}
</nav>
