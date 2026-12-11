<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<svelte:head><title>Join · Split Shot</title></svelte:head>

<main class="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-16 pb-8">
	<span class="text-[15px] text-muted">You've been invited</span>
	<h1 class="mt-3 font-display text-5xl font-extrabold tracking-tight">Join a group</h1>
	<p class="mt-5 text-muted">
		Joining with invite code <span class="font-semibold text-text">{page.params.code}</span> arrives with
		sign-in (phase 3).
	</p>
	<a
		href={resolve('/')}
		class="mt-auto flex min-h-14 items-center justify-center rounded-full border border-line font-semibold text-text no-underline"
	>
		Back
	</a>
</main>
