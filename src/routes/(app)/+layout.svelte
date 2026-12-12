<script lang="ts">
	import { goto, onNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import GroupSwitcher from '#lib/components/GroupSwitcher.svelte';
	import TabBar from '#lib/components/TabBar.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { coffee } from '#lib/coffee.svelte.js';
	import { connection } from '#lib/connection.svelte.js';
	import { initials } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { auth } from '#lib/session.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Only members of a group get past this point.
	$effect(() => {
		if (!auth.ready) return;
		if (!auth.session) {
			void goto(resolve('/'), { replace: true });
		} else if (!group.loaded) {
			if (!group.loading) void group.load();
		} else if (!group.group) {
			void goto(resolve('/'), { replace: true });
		}
	});

	// Switching tabs: a quick crossfade of the page (the header and tab bar stay
	// put), so it never jumps. Skipped where unsupported or with reduced motion.
	onNavigate((navigation) => {
		if (!document.startViewTransition) return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		return new Promise((ready) => {
			document.startViewTransition(async () => {
				ready();
				await navigation.complete;
			});
		});
	});

	// Bags, today's shots and the balance, once we know the group.
	$effect(() => {
		if (group.me && !coffee.loaded) void coffee.load();
	});
</script>

{#if group.loaded && group.group && group.me}
	<div class="mx-auto flex min-h-dvh max-w-md flex-col">
		<header
			style:view-transition-name="app-header"
			class="flex items-center justify-between gap-4 px-6 pt-[max(1.25rem,env(safe-area-inset-top))]"
		>
			<GroupSwitcher />
			<a
				href={resolve('/(app)/me')}
				class="-mr-1 flex size-11 shrink-0 press items-center justify-center rounded-full"
				aria-label="Profile and group"
			>
				<span
					class="flex size-10 items-center justify-center rounded-full border border-line font-display text-[15px] font-semibold"
				>
					{initials(group.me.display_name)}
				</span>
			</a>
		</header>
		{#if !connection.online}
			<p role="status" class="mx-6 mt-3 squircle-box bg-surface2 px-4 py-2.5 text-sm text-muted">
				You're offline. Logging and top-ups need a connection.
			</p>
		{/if}
		<main class="flex flex-1 flex-col px-6 pb-3">
			{@render children()}
		</main>
		<TabBar />
	</div>
{:else}
	<!-- Loading: the wordmark pouring, shown only if it takes more than a moment. -->
	<div class="loading flex min-h-dvh items-center justify-center" aria-busy="true">
		<Wordmark pouring class="w-44" />
		<span class="sr-only">Loading</span>
	</div>
{/if}

<style>
	.loading {
		animation: appear 300ms var(--ease-out) 250ms both;
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.loading {
			animation: none;
		}
	}
</style>
