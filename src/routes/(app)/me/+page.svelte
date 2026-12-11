<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { errorMessage, initials } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { coffee } from '#lib/coffee.svelte.js';
	import { pot } from '#lib/pot.svelte.js';
	import { auth } from '#lib/session.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const inviteUrl = $derived(
		group.group
			? new URL(resolve('/join/[code]', { code: group.group.invite_code }), location.origin).href
			: ''
	);

	// ── Your name ──
	let name = $state(group.me?.display_name ?? '');
	let nameSaved = $state(false);
	let nameError = $state<string | null>(null);

	async function saveName(event: SubmitEvent) {
		event.preventDefault();
		nameError = null;
		const { error } = await supabase.rpc('set_display_name', { p_display_name: name });
		if (error) {
			nameError = errorMessage(error);
			return;
		}
		await group.load();
		nameSaved = true;
		setTimeout(() => (nameSaved = false), 2000);
	}

	// ── Email ──
	let email = $state('');
	let code = $state('');
	let emailBusy = $state(false);
	let emailError = $state<string | null>(null);

	async function addEmail(event: SubmitEvent) {
		event.preventDefault();
		emailBusy = true;
		emailError = null;
		try {
			await auth.linkEmail(email.trim());
		} catch (e) {
			emailError = errorMessage(e);
		} finally {
			emailBusy = false;
		}
	}

	async function confirmEmail(event: SubmitEvent) {
		event.preventDefault();
		emailBusy = true;
		emailError = null;
		try {
			await auth.verifyLinkCode(auth.pendingEmail ?? email.trim(), code.trim());
			code = '';
		} catch (e) {
			emailError = errorMessage(e);
		} finally {
			emailBusy = false;
		}
	}

	// ── Invite ──
	let copied = $state(false);
	let inviteError = $state<string | null>(null);
	const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

	async function copyInvite() {
		await navigator.clipboard.writeText(inviteUrl);
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	async function shareInvite() {
		try {
			await navigator.share({
				title: `Join ${group.group?.name} on Split Shot`,
				text: `Join ${group.group?.name} on Split Shot to log your coffees.`,
				url: inviteUrl
			});
		} catch {
			// Closing the share sheet is not an error.
		}
	}

	async function newInvite() {
		inviteError = null;
		const { error } = await supabase.rpc('refresh_invite_code');
		if (error) inviteError = errorMessage(error);
		else await group.load();
	}

	// ── Leave ──
	let confirmLeave = $state(false);
	let leaveError = $state<string | null>(null);

	async function leave() {
		leaveError = null;
		const { error } = await supabase.rpc('leave_group');
		if (error) {
			leaveError = errorMessage(error);
			confirmLeave = false;
			return;
		}
		group.clear();
		coffee.clear();
		pot.clear();
		await goto(resolve('/'), { replace: true });
	}

	async function signOut() {
		await auth.signOut();
		group.clear();
		coffee.clear();
		pot.clear();
		await goto(resolve('/'), { replace: true });
	}
</script>

<svelte:head><title>Profile · Split Shot</title></svelte:head>

<div class="flex flex-col gap-8 py-6">
	<!-- You -->
	<section class="flex flex-col gap-4" aria-labelledby="you">
		<h2 id="you" class={ui.label}>You</h2>
		<form class="flex gap-2" onsubmit={saveName}>
			<label class="flex-1">
				<span class="sr-only">Your name</span>
				<input class={ui.input} name="name" bind:value={name} required maxlength="40" />
			</label>
			<button
				type="submit"
				class="min-h-13 rounded-2xl border border-line px-4 font-semibold"
				disabled={name.trim() === group.me?.display_name}
			>
				{nameSaved ? 'Saved' : 'Save'}
			</button>
		</form>
		{#if nameError}<p class={ui.error} role="alert">{nameError}</p>{/if}

		<div class={ui.card}>
			{#if auth.email}
				<p class="text-sm text-muted">Signed in as</p>
				<p class="mt-1 font-semibold break-all">{auth.email}</p>
				<p class="mt-2 text-sm text-muted">Use it to sign in on another phone.</p>
			{:else if auth.pendingEmail}
				<form class="flex flex-col gap-3" onsubmit={confirmEmail}>
					<p class="text-sm leading-relaxed text-muted">
						Enter the code we sent to <strong class="text-text">{auth.pendingEmail}</strong>.
					</p>
					<input
						class={[ui.input, 'font-display text-2xl tracking-[0.3em]']}
						name="code"
						bind:value={code}
						required
						aria-label="Code"
						inputmode="numeric"
						autocomplete="one-time-code"
						pattern={'[0-9]{6}'}
						maxlength="6"
					/>
					{#if emailError}<p class={ui.error} role="alert">{emailError}</p>{/if}
					<button type="submit" class={ui.primary} disabled={emailBusy}>Confirm email</button>
				</form>
			{:else}
				<form class="flex flex-col gap-3" onsubmit={addEmail}>
					<p class="font-semibold">Email <span class="font-normal text-muted">(optional)</span></p>
					<p class="text-sm leading-relaxed text-muted">
						{group.isOwner || group.me?.id === group.group?.treasurer_id
							? 'Recommended for you: the owner and whoever runs the pot get back in on a new phone with their email.'
							: 'Not needed: on a new phone, open the invite link and pick your name. Add one if you prefer to sign in with email.'}
					</p>
					<input
						class={ui.input}
						type="email"
						name="email"
						bind:value={email}
						required
						aria-label="Email"
						autocomplete="email"
						placeholder="you@example.org"
					/>
					{#if emailError}<p class={ui.error} role="alert">{emailError}</p>{/if}
					<button type="submit" class={ui.secondary} disabled={emailBusy}>
						{emailBusy ? 'Sending…' : 'Send code'}
					</button>
				</form>
			{/if}
		</div>
	</section>

	<!-- Invite -->
	<section class="flex flex-col gap-4" aria-labelledby="invite">
		<h2 id="invite" class={ui.label}>Invite people</h2>
		<div class={[ui.card, 'flex flex-col gap-3']}>
			<p class="font-mono text-sm break-all text-muted">{inviteUrl}</p>
			<div class="flex gap-2">
				{#if canShare}
					<button type="button" class={ui.primary} onclick={shareInvite}>Share link</button>
				{/if}
				<button type="button" class={canShare ? ui.secondary : ui.primary} onclick={copyInvite}>
					{copied ? 'Copied' : 'Copy link'}
				</button>
			</div>
			{#if group.isOwner}
				<button type="button" class={[ui.link, 'self-start text-sm']} onclick={newInvite}>
					Make a new link (the old one stops working)
				</button>
			{/if}
			{#if inviteError}<p class={ui.error} role="alert">{inviteError}</p>{/if}
		</div>
	</section>

	<!-- Members -->
	<section class="flex flex-col gap-4" aria-labelledby="members">
		<h2 id="members" class={ui.label}>Members · {group.members.length}</h2>
		<ul class="flex flex-col">
			{#each group.members as member (member.id)}
				<li class="flex min-h-14 items-center gap-3 border-b border-line last:border-0">
					<span
						class="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface2 text-[13px] font-semibold"
						aria-hidden="true"
					>
						{initials(member.display_name)}
					</span>
					<span class="flex-1 truncate font-medium">
						{member.display_name}
						{#if member.id === group.me?.id}<span class="text-muted">(you)</span>{/if}
					</span>
					<span class="text-right text-[13px] text-muted">
						{[
							member.role === 'owner' && 'Owner',
							member.id === group.group?.treasurer_id && 'Runs the pot'
						]
							.filter(Boolean)
							.join(' · ')}
					</span>
				</li>
			{/each}
		</ul>
	</section>

	<!-- Leave / sign out -->
	<section class="flex flex-col gap-3" aria-label="Leave">
		{#if leaveError}<p class={ui.error} role="alert">{leaveError}</p>{/if}
		{#if !confirmLeave}
			<button type="button" class={ui.secondary} onclick={() => (confirmLeave = true)}>
				Leave {group.group?.name}
			</button>
		{:else}
			<div class={[ui.card, 'flex flex-col gap-3']}>
				<p class="text-sm leading-relaxed">
					Your share of the open bag is fixed at today's estimate. Settle up with whoever runs the
					pot.
				</p>
				<div class="flex gap-2">
					<button type="button" class={ui.secondary} onclick={() => (confirmLeave = false)}>
						Stay
					</button>
					<button
						type="button"
						class="flex min-h-14 w-full items-center justify-center rounded-full bg-warn px-6 font-semibold text-bg"
						onclick={leave}
					>
						Leave
					</button>
				</div>
			</div>
		{/if}
		{#if auth.email}
			<button type="button" class={[ui.link, 'self-center text-sm']} onclick={signOut}>
				Sign out
			</button>
		{/if}
	</section>
</div>
