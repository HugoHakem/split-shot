<script lang="ts">
	import { goto, onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { cubicOut } from 'svelte/easing';
	import { fade, type TransitionConfig } from 'svelte/transition';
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

	/** The invite poster is a sheet of paper: no header or tab bar around it. */
	const bare = $derived(page.route.id === '/(app)/poster');
	/** On the profile page: its header bubble shows as open, like a tab. */
	const onProfile = $derived(page.route.id === '/(app)/me');

	// The app first opens once the group and the Cup's data are both here, so
	// nothing pops in after it appears. Later (switching group, refreshing) the
	// app stays on screen while data loads.
	let opened = false;
	const ready = $derived.by(() => {
		opened ||= Boolean(group.loaded && group.group && group.me && (coffee.loaded || coffee.failed));
		return opened;
	});

	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** The app settles in from just below as the loader fades away. */
	const arrive: (node: Element) => TransitionConfig = () => ({
		duration: still() ? 0 : 420,
		delay: still() ? 0 : 80,
		easing: cubicOut,
		css: (t) => `opacity: ${t}; transform: translateY(${(1 - t) * 10}px)`
	});

	// Only members of a group get past this point.
	$effect(() => {
		void auth.init();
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

	// Bags, today's shots and the balance, once we know the group (usually
	// already on their way: they load alongside the group itself).
	$effect(() => {
		if (group.me && !coffee.loaded && !coffee.loading) void coffee.load();
	});

	// Back in the app after a while (an installed app stays open for days):
	// fresh data, so "today" and the balance are never yesterday's.
	function refresh() {
		if (document.visibilityState !== 'visible' || !group.me) return;
		if (Date.now() - coffee.loadedAt < 60_000 || coffee.loading) return;
		void group.load();
		void coffee.load();
	}
</script>

<svelte:document onvisibilitychange={refresh} />

{#if ready && group.me && bare}
	{@render children()}
{:else if ready && group.me}
	<div class="mx-auto flex min-h-dvh max-w-md flex-col" in:arrive>
		<header
			style:view-transition-name="app-header"
			class="flex items-center justify-between gap-4 px-6 pt-[max(1.25rem,env(safe-area-inset-top))]"
		>
			<GroupSwitcher />
			<a
				href={resolve('/(app)/me')}
				class="-mr-1 flex size-11 shrink-0 press items-center justify-center rounded-full"
				aria-label="Profile and group"
				aria-current={onProfile ? 'page' : undefined}
			>
				<!-- Open, it takes the open tab's look: a circle of crema, the initials in accent. -->
				<span
					class={[
						'flex size-10 items-center justify-center rounded-full border font-display text-[15px] font-semibold transition-colors duration-200',
						onProfile ? 'border-transparent bg-accent/20 text-accent-text' : 'border-line'
					]}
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
	<div
		class="loading fixed inset-0 z-20 flex items-center justify-center bg-bg"
		aria-busy="true"
		out:fade={{ duration: still() ? 0 : 240 }}
	>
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
