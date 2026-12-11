<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import { auth } from '#lib/session.svelte.js';
	import { startSquircleFallback } from '#lib/squircle.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		void auth.init();
		return startSquircleFallback();
	});
</script>

{@render children()}
