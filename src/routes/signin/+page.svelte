<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Screen from '#lib/components/Screen.svelte';
	import { errorMessage } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { auth } from '#lib/session.svelte.js';
	import { ui } from '#lib/ui.js';

	let email = $state('');
	let token = $state('');
	let sent = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function send(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			await auth.sendSignInCode(email.trim());
			sent = true;
		} catch (e) {
			// Supabase answers "Signups not allowed for otp" for unknown addresses.
			const message = errorMessage(e);
			error = /signups not allowed/i.test(message)
				? 'No account uses this email. Join your group with its invite link, then add your email from your profile.'
				: message;
		} finally {
			busy = false;
		}
	}

	async function verify(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			await auth.verifySignInCode(email.trim(), token.trim());
			await group.load();
			await goto(resolve(group.group ? '/(app)/cup' : '/'), { replace: true });
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Sign in · Split Shot</title></svelte:head>

<Screen title="Sign in" back={resolve('/')}>
	{#if !sent}
		<p class="mt-4 leading-relaxed text-muted">
			Enter the email you added in the app and we'll send you a 6-digit code. No email? Open your
			group's invite link again and pick your name.
		</p>
		<form class="mt-8 flex flex-1 flex-col gap-5" onsubmit={send}>
			<label class="flex flex-col gap-2">
				<span class={ui.label}>Email</span>
				<input
					class={ui.input}
					type="email"
					name="email"
					bind:value={email}
					required
					autocomplete="email"
					placeholder="you@example.org"
				/>
			</label>
			{#if error}<p class={ui.error} role="alert">{error}</p>{/if}
			<button type="submit" class={[ui.primary, 'mt-auto']} disabled={busy}>
				{busy ? 'Sending…' : 'Send code'}
			</button>
		</form>
	{:else}
		<p class="mt-4 leading-relaxed text-muted">
			We sent a code to <strong class="text-text">{email}</strong>.
		</p>
		<form class="mt-8 flex flex-1 flex-col gap-5" onsubmit={verify}>
			<label class="flex flex-col gap-2">
				<span class={ui.label}>Code</span>
				<input
					class={[ui.input, 'font-display text-2xl tracking-[0.3em]']}
					name="code"
					bind:value={token}
					required
					inputmode="numeric"
					autocomplete="one-time-code"
					pattern={'[0-9]{6}'}
					maxlength="6"
				/>
			</label>
			{#if error}<p class={ui.error} role="alert">{error}</p>{/if}
			<button type="button" class={ui.link} onclick={() => ((sent = false), (token = ''))}>
				Use a different email
			</button>
			<button type="submit" class={[ui.primary, 'mt-auto']} disabled={busy}>
				{busy ? 'Checking…' : 'Sign in'}
			</button>
		</form>
	{/if}
</Screen>
