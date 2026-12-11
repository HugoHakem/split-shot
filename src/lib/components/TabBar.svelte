<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const tabs = [
		{ href: resolve('/(app)/cup'), label: 'Cup' },
		{ href: resolve('/(app)/bags'), label: 'Bags' },
		{ href: resolve('/(app)/pot'), label: 'Pot' },
		{ href: resolve('/(app)/league'), label: 'League' }
	];
</script>

<nav
	aria-label="Main"
	class="grid grid-cols-4 border-t border-line bg-bg px-6 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]"
>
	{#each tabs as tab (tab.href)}
		{@const current = page.url.pathname.startsWith(tab.href)}
		<a
			href={tab.href}
			aria-current={current ? 'page' : undefined}
			class={[
				'flex min-h-12 items-center justify-center text-[13px] no-underline',
				current ? 'font-semibold text-accent-text' : 'font-medium text-muted'
			]}
		>
			{tab.label}
		</a>
	{/each}
</nav>
