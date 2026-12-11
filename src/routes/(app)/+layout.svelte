<script lang="ts">
	import TabBar from '#lib/components/TabBar.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<div class="mx-auto flex min-h-dvh max-w-md flex-col">
	<header class="flex items-center justify-between px-6 pt-[max(1.25rem,env(safe-area-inset-top))]">
		<span class="font-display text-lg font-bold">Lab 3</span>
		<span
			class="flex size-9 items-center justify-center rounded-full bg-accent text-[13px] font-semibold text-on-accent"
			aria-hidden="true"
		>
			HH
		</span>
	</header>
	<main class="flex flex-1 flex-col px-6 pb-3">
		{@render children()}
	</main>
	<TabBar />
</div>
