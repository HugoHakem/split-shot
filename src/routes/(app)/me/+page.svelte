<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ThemeIcon from '#lib/components/ThemeIcon.svelte';
	import Select from '#lib/components/Select.svelte';
	import { CURRENCIES, currencyLabel, errorMessage, formatMoney, initials } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { coffee } from '#lib/coffee.svelte.js';
	import { pot } from '#lib/pot.svelte.js';
	import { auth } from '#lib/session.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { theme, toggleFrom } from '#lib/theme.svelte.js';
	import { setActiveGroup } from '#lib/active-group.js';
	import { REPO_URL } from '#lib/links.js';
	import { ui } from '#lib/ui.js';
	import QrCode from '#lib/components/QrCode.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { slide } from 'svelte/transition';

	/** The theme row's icon: the new theme spreads from here. */
	let themeIcon = $state<HTMLElement>();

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
	/** The invite as a QR code, to show from this phone. */
	let showQr = $state(false);
	const qrFold = () => ({
		duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220
	});
	let inviteError = $state<string | null>(null);
	let confirmNewLink = $state(false);
	/** The link as people would read it: without the scheme. */
	const inviteShown = $derived(inviteUrl.replace(/^https?:\/\//, ''));
	/** Share, QR code, Poster: three equal tiles, an icon over a word. */
	const inviteAction =
		'flex min-h-16 press flex-col items-center justify-center gap-1 squircle border border-line text-sm font-semibold text-text no-underline';
	const icon = {
		width: 20,
		height: 20,
		viewBox: '0 0 24 24',
		fill: 'none',
		stroke: 'currentColor',
		'stroke-width': 1.8,
		'stroke-linecap': 'round',
		'stroke-linejoin': 'round'
	} as const;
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
		else {
			confirmNewLink = false;
			await group.load();
		}
	}

	// ── Taking over from an owner who has been away 30 days ──
	// Days since the owner last opened the app, when this member may take over.
	let claimDays = $state<number | null>(null);
	let claimBusy = $state(false);
	let claimError = $state<string | null>(null);
	const owner = $derived(group.members.find((m) => m.role === 'owner') ?? null);
	const claimTakesPot = $derived(!!owner && group.group?.treasurer_id === owner.id);

	$effect(() => {
		if (!group.me || group.isOwner) {
			claimDays = null;
			return;
		}
		void supabase.rpc('ownership_claim').then(({ data }) => (claimDays = data ?? null));
	});

	async function claim() {
		claimBusy = true;
		claimError = null;
		const { error } = await supabase.rpc('claim_ownership');
		claimBusy = false;
		if (error) {
			claimError = errorMessage(error);
			return;
		}
		claimDays = null;
		await group.load();
	}

	// ── Group settings (owner) ──
	// The currency can change until money is recorded (as in the database).
	let currencyLocked = $state(true);
	let currencyError = $state<string | null>(null);

	$effect(() => {
		if (!group.isOwner || !group.group) return;
		void supabase
			.from('entries')
			.select('id', { count: 'exact', head: true })
			.then(({ count }) => (currencyLocked = (count ?? 1) > 0));
	});

	const currencyOptions = CURRENCIES.map((code) => ({ value: code, label: currencyLabel(code) }));

	async function setCurrency(code: string) {
		currencyError = null;
		const { error } = await supabase.rpc('set_currency', { p_currency: code });
		if (error) currencyError = errorMessage(error);
		await group.load();
	}

	// ── Members (the owner manages them) ──
	let managing = $state<string | null>(null);
	let confirming = $state<'owner' | 'remove' | null>(null);
	let memberError = $state<string | null>(null);
	let memberBusy = $state(false);

	function manage(id: string) {
		managing = managing === id ? null : id;
		confirming = null;
		memberError = null;
	}

	async function memberAction(id: string, action: 'owner' | 'remove') {
		memberBusy = true;
		memberError = null;
		const { error } =
			action === 'owner'
				? await supabase.rpc('transfer_ownership', { p_participant: id })
				: await supabase.rpc('remove_member', { p_participant: id });
		memberBusy = false;
		if (error) {
			memberError = errorMessage(error);
			return;
		}
		managing = null;
		confirming = null;
		await group.load();
	}

	// ── Former members: the owner can bring back whoever left or was removed ──
	const formers = $derived(
		group.participants
			.filter((p) => p.kind === 'member' && p.left_at && !p.erased_at)
			.sort((a, b) => (b.left_at ?? '').localeCompare(a.left_at ?? ''))
	);
	const leftOn = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
	let restoring = $state<string | null>(null);
	/** The five who left most recently; "Show all" for the rest. */
	let allFormers = $state(false);
	let restoreError = $state<string | null>(null);

	async function bringBack(id: string) {
		restoring = id;
		restoreError = null;
		const { error } = await supabase.rpc('restore_member', { p_participant: id });
		restoring = null;
		if (error) {
			restoreError = errorMessage(error);
			return;
		}
		await Promise.all([group.load(), coffee.load()]);
	}

	// ── Leave ──
	let confirmLeave = $state(false);
	// What leaving settles: the balance, with this person's share of open bags fixed at today's estimate.
	const credit = $derived(coffee.balance?.credit_cents ?? 0);
	const keeper = $derived(
		group.treasurer && group.treasurer.id !== group.me?.id
			? group.treasurer.display_name
			: 'whoever runs the pot'
	);
	const settle = $derived.by(() => {
		const money = formatMoney(Math.abs(credit), group.group?.currency ?? 'GBP');
		if (group.me && group.group?.treasurer_id === group.me.id)
			return credit === 0
				? 'You run the pot: hand it to someone from the Pot page before you leave.'
				: `You run the pot: hand it to someone from the Pot page before you leave, and settle your ${money} with them.`;
		if (!group.hasPot) {
			if (credit < 0) return `You owe ${money}. Settle up from the Balance tab before you leave.`;
			if (credit > 0) return `You're owed ${money}. Ask to be paid back before you leave.`;
			return "You're all square.";
		}
		if (credit < 0) return `You owe the pot ${money}. Settle up with ${keeper} when you leave.`;
		if (credit > 0) return `The pot owes you ${money}. Ask ${keeper} to pay you back.`;
		return "You're all square with the pot.";
	});
	let leaveError = $state<string | null>(null);
	// The owner hands the group to someone before leaving (unless they are the last one).
	const others = $derived(group.members.filter((m) => m.id !== group.me?.id));
	const mustHandOver = $derived(group.isOwner && others.length > 0);
	let successor = $state<string | null>(null);

	async function leave() {
		leaveError = null;
		if (mustHandOver) {
			if (!successor) {
				leaveError = 'Choose who looks after the group.';
				return;
			}
			const handed = await supabase.rpc('transfer_ownership', { p_participant: successor });
			if (handed.error) {
				leaveError = errorMessage(handed.error);
				return;
			}
		}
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

	// ── Delete my account ──
	let confirmDelete = $state(false);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);

	async function deleteAccount() {
		deleting = true;
		deleteError = null;
		const { error } = await supabase.rpc('delete_my_account');
		if (error) {
			deleteError = errorMessage(error);
			deleting = false;
			return;
		}
		// The account is gone on the server: forget it on this phone too.
		await auth.signOut().catch(() => {});
		setActiveGroup(null);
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
	{#if claimDays !== null && owner}
		<section class={[ui.card, 'flex flex-col gap-3']} aria-labelledby="claim">
			<h2 id="claim" class="font-semibold">The owner has been away</h2>
			<p class="text-sm leading-relaxed text-muted">
				{owner.display_name} hasn't opened Split Shot for {claimDays} days. You can take over as owner{claimTakesPot
					? ' and run the pot'
					: ''}, so the group can still invite people and manage members.
			</p>
			{#if claimError}<p class={ui.error} role="alert">{claimError}</p>{/if}
			<button type="button" class={ui.primary} onclick={claim} disabled={claimBusy}>
				Take over as owner
			</button>
		</section>
	{/if}

	<section class="flex flex-col gap-4" aria-labelledby="you">
		<h2 id="you" class={ui.label}>You</h2>
		<form class="flex gap-2" onsubmit={saveName}>
			<label class="flex-1">
				<span class="sr-only">Your name</span>
				<input class={ui.input} name="name" bind:value={name} required maxlength="40" />
			</label>
			<button
				type="submit"
				class="min-h-13 squircle border border-line px-4 font-semibold"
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
							: 'Not needed: on a new phone, open the invite link and pick your name. Add one to sign in with email, so the invite link alone can never take your place.'}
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

	<!-- Invite: the link (copy it), then three ways to pass it on. -->
	<section class="flex flex-col gap-4" aria-labelledby="invite">
		<h2 id="invite" class={ui.label}>Invite people</h2>
		<div class={[ui.card, 'flex flex-col gap-4']}>
			<div class="flex items-center gap-3">
				<p class="min-w-0 flex-1 truncate font-mono text-sm text-muted">{inviteShown}</p>
				<button
					type="button"
					class="min-h-11 shrink-0 pill border border-line px-4 text-sm font-semibold"
					onclick={copyInvite}
				>
					{copied ? 'Copied' : 'Copy'}
				</button>
			</div>
			<div class={['grid gap-2', canShare ? 'grid-cols-3' : 'grid-cols-2']}>
				{#if canShare}
					<button type="button" class={inviteAction} onclick={shareInvite}>
						<svg {...icon} aria-hidden="true">
							<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
							<path d="M5 12v6a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6" />
						</svg>
						Share
					</button>
				{/if}
				<button
					type="button"
					class={[inviteAction, showQr && 'bg-surface2']}
					aria-expanded={showQr}
					aria-controls="invite-qr"
					onclick={() => (showQr = !showQr)}
				>
					<svg {...icon} aria-hidden="true">
						<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.6" />
						<rect x="14" y="3.5" width="6.5" height="6.5" rx="1.6" />
						<rect x="3.5" y="14" width="6.5" height="6.5" rx="1.6" />
						<path d="M14 14h2.5v2.5M20.5 14v.01M14 20.5h.01M17.5 18v2.5h3" />
					</svg>
					QR code
				</button>
				<a href={resolve('/(app)/poster')} class={inviteAction}>
					<svg {...icon} aria-hidden="true">
						<path d="M7 8V3.5h10V8" />
						<rect x="3.5" y="8" width="17" height="8.5" rx="2" />
						<path d="M7 14h10v6.5H7z" />
					</svg>
					Poster
				</a>
			</div>
			{#if showQr}
				<div id="invite-qr" class="flex flex-col items-center gap-2" transition:slide={qrFold()}>
					<QrCode
						value={inviteUrl}
						label="QR code of the invite link to {group.group?.name}"
						class="w-full max-w-72"
					/>
					<p class="text-sm text-muted">Scan it with a phone’s camera to join.</p>
					<!-- Small, under the words: whoever scans sees what they are joining. -->
					<Wordmark class="mt-2 mb-1 w-20" />
				</div>
			{/if}
			{#if group.isOwner}
				<!-- The owner can replace the link if it got around: the old one, and its posters, stop working. -->
				<div class="flex flex-col gap-3 border-t border-line pt-3">
					{#if confirmNewLink}
						<div class="flex flex-col gap-3" transition:slide={qrFold()}>
							<p class="text-sm leading-relaxed">
								<span class="block font-semibold">Make a new invite link?</span>
								<span class="block">The current one and its posters stop working.</span>
							</p>
							<div class="flex gap-2">
								<button type="button" class={ui.secondary} onclick={() => (confirmNewLink = false)}>
									Keep it
								</button>
								<button type="button" class={ui.primary} onclick={newInvite}>Replace it</button>
							</div>
						</div>
					{:else}
						<div class="flex items-center gap-3">
							<p class="min-w-0 flex-1 text-sm text-muted">Need a new link?</p>
							<button
								type="button"
								class="min-h-11 shrink-0 pill border border-line px-4 text-sm font-semibold"
								onclick={() => (confirmNewLink = true)}
							>
								Replace
							</button>
						</div>
					{/if}
					{#if inviteError}<p class={ui.error} role="alert">{inviteError}</p>{/if}
				</div>
			{/if}
		</div>
	</section>

	<!-- Members -->
	{#if group.isOwner && group.group}
		<section class="flex flex-col gap-4" aria-labelledby="group-settings">
			<h2 id="group-settings" class={ui.label}>Group</h2>
			<div class="flex flex-col gap-2">
				<span class="font-semibold">Currency</span>
				{#if currencyLocked}
					<span class="text-sm text-muted">
						{currencyLabel(group.group.currency)}. Fixed once money is recorded.
					</span>
				{:else}
					<Select
						label="Currency"
						options={currencyOptions}
						value={group.group.currency}
						onchange={setCurrency}
					/>
					<span class="text-sm text-muted">
						You can change it until the first purchase or top-up.
					</span>
				{/if}
			</div>
			{#if currencyError}<p class={ui.error} role="alert">{currencyError}</p>{/if}
		</section>
	{/if}

	<section class="flex flex-col gap-4" aria-labelledby="members">
		<h2 id="members" class={ui.label}>Members · {group.members.length}</h2>
		<ul class="flex flex-col">
			{#each group.members as member (member.id)}
				{@const canManage = group.isOwner && member.id !== group.me?.id}
				<li class="flex min-h-14 flex-wrap items-center gap-x-3 border-b border-line last:border-0">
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
					{#if canManage}
						<button
							type="button"
							class="-mr-2 flex size-11 press items-center justify-center rounded-full text-muted"
							aria-label="Manage {member.display_name}"
							aria-expanded={managing === member.id}
							onclick={() => manage(member.id)}
						>
							<svg
								width="18"
								height="18"
								viewBox="0 0 24 24"
								fill="currentColor"
								aria-hidden="true"
							>
								<circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle
									cx="19"
									cy="12"
									r="1.8"
								/>
							</svg>
						</button>
					{/if}
					{#if canManage && managing === member.id}
						<div class="flex w-full flex-col gap-2 pb-4">
							{#if confirming === 'owner'}
								<p class="text-sm leading-relaxed">
									Make {member.display_name} the owner? They can manage members and the invite link; you
									stay in the group as a member. Only they can make you owner again.
								</p>
							{:else if confirming === 'remove'}
								<p class="text-sm leading-relaxed">
									Remove {member.display_name}? Their share of the open bag is fixed at today's
									estimate, and they can settle up {group.hasPot
										? 'with whoever runs the pot'
										: 'with the others'}. You can bring them back from Former members, or they can
									rejoin with the invite link.
								</p>
							{/if}
							{#if memberError}<p class={ui.error} role="alert">{memberError}</p>{/if}
							<div class="flex gap-2">
								{#if confirming}
									<button type="button" class={ui.secondary} onclick={() => (confirming = null)}>
										Cancel
									</button>
									<button
										type="button"
										class={confirming === 'remove'
											? 'flex min-h-14 w-full press items-center justify-center pill bg-warn px-6 font-semibold text-bg'
											: ui.primary}
										disabled={memberBusy}
										onclick={() => confirming && memberAction(member.id, confirming)}
									>
										{confirming === 'owner' ? 'Make owner' : 'Remove'}
									</button>
								{:else}
									<button type="button" class={ui.secondary} onclick={() => (confirming = 'owner')}>
										Make owner
									</button>
									<button
										type="button"
										class={ui.secondary}
										onclick={() => (confirming = 'remove')}
									>
										Remove
									</button>
								{/if}
							</div>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	{#if group.isOwner && formers.length > 0}
		<!-- Whoever left or was removed: back with their name, history and balance. -->
		<section class="flex flex-col gap-2" aria-labelledby="formers">
			<h2 id="formers" class={ui.label}>Former members · {formers.length}</h2>
			<ul class="flex flex-col">
				{#each allFormers ? formers : formers.slice(0, 5) as former (former.id)}
					<li class="flex min-h-14 items-center gap-3 border-b border-line last:border-0">
						<span
							class="flex size-9 shrink-0 items-center justify-center rounded-full border border-line text-[13px] font-semibold text-muted"
							aria-hidden="true"
						>
							{initials(former.display_name)}
						</span>
						<span class="min-w-0 flex-1">
							<span class="block truncate font-medium">{former.display_name}</span>
							<span class="text-[13px] text-muted">
								Left {leftOn.format(new Date(former.left_at ?? ''))}
							</span>
						</span>
						<button
							type="button"
							class="min-h-11 pill border border-line px-4 text-sm font-semibold"
							disabled={restoring !== null}
							onclick={() => bringBack(former.id)}
						>
							{restoring === former.id ? 'Bringing back…' : 'Bring back'}
						</button>
					</li>
				{/each}
			</ul>
			{#if formers.length > 5}
				<button
					type="button"
					class={[ui.link, 'flex min-h-11 items-center self-start text-sm']}
					aria-expanded={allFormers}
					onclick={() => (allFormers = !allFormers)}
				>
					{allFormers ? 'Show fewer' : `Show all ${formers.length}`}
				</button>
			{/if}
			{#if restoreError}<p class={ui.error} role="alert">{restoreError}</p>{/if}
			<p class="text-sm text-muted">
				They come back with their name, history and balance. They can also rejoin themselves with
				the invite link.
			</p>
		</section>
	{/if}

	<section class="flex flex-col gap-4" aria-labelledby="appearance">
		<h2 id="appearance" class={ui.label}>Appearance</h2>
		<!-- The whole card is the toggle; the new theme spreads from its icon. -->
		<button
			type="button"
			onclick={() => themeIcon && toggleFrom(themeIcon)}
			aria-label={theme.current === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
			aria-describedby="theme-state"
			class={[ui.card, 'flex press items-center justify-between gap-4 text-left']}
		>
			<span>
				<span class="block font-semibold">
					{theme.current === 'dark' ? 'Dark' : 'Light'} theme
				</span>
				<span id="theme-state" class="mt-1 block text-sm text-muted">
					{theme.followsSystem ? 'Follows your phone.' : 'Chosen on this phone.'}
				</span>
			</span>
			<span
				bind:this={themeIcon}
				class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2"
			>
				<ThemeIcon />
			</span>
		</button>
	</section>

	<!-- Leave / sign out -->
	<section class="flex flex-col gap-3" aria-label="Leave">
		{#if leaveError}<p class={ui.error} role="alert">{leaveError}</p>{/if}
		{#if !confirmLeave}
			<button
				type="button"
				class={ui.secondary}
				onclick={() => {
					confirmLeave = true;
					successor = others.length === 1 ? others[0].id : null;
				}}
			>
				Leave {group.group?.name}
			</button>
		{:else}
			<div class={[ui.card, 'flex flex-col gap-3']}>
				<p class="text-sm leading-relaxed">
					<span class="font-semibold">{settle}</span>
					Your share of any open bag is fixed at today's estimate.
					{#if others.length > 0}
						You can come back with the invite link and pick up where you left off.
					{/if}
				</p>
				{#if mustHandOver}
					<fieldset class="flex flex-col gap-1">
						<legend class="mb-1 text-sm font-semibold">Who looks after the group now?</legend>
						{#each others as member (member.id)}
							<label class="flex min-h-11 items-center gap-3">
								<input
									type="radio"
									name="successor"
									value={member.id}
									bind:group={successor}
									class="size-5 accent-(--c-accent)"
								/>
								{member.display_name}
							</label>
						{/each}
					</fieldset>
				{/if}
				<div class="flex gap-2">
					<button type="button" class={ui.secondary} onclick={() => (confirmLeave = false)}>
						Stay
					</button>
					<button
						type="button"
						class="flex min-h-14 w-full items-center justify-center pill bg-warn px-6 font-semibold text-bg"
						onclick={leave}
					>
						{mustHandOver ? 'Hand over and leave' : 'Leave'}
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

	<!-- Delete my account: the right to erasure. -->
	<section class="flex flex-col gap-3" aria-label="Delete my account">
		{#if deleteError}<p class={ui.error} role="alert">{deleteError}</p>{/if}
		{#if !confirmDelete}
			<button
				type="button"
				class={[ui.link, 'self-center text-sm text-muted']}
				onclick={() => (confirmDelete = true)}
			>
				Delete my account
			</button>
		{:else}
			<div class={[ui.card, 'flex flex-col gap-3']}>
				<p class="text-sm leading-relaxed">
					<span class="font-semibold">Delete your account?</span>
					You leave {group.mine.length > 1 ? 'all your groups' : group.group?.name}, and your
					sign-in{auth.email ? ' and email are' : ' is'} deleted. Your past coffees and payments stay
					under "Former member", so everyone's balances stay right. This can't be undone.
				</p>
				{#if credit !== 0}
					<p class="text-sm leading-relaxed text-muted">{settle}</p>
				{/if}
				<div class="flex gap-2">
					<button type="button" class={ui.secondary} onclick={() => (confirmDelete = false)}>
						Keep it
					</button>
					<button
						type="button"
						class="flex min-h-14 w-full items-center justify-center pill bg-warn px-6 font-semibold text-bg"
						disabled={deleting}
						onclick={deleteAccount}
					>
						Delete
					</button>
				</div>
			</div>
		{/if}
	</section>

	<!-- The source of the running app, as the AGPL asks (section 13), and the privacy page. -->
	<footer class="flex flex-col items-center gap-1 border-t border-line pt-4 text-center">
		<div class="flex items-center text-sm font-medium">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external URL (#lib/links) -->
			<a href={REPO_URL} class="inline-flex min-h-11 items-center px-3 text-text no-underline">
				Source code
			</a>
			<span class="text-muted" aria-hidden="true">·</span>
			<a
				href={resolve('/privacy')}
				class="inline-flex min-h-11 items-center px-3 text-text no-underline"
			>
				Privacy
			</a>
		</div>
		<p class="text-xs text-muted">Split Shot is free software, under the AGPL-3.0.</p>
	</footer>
</div>
