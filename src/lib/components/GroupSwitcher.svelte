<script lang="ts">
	/**
	 * The group name in the header, which opens the caller's groups (as in Spliit
	 * or Tricount): switch to another, or start or join one. A native popover, so
	 * a tap outside or Escape closes it; the page dims behind it.
	 */
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { initials } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { ui } from '#lib/ui.js';

	let menu = $state<HTMLElement>();

	const action =
		'flex min-h-12 press items-center gap-3 squircle px-2 font-medium text-text no-underline';
	const actionIcon =
		'flex size-10 shrink-0 items-center justify-center rounded-full bg-surface2 text-muted';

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
	class="menu squircle-lg border border-line bg-raised text-text"
>
	<p class={[ui.label, 'px-4 pt-4 pb-2']}>Your groups</p>
	<ul class="flex flex-col px-2">
		{#each group.mine as g (g.group_id)}
			{@const current = g.group_id === group.group?.id}
			<li>
				<button
					type="button"
					class={[
						'flex min-h-14 w-full press items-center gap-3 squircle px-2 text-left',
						current && 'bg-surface2'
					]}
					aria-current={current ? 'true' : undefined}
					onclick={() => pick(g.group_id)}
				>
					<span
						class={[
							'flex size-10 shrink-0 items-center justify-center rounded-full font-display text-[15px] font-semibold',
							current ? 'bg-accent text-on-accent' : 'border border-line text-text'
						]}
						aria-hidden="true"
					>
						{initials(g.name)}
					</span>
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
							class="mr-1 shrink-0 text-accent-text"
							aria-hidden="true"
						>
							<path d="M5 12.5 10 17 19 7" />
						</svg>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
	<div class="mt-2 flex flex-col border-t border-line p-2">
		<a href={resolve('/start')} class={action}>
			<span class={actionIcon} aria-hidden="true">
				<svg
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
				>
					<path d="M12 5v14M5 12h14" />
				</svg>
			</span>
			Start a group
		</a>
		<a href={resolve('/join')} class={action}>
			<span class={actionIcon} aria-hidden="true">
				<svg
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<rect x="3" y="5.5" width="18" height="13" rx="2.5" />
					<path d="m4 7.5 8 5.5 8-5.5" />
				</svg>
			</span>
			Join with an invite
		</a>
	</div>
</div>

<style>
	/* Under the header, aligned with the group name; it grows from that corner. */
	.menu {
		position: fixed;
		inset: auto;
		top: calc(max(1.25rem, env(safe-area-inset-top)) + 3rem);
		left: max(1rem, calc(50% - 14rem + 1rem));
		width: min(21rem, calc(100% - 2rem));
		margin: 0;
		padding: 0;
		box-shadow:
			0 1px 2px rgb(30 14 4 / 0.12),
			0 18px 48px rgb(30 14 4 / 0.28);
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
	/* The page dims behind the menu, so it reads as a layer above it. */
	.menu::backdrop {
		background: var(--c-dim);
		transition:
			opacity 180ms var(--ease-out),
			display 180ms allow-discrete,
			overlay 180ms allow-discrete;
	}
	.menu:not(:popover-open)::backdrop {
		opacity: 0;
	}
	@starting-style {
		.menu:popover-open::backdrop {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.menu,
		.menu::backdrop {
			transition: none;
		}
	}
</style>
