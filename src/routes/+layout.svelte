<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	// Imported here so the browser's install prompt is caught as soon as it fires.
	import '#lib/install.svelte.js';
	import { startSquircleFallback } from '#lib/squircle.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Sign-in state is loaded by the pages that need it (the landing page only
	// when this device has signed in before), so public pages stay light.
	onMount(() => startSquircleFallback());
</script>

{@render children()}
