<script lang="ts">
	/**
	 * The group name in the header, which opens the caller's groups (as in Spliit
	 * or Tricount): switch to another, or start or join one. A native popover, so
	 * a tap outside or Escape closes it.
	 */
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { group } from '#lib/group.svelte.js';
	import { ui } from '#lib/ui.js';

	let menu = $state<HTMLElement>();

	async function pick(id: string) {
		menu?.hidePopover();
		if (id === group.group?.id) return;
		await group.use(id);
		await goto(resolve('/(app)/cup'));
	}
</script>

<button
	type="button"
	popovertarget="groups"
	class="-ml-2 flex min-h-11 min-w-0 press items-center gap-1 rounded-full px-2 text-text"
	aria-label="{group.group?.name}: switch group"
>
	<span class="truncate font-display text-lg font-semibold">{group.group?.name}</span>
	<svg
		width="16"
		height="16"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2.2"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="shrink-0 text-muted"
		aria-hidden="true"
	>
		<path d="m6 9 6 6 6-6" />
	</svg>
</button>

<div
	id="groups"
	popover
	bind:this={menu}
	class="menu squircle-box border border-line bg-raised p-2 text-text"
>
	<p class={[ui.label, 'px-3 pt-2 pb-1']}>Your groups</p>
	<ul>
		{#each group.mine as g (g.group_id)}
			{@const current = g.group_id === group.group?.id}
			<li>
				<button
					type="button"
					class="flex min-h-12 w-full press items-center gap-3 squircle px-3 text-left"
					aria-current={current ? 'true' : undefined}
					onclick={() => pick(g.group_id)}
				>
					<span class="flex min-w-0 flex-1 flex-col">
						<span class="truncate font-semibold">{g.name}</span>
						<span class="truncate text-[13px] text-muted">as {g.display_name}</span>
					</span>
					{#if current}
						<svg
							width="18"
							height="18"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2.4"
							stroke-linecap="round"
							stroke-linejoin="round"
							class="shrink-0 text-accent-text"
							aria-hidden="true"
						>
							<path d="M5 12.5 10 17 19 7" />
						</svg>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
	<div class={[ui.rule, 'mx-3 my-1.5']}></div>
	<a
		href={resolve('/start')}
		class="flex min-h-11 press items-center squircle px-3 font-medium text-text no-underline"
	>
		Start a group
	</a>
	<a
		href={resolve('/join')}
		class="flex min-h-11 press items-center squircle px-3 font-medium text-text no-underline"
	>
		Join a group
	</a>
</div>

<style>
	/* Under the header, aligned with the group name; it grows from that corner. */
	.menu {
		position: fixed;
		inset: auto;
		top: calc(max(1.25rem, env(safe-area-inset-top)) + 3rem);
		left: max(1rem, calc(50% - 14rem + 1rem));
		width: min(20rem, calc(100% - 2rem));
		margin: 0;
		box-shadow: 0 12px 32px rgb(30 14 4 / 0.16);
		transform-origin: top left;
		transition:
			opacity 180ms var(--ease-out),
			transform 180ms var(--ease-out),
			display 180ms allow-discrete,
			overlay 180ms allow-discrete;
	}
	.menu:not(:popover-open) {
		opacity: 0;
		transform: translateY(-4px) scale(0.97);
	}
	@starting-style {
		.menu:popover-open {
			opacity: 0;
			transform: translateY(-4px) scale(0.97);
		}
	}
	.menu::backdrop {
		background: transparent;
	}
	@media (prefers-reduced-motion: reduce) {
		.menu {
			transition: none;
		}
	}
</style>
