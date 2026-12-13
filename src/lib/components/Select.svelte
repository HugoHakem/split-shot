<script lang="ts" module>
	export interface Option {
		value: string;
		label: string;
		/** Shown in a circle before the label, like the group menu's initials. */
		badge?: string;
	}
</script>

<script lang="ts">
	/**
	 * A choice from a list, in the app's own menu rather than the browser's: a
	 * field like the inputs (with the app's chevron), opening a panel styled like
	 * the group menu under it (above it when there's no room below). The current
	 * choice is ticked. A native popover, so a tap outside or Escape closes it;
	 * arrows, Home/End, Enter and typing a letter work as in a native list box.
	 */
	import { tick } from 'svelte';
	import { ui } from '#lib/ui.js';

	interface Props {
		options: Option[];
		value?: string;
		/** The field's name, for screen readers (the visible label sits outside). */
		label: string;
		placeholder?: string;
		/** Submitted with a form under this name. */
		name?: string;
		disabled?: boolean;
		onchange?: (value: string) => void;
	}

	let {
		options,
		value = $bindable(),
		label,
		placeholder = 'Choose',
		name,
		disabled = false,
		onchange
	}: Props = $props();

	const id = $props.id();
	let trigger = $state<HTMLButtonElement>();
	let panel = $state<HTMLElement>();
	let list = $state<HTMLElement>();
	let open = $state(false);
	let above = $state(false);
	/** The option the keyboard is on. */
	let active = $state(0);

	const selected = $derived(options.find((o) => o.value === value));

	/** Under the field, as wide as it; above it when there's more room there. */
	function place() {
		if (!trigger || !panel) return;
		const box = trigger.getBoundingClientRect();
		const gap = 6;
		const room = innerHeight - box.bottom - gap - 12;
		above = room < Math.min(panel.scrollHeight, 240) && box.top > room;
		const max = Math.max(160, (above ? box.top : innerHeight - box.bottom) - gap - 12);
		panel.style.left = `${box.left}px`;
		panel.style.width = `${box.width}px`;
		panel.style.maxHeight = `${Math.min(max, 320)}px`;
		panel.style.top = above ? '' : `${box.bottom + gap}px`;
		panel.style.bottom = above ? `${innerHeight - box.top + gap}px` : '';
	}

	/** Open when the field was pressed: that press closed the list (a tap outside it), so the click shouldn't reopen it. */
	let openOnPress = false;

	async function show() {
		if (openOnPress) {
			openOnPress = false;
			return;
		}
		if (disabled || !panel) return;
		active = Math.max(
			0,
			options.findIndex((o) => o.value === value)
		);
		panel.showPopover();
		place();
		await tick();
		list?.focus();
		scrollToActive();
	}

	function choose(index: number) {
		const option = options[index];
		if (!option) return;
		panel?.hidePopover();
		trigger?.focus();
		if (option.value === value) return;
		value = option.value;
		onchange?.(option.value);
	}

	function scrollToActive() {
		list?.querySelector(`#${CSS.escape(`${id}-${active}`)}`)?.scrollIntoView({ block: 'nearest' });
	}

	function move(to: number) {
		active = Math.min(options.length - 1, Math.max(0, to));
		scrollToActive();
	}

	function onTriggerKey(event: KeyboardEvent) {
		if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
			event.preventDefault();
			void show();
		}
	}

	let typed = '';
	let typedAt = 0;
	function onListKey(event: KeyboardEvent) {
		const keys: Record<string, () => void> = {
			ArrowDown: () => move(active + 1),
			ArrowUp: () => move(active - 1),
			Home: () => move(0),
			End: () => move(options.length - 1),
			PageDown: () => move(active + 5),
			PageUp: () => move(active - 5),
			Enter: () => choose(active),
			' ': () => choose(active),
			Tab: () => panel?.hidePopover()
		};
		const run = keys[event.key];
		if (run) {
			if (event.key !== 'Tab') event.preventDefault();
			run();
			return;
		}
		// Typing jumps to the first option that starts with what was typed.
		if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
			const now = Date.now();
			typed = now - typedAt > 700 ? event.key.toLowerCase() : typed + event.key.toLowerCase();
			typedAt = now;
			const found = options.findIndex((o) => o.label.toLowerCase().startsWith(typed));
			if (found >= 0) move(found);
		}
	}

	function onToggle(event: ToggleEvent) {
		open = event.newState === 'open';
		if (open) {
			addEventListener('scroll', place, { passive: true, capture: true });
			addEventListener('resize', place);
		} else {
			removeEventListener('scroll', place, { capture: true });
			removeEventListener('resize', place);
		}
	}
</script>

{#if name}<input type="hidden" {name} value={value ?? ''} />{/if}

<button
	bind:this={trigger}
	type="button"
	class={[ui.input, 'relative flex items-center pr-12 text-left disabled:opacity-60']}
	aria-haspopup="listbox"
	aria-expanded={open}
	aria-controls="{id}-list"
	aria-label="{label}: {selected?.label ?? placeholder}"
	{disabled}
	onpointerdown={() => (openOnPress = open)}
	onclick={show}
	onkeydown={onTriggerKey}
>
	<span class={['min-w-0 flex-1 truncate', !selected && 'text-muted']}>
		{selected?.label ?? placeholder}
	</span>
	<svg
		width="18"
		height="18"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2.2"
		stroke-linecap="round"
		stroke-linejoin="round"
		class={[
			'pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted transition-transform duration-200',
			open && 'rotate-180'
		]}
		aria-hidden="true"
	>
		<path d="m6 9 6 6 6-6" />
	</svg>
</button>

<div
	bind:this={panel}
	popover
	class={['panel squircle-lg border border-line bg-raised text-text', above && 'above']}
	ontoggle={onToggle}
>
	<ul
		bind:this={list}
		id="{id}-list"
		role="listbox"
		tabindex="-1"
		aria-label={label}
		aria-activedescendant="{id}-{active}"
		class="flex flex-col p-1.5 outline-none"
		onkeydown={onListKey}
	>
		{#each options as option, i (option.value)}
			{@const current = option.value === value}
			<!-- The keys are the list box's own (onListKey), as in a native one. -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<li
				id="{id}-{i}"
				role="option"
				aria-selected={current}
				class={[
					'flex min-h-12 cursor-pointer items-center gap-3 squircle px-2.5',
					current && 'bg-surface2',
					i === active && 'active'
				]}
				onclick={() => choose(i)}
				onpointermove={() => (active = i)}
			>
				{#if option.badge !== undefined}
					<span
						class={[
							'flex size-9 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold',
							current ? 'bg-accent text-on-accent' : 'border border-line'
						]}
						aria-hidden="true"
					>
						{option.badge}
					</span>
				{/if}
				<span class={['min-w-0 flex-1 truncate', current && 'font-semibold']}>{option.label}</span>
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
						class="mr-0.5 shrink-0 text-accent-text"
						aria-hidden="true"
					>
						<path d="M5 12.5 10 17 19 7" />
					</svg>
				{/if}
			</li>
		{/each}
	</ul>
</div>

<style>
	/* Placed from script (under or above the field); grows from the field's edge. */
	.panel {
		position: fixed;
		inset: auto;
		margin: 0;
		padding: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		box-shadow:
			0 1px 2px rgb(30 14 4 / 0.12),
			0 18px 48px rgb(30 14 4 / 0.28);
		transform-origin: top center;
		transition:
			opacity 160ms var(--ease-out),
			transform 160ms var(--ease-out),
			display 160ms allow-discrete,
			overlay 160ms allow-discrete;
	}
	.panel.above {
		transform-origin: bottom center;
	}
	.panel:not(:popover-open) {
		opacity: 0;
		transform: translateY(-4px) scale(0.98);
	}
	.panel.above:not(:popover-open) {
		transform: translateY(4px) scale(0.98);
	}
	@starting-style {
		.panel:popover-open {
			opacity: 0;
			transform: translateY(-4px) scale(0.98);
		}
		.panel.above:popover-open {
			transform: translateY(4px) scale(0.98);
		}
	}
	/* The option under the finger or the arrow keys. */
	.active:not([aria-selected='true']) {
		background: color-mix(in oklab, var(--c-surface2) 60%, transparent);
	}
	ul:focus-visible .active {
		outline: 2px solid var(--c-accent);
		outline-offset: -2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.panel {
			transition: none;
		}
	}
</style>
