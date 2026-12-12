<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { group } from '#lib/group.svelte.js';
	import { install } from '#lib/install.svelte.js';
	import { WELCOMED } from '#lib/onboarding.js';
	import { ui } from '#lib/ui.js';

	// Shown once per phone, right after starting or joining a group.
	$effect(() => localStorage.setItem(WELCOMED, '1'));

	const inviteUrl = $derived(
		group.group
			? new URL(resolve('/join/[code]', { code: group.group.invite_code }), location.origin).href
			: ''
	);
	let copied = $state(false);
	// The owner and whoever runs the pot can't take their name back from an
	// invite link (that would be too easy to misuse): they sign in with email.
	const needsEmail = $derived(group.isOwner || group.isTreasurer);

	async function copyInvite() {
		await navigator.clipboard.writeText(inviteUrl);
		copied = true;
	}

	async function installNow() {
		await install.install();
		if (install.installed) await goto(resolve('/(app)/cup'));
	}
</script>

<svelte:head><title>Welcome · Split Shot</title></svelte:head>

<div class="flex flex-1 flex-col gap-5 py-6">
	<div class="flex flex-col gap-2">
		<span class="text-[15px] text-muted">You're in</span>
		<h1 class="font-display text-[40px] leading-none font-bold tracking-[-0.04em]">
			{group.group?.name}
		</h1>
	</div>

	{#if install.installed}
		<p class="leading-relaxed text-muted">
			Tap the cup each time you make a coffee. That's all there is to it.
		</p>
	{:else}
		<section class="flex flex-col gap-3" aria-labelledby="install">
			<h2 id="install" class="font-display text-xl font-bold tracking-[-0.02em]">
				Put it on your home screen
			</h2>
			{#if install.prompt}
				<p class="leading-relaxed text-muted">
					It opens like an app, in one tap, next to the coffee machine.
				</p>
				<button type="button" class={ui.primary} onclick={installNow}>Install Split Shot</button>
			{:else if install.ios}
				<ol class="flex list-decimal flex-col gap-2 pl-5 leading-relaxed text-muted">
					<li>
						Tap <strong class="font-semibold text-text">Share</strong> in Safari's toolbar, then
						<strong class="font-semibold text-text">Add to Home Screen</strong>.
					</li>
					{#if needsEmail}
						<li>
							The app on your home screen starts signed out. As you run this group, you sign back in
							with your email: add it in your profile first.
						</li>
					{:else}
						<li>
							The app on your home screen starts signed out: open it, tap
							<strong class="font-semibold text-text">I have an invite</strong>, paste this link and
							pick your name.
						</li>
					{/if}
				</ol>
				{#if needsEmail}
					<a href={resolve('/(app)/me')} class={ui.secondary}>Add my email</a>
				{:else}
					<button type="button" class={ui.secondary} onclick={copyInvite}>
						{copied ? 'Link copied' : 'Copy the invite link'}
					</button>
				{/if}
			{:else}
				<p class="leading-relaxed text-muted">
					Open your browser's menu and choose
					<strong class="font-semibold text-text">Add to Home screen</strong> or
					<strong class="font-semibold text-text">Install app</strong>.
				</p>
			{/if}
		</section>
	{/if}

	<div class="mt-auto flex flex-col gap-2.5">
		<a href={resolve('/(app)/cup')} class={install.installed ? ui.primary : ui.secondary}>
			{install.installed ? 'Go to my cup' : 'Not now, go to my cup'}
		</a>
	</div>
</div>
