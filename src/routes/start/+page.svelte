<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Screen from '#lib/components/Screen.svelte';
	import Select from '#lib/components/Select.svelte';
	import { CURRENCIES, currencyLabel, errorMessage, guessCurrency } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { SELF_HOSTING_URL } from '#lib/links.js';
	import { auth } from '#lib/session.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { shouldWelcome } from '#lib/onboarding.js';
	import { ui } from '#lib/ui.js';

	let groupName = $state('');
	let yourName = $state('');
	let currency = $state<string>(guessCurrency());
	/** Keep a pot (the usual for a lab's tin), or pay each other back directly. */
	let withPot = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);
	/** This copy doesn't let the caller start a group (public.settings, enforced by the database). */
	let blocked = $state<'closed' | 'allowlist' | null>(null);

	async function create(event: SubmitEvent) {
		event.preventDefault();
		await createGroup();
	}

	async function createGroup() {
		busy = true;
		error = null;
		try {
			await auth.ensureSignedIn();
			const { data: groupId, error: rpcError } = await supabase.rpc('create_group', {
				p_name: groupName,
				p_display_name: yourName,
				p_currency: currency,
				p_pot: withPot
			});
			if (rpcError?.code === '42501') {
				if (rpcError.message.includes('turned off')) return void (blocked = 'closed');
				if (rpcError.message.includes('allowed email')) return void (blocked = 'allowlist');
			}
			if (rpcError) throw rpcError;
			await group.use(groupId);
			await goto(shouldWelcome() ? resolve('/(app)/welcome') : resolve('/(app)/cup'), {
				replace: true
			});
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	// ── Allowlist: confirm an email (6-digit code), then create the group ──
	let email = $state('');
	let code = $state('');

	async function sendCode(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			await auth.linkEmail(email.trim());
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	async function confirmCode(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			await auth.verifyLinkCode(auth.pendingEmail ?? email.trim(), code.trim());
			code = '';
			blocked = null;
		} catch (e) {
			error = errorMessage(e);
			busy = false;
			return;
		}
		await createGroup();
	}
</script>

<svelte:head><title>Start a group · Split Shot</title></svelte:head>

<Screen title="Start a group" back={resolve('/')}>
	<p class="mt-4 leading-relaxed text-muted">
		Name the group and choose how you share costs. Then share the invite link with everyone.
	</p>

	{#if blocked}
		<section class="mt-8 flex flex-1 flex-col gap-4" aria-live="polite">
			<div class={[ui.card, 'flex flex-col gap-3']}>
				{#if blocked === 'closed'}
					<h2 class="font-semibold">New groups are closed here</h2>
					<p class="text-sm leading-relaxed text-muted">
						This copy of Split Shot doesn't take new groups. You can still join one with an invite
						link, or run your own copy for free.
					</p>
				{:else if auth.email}
					<h2 class="font-semibold">Not on the list yet</h2>
					<p class="text-sm leading-relaxed text-muted">
						Only people added by whoever runs this copy can start a group, and
						<strong class="text-text">{auth.email}</strong> isn't one of them. Ask them to add it, join
						a group with an invite link, or run your own copy.
					</p>
				{:else}
					<h2 class="font-semibold">Confirm your email to continue</h2>
					<p class="text-sm leading-relaxed text-muted">
						Only people added by whoever runs this copy can start a group. If you're one of them,
						confirm your email and your group is created right after.
					</p>
					{#if auth.pendingEmail}
						<form class="flex flex-col gap-3" onsubmit={confirmCode}>
							<p class="text-sm text-muted">
								Enter the code we sent to <strong class="text-text">{auth.pendingEmail}</strong>.
							</p>
							<input
								class={[ui.input, 'font-display text-2xl tracking-[0.3em]']}
								bind:value={code}
								inputmode="numeric"
								autocomplete="one-time-code"
								maxlength="6"
								required
								aria-label="6-digit code"
							/>
							<button type="submit" class={ui.primary} disabled={busy}>
								{busy ? 'Creating…' : 'Confirm and create the group'}
							</button>
						</form>
					{:else}
						<form class="flex flex-col gap-3" onsubmit={sendCode}>
							<input
								class={ui.input}
								type="email"
								bind:value={email}
								required
								placeholder="you@example.org"
								autocomplete="email"
								aria-label="Your email"
							/>
							<button type="submit" class={ui.primary} disabled={busy}>Send me a code</button>
						</form>
					{/if}
				{/if}
				{#if error}<p class={ui.error} role="alert">{error}</p>{/if}
			</div>
			<div class="mt-auto flex flex-col gap-2.5">
				<a href={resolve('/join')} class={ui.secondary}>I have an invite</a>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external URL (#lib/links) -->
				<a href={SELF_HOSTING_URL} class={[ui.link, 'self-center']}>Run your own copy</a>
			</div>
		</section>
	{:else}
		<form class="mt-8 flex flex-1 flex-col gap-5" onsubmit={create}>
			<label class="flex flex-col gap-2">
				<span class={ui.label}>Group name</span>
				<input
					class={ui.input}
					name="group"
					bind:value={groupName}
					required
					maxlength="60"
					placeholder="3rd floor coffee"
					autocomplete="off"
				/>
			</label>
			<label class="flex flex-col gap-2">
				<span class={ui.label}>Your name</span>
				<input
					class={ui.input}
					name="name"
					bind:value={yourName}
					required
					maxlength="40"
					placeholder="How the others know you"
					autocomplete="given-name"
				/>
			</label>

			<label class="flex flex-col gap-2">
				<span class={ui.label}>Currency</span>
				<Select name="currency" bind:value={currency}>
					{#each CURRENCIES as code (code)}
						<option value={code}>{currencyLabel(code)}</option>
					{/each}
				</Select>
				<span class="text-sm text-muted">
					You can change it until the first purchase or top-up.
				</span>
			</label>

			<!-- How the group shares costs: a pot kept by someone, or paying each other back. -->
			<fieldset class="flex flex-col gap-2">
				<legend class={[ui.label, 'mb-2']}>How you share costs</legend>
				{#each [{ value: true, title: 'We keep a pot', text: 'Everyone tops it up; you keep it to begin with, and can hand it over.' }, { value: false, title: 'We pay each other back', text: 'Whoever buys a bag is paid back by those who drink it, like Splitwise.' }] as option (option.title)}
					<label
						class={[
							'flex min-h-14 items-center gap-3 squircle border px-4 py-3',
							withPot === option.value ? 'border-accent bg-surface2' : 'border-line'
						]}
					>
						<input
							type="radio"
							name="pot"
							checked={withPot === option.value}
							onchange={() => (withPot = option.value)}
							class="accent-(--c-accent)"
						/>
						<span class="flex-1">
							<span class="font-medium">{option.title}</span>
							<span class="block text-xs leading-relaxed text-muted">{option.text}</span>
						</span>
					</label>
				{/each}
				<span class="text-sm text-muted">Either way, you can switch later.</span>
			</fieldset>

			{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

			<button type="submit" class={[ui.primary, 'mt-auto']} disabled={busy}>
				{busy ? 'Creating…' : 'Create group'}
			</button>
		</form>
	{/if}
</Screen>
