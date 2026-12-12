<script lang="ts">
	/**
	 * Light/dark toggle for headers: the theme icon in a round 44 px button. The
	 * new theme spreads across the page from the button (theme.svelte.ts).
	 */
	import ThemeIcon from '#lib/components/ThemeIcon.svelte';
	import { theme, toggleFrom } from '#lib/theme.svelte.js';

	interface Props {
		class?: string;
	}

	let { class: className = '' }: Props = $props();

	const dark = $derived(theme.current === 'dark');
</script>

<button
	type="button"
	onclick={(event) => toggleFrom(event.currentTarget)}
	aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
	title={dark ? 'Light theme' : 'Dark theme'}
	class={[
		'flex size-11 shrink-0 press items-center justify-center rounded-full text-text',
		className
	]}
>
	<ThemeIcon />
</button>
