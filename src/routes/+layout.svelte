<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import { auth } from '#lib/session.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		void auth.init();
	});
</script>

{@render children()}
