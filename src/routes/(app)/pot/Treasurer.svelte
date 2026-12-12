<script lang="ts">
	/**
	 * Running the pot. Top-ups to confirm show as soon as there are some (it's the
	 * job to do); the rest (recent payments, balances, how people pay, handing
	 * over) folds away under "Manage the pot". The group's owner, when someone
	 * else runs the pot, only sees the hand-over.
	 */
	import { slide } from 'svelte/transition';
	import Segmented from '#lib/components/Segmented.svelte';
	import Select from '#lib/components/Select.svelte';
	import { coffee } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney, parseMoney, paypalHandleFrom } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { paymentTo, pot, type Entry } from '#lib/pot.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const currency = $derived(group.group?.currency ?? 'GBP');
	const money = (cents: number) => formatMoney(cents, currency);
	const nameOf = (id: string) =>
		group.participants.find((p) => p.id === id)?.display_name ?? 'Someone';
	const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

	let error = $state<string | null>(null);
	let busy = $state(false);

	// ── Manage the pot: folded away until asked for ──
	type Tab = 'payments' | 'balances' | 'settings';
	const TABS = [
		{ value: 'payments', label: 'Payments' },
		{ value: 'balances', label: 'Balances' },
		{ value: 'settings', label: 'Settings' }
	] as const;
	let managing = $state(false);
	let tab = $state<Tab>('payments');
	const needsSetup = $derived(
		group.isTreasurer && !group.group?.paypal_handle && !group.group?.pot_instructions
	);
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** Folding and unfolding, quick and quiet. */
	const fold = () => ({ duration: still() ? 0 : 220 });

	function openSettings() {
		managing = true;
		tab = 'settings';
	}

	async function act(action: () => PromiseLike<{ error: { message: string } | null }>) {
		busy = true;
		error = null;
		try {
			const { error: rpcError } = await action();
			if (rpcError) throw new Error(rpcError.message);
			await Promise.all([pot.load(), coffee.load(), group.load()]);
			return true;
		} catch (e) {
			error = errorMessage(e);
			return false;
		} finally {
			busy = false;
		}
	}

	// ── Top-ups to confirm ──
	const decide = (id: string, confirm: boolean) =>
		act(() => supabase.rpc('decide_top_up', { p_entry: id, p_confirm: confirm }));
	/** Confirming a different amount than recorded: only what arrived counts. */
	let adjusting = $state<string | null>(null);
	let received = $state('');
	async function confirmDifferent(id: string) {
		const cents = parseMoney(received);
		if (!cents) {
			error = 'Enter the amount that arrived, for example 8.00.';
			return;
		}
		const ok = await act(() =>
			supabase.rpc('decide_top_up', { p_entry: id, p_confirm: true, p_received_cents: cents })
		);
		if (ok) adjusting = null;
	}

	// ── Reverse a payment recorded by mistake ──
	let reversing = $state<string | null>(null);
	let reverseNote = $state('');
	let showAllSettled = $state(false);
	const settled = $derived(showAllSettled ? pot.settled : pot.settled.slice(0, 5));

	/** "Ana topped up" or "Paid back to Ana". */
	const describe = (entry: Entry) =>
		entry.kind === 'refund'
			? `Paid back to ${nameOf(entry.entry_shares[0]?.participant_id ?? '')}`
			: `${nameOf(entry.paid_by)} topped up`;

	function startReverse(id: string) {
		reversing = id;
		reverseNote = '';
	}

	async function reverse(id: string) {
		const note = reverseNote;
		if (await act(() => supabase.rpc('reverse_entry', { p_entry: id, p_note: note }))) {
			reversing = null;
		}
	}

	// ── Pay someone back: it waits until they confirm it arrived ──
	let paying = $state<string | null>(null);
	let payAmount = $state('');
	/** The pay-back waiting for this person, if any (one at a time). */
	const waitingFor = (id: string) => pot.payBacks.find((e) => paymentTo(e) === id);

	function startPayBack(participantId: string, credit: number) {
		paying = participantId;
		payAmount = credit > 0 ? (credit / 100).toFixed(2) : '';
	}

	async function payBack(event: SubmitEvent) {
		event.preventDefault();
		const cents = parseMoney(payAmount);
		if (!paying || !cents) {
			error = 'Enter the amount you paid back.';
			return;
		}
		const participant = paying;
		if (
			await act(() =>
				supabase.rpc('pay_back_member', { p_participant: participant, p_amount_cents: cents })
			)
		) {
			paying = null;
		}
	}

	/** What the pot can still pay out: its cash, less the pay-backs on their way. */
	const available = $derived(
		(pot.status?.cash_cents ?? 0) - pot.payBacks.reduce((n, e) => n + e.amount_cents, 0)
	);
	const tooMuch = $derived((parseMoney(payAmount) ?? 0) > available);

	const cancelPayBack = (e: Entry) => act(() => supabase.rpc('cancel_pay_back', { p_entry: e.id }));

	// ── Payment method ──
	let method = $state<'paypal' | 'other'>(group.group?.pot_method === 'other' ? 'other' : 'paypal');
	let handle = $state(group.group?.paypal_handle ?? '');
	let instructions = $state(group.group?.pot_instructions ?? '');
	let saved = $state(false);

	async function saveSettings(event: SubmitEvent) {
		event.preventDefault();
		const ok = await act(() =>
			supabase.rpc('update_pot_settings', {
				p_method: method,
				p_paypal_handle: method === 'paypal' ? paypalHandleFrom(handle) : '',
				p_instructions: instructions
			})
		);
		if (ok) {
			handle = group.group?.paypal_handle ?? handle;
			saved = true;
			setTimeout(() => (saved = false), 2000);
		}
	}

	// ── Retire the pot ──
	let retiring = $state(false);
	const cash = $derived(pot.status?.cash_cents ?? 0);
	const openPotBag = $derived(coffee.supplies.some((s) => s.from_pot && !s.finished_at));
	/** Give the money back: the pay-backs that empty the pot, and those on their way. */
	const givingBack = $derived(cash > 0 && !openPotBag);
	/** What still stands in the way of retiring the pot (as the database checks). */
	const retireBlockers = $derived(
		[
			pot.payBacks.length > 0
				? `Pay-backs are on their way: each counts once ${pot.payBacks.length === 1 ? nameOf(paymentTo(pot.payBacks[0])) : 'they'} confirm${pot.payBacks.length === 1 ? 's' : ''} it arrived.`
				: null,
			cash > 0 && !pot.payBacks.length
				? `It holds ${money(cash)}: give it back, or spend it on a bag.`
				: null,
			cash < 0 ? `It's ${money(-cash)} short: someone owes it a top-up.` : null,
			pot.pending.length > 0 ? 'Top-ups are waiting: confirm or turn them down.' : null,
			openPotBag ? 'A bag bought from the pot is still open: finish it first.' : null
		].filter((r): r is string => r !== null)
	);
	const retire = () => act(() => supabase.rpc('retire_pot'));

	// ── Hand over ──
	let successor = $state('');
	const others = $derived(group.members.filter((m) => m.id !== group.group?.treasurer_id));

	async function handOver(event: SubmitEvent) {
		event.preventDefault();
		if (!successor) return;
		const id = successor;
		if (await act(() => supabase.rpc('set_treasurer', { p_participant: id }))) successor = '';
	}
</script>

{#snippet payBackForm(name: string)}
	<form class="flex items-center gap-2 pb-2" onsubmit={payBack} transition:slide={fold()}>
		<label class="flex-1">
			<span class="sr-only">Amount paid back to {name}</span>
			<input class={ui.input} name="payback" inputmode="decimal" bind:value={payAmount} />
		</label>
		<button
			type="button"
			class="min-h-13 squircle border border-line px-3 text-sm font-semibold"
			onclick={() => (paying = null)}
		>
			Cancel
		</button>
		<button
			type="submit"
			class="min-h-13 squircle bg-accent px-4 text-sm font-semibold text-on-accent"
			disabled={busy || tooMuch}
		>
			Paid
		</button>
	</form>
	{#if tooMuch}
		<p class="pb-2 text-sm leading-relaxed text-warn" transition:slide={fold()}>
			The pot holds {money(Math.max(available, 0))}. To pay more, top it up yourself first (and
			confirm it): you're owed what you put in.
		</p>
	{/if}
{/snippet}

<!-- Giving the pot's money back before retiring it: who gets what, then each confirms. -->
{#snippet giveBackList()}
	<div class="flex flex-col gap-2 squircle-box bg-surface2 p-4">
		<h3 class="text-sm font-semibold">Give it back</h3>
		{#if givingBack && pot.giveBack.length > 0}
			<p class="text-sm leading-relaxed text-muted">
				To those it owes, from the finished bags. Pay them, then record it: each confirms it
				arrived.
			</p>
		{/if}
		<ul class="flex flex-col">
			{#if givingBack}
				{#each pot.giveBack as t (t.to)}
					<li class="flex flex-col border-b border-line last:border-0" transition:slide={fold()}>
						<div class="flex min-h-12 items-center gap-3">
							<span class="min-w-0 flex-1">
								<span class="font-semibold">{nameOf(t.to)}</span>
								<span class="tabular-nums">{money(t.cents)}</span>
							</span>
							{#if paying !== t.to}
								<button
									type="button"
									class="min-h-11 pill bg-accent px-4 text-sm font-semibold text-on-accent"
									onclick={() => startPayBack(t.to, t.cents)}
								>
									Pay back
								</button>
							{/if}
						</div>
						{#if paying === t.to && tab === 'settings'}
							{@render payBackForm(nameOf(t.to))}
						{/if}
					</li>
				{/each}
			{/if}
			{#each pot.payBacks as e (e.id)}
				<li
					class="flex min-h-12 items-center gap-3 border-b border-line text-sm text-muted last:border-0"
					transition:slide={fold()}
				>
					<span class="min-w-0 flex-1">
						<span class="text-base font-semibold text-text">{money(e.amount_cents)}</span>
						to {nameOf(paymentTo(e))} · waiting for {nameOf(paymentTo(e))}
					</span>
					<button
						type="button"
						class={[ui.link, 'text-sm text-muted']}
						disabled={busy}
						onclick={() => cancelPayBack(e)}
					>
						Cancel
					</button>
				</li>
			{/each}
		</ul>
	</div>
{/snippet}

<div class="flex flex-col gap-6 border-t border-line pt-6">
	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	{#if needsSetup}
		<div class="flex items-center gap-3 squircle-box bg-surface2 px-4 py-3">
			<p class="flex-1 text-sm leading-relaxed">
				<span class="font-semibold">Say how people pay you</span>, so they know where to send
				top-ups.
			</p>
			<button type="button" class={[ui.link, 'shrink-0 text-sm']} onclick={openSettings}>
				Set up
			</button>
		</div>
	{/if}

	{#if group.isTreasurer && pot.pending.length > 0}
		<!-- Top-ups to confirm: the job to do, always in view -->
		<section class="flex flex-col gap-2" aria-labelledby="confirm" transition:slide={fold()}>
			<h2 id="confirm" class={ui.label}>To confirm · {pot.pending.length}</h2>
			<p class="text-sm text-muted">Confirm once the money has arrived.</p>
			<ul class="flex flex-col">
				{#each pot.pending as entry (entry.id)}
					<li class="flex flex-col border-b border-line last:border-0" transition:slide={fold()}>
						<div class="flex min-h-16 items-center gap-3">
							<span class="min-w-0 flex-1">
								<span class="block truncate font-semibold">{nameOf(entry.paid_by)}</span>
								<span class="text-sm text-muted">
									{money(entry.amount_cents)} · {entry.method === 'paypal' ? 'PayPal' : 'other'} · {when.format(
										new Date(entry.created_at)
									)}
								</span>
							</span>
							<button
								type="button"
								class="min-h-11 pill border border-line px-3 text-sm font-semibold text-muted"
								disabled={busy}
								onclick={() => decide(entry.id, false)}
							>
								Not received
							</button>
							<button
								type="button"
								class="min-h-11 pill bg-accent px-4 text-sm font-semibold text-on-accent"
								disabled={busy}
								onclick={() => decide(entry.id, true)}
							>
								Confirm
							</button>
						</div>
						{#if adjusting === entry.id}
							<form
								class="flex items-center gap-2 pb-2"
								onsubmit={(ev) => {
									ev.preventDefault();
									void confirmDifferent(entry.id);
								}}
								transition:slide={fold()}
							>
								<label class="flex-1">
									<span class="sr-only">Amount that arrived</span>
									<input
										class={ui.input}
										name="received"
										inputmode="decimal"
										bind:value={received}
									/>
								</label>
								<button
									type="submit"
									class="min-h-13 squircle bg-accent px-4 text-sm font-semibold text-on-accent"
									disabled={busy}
								>
									Confirm
								</button>
							</form>
						{:else}
							<button
								type="button"
								class={[ui.link, 'self-start pb-2 text-sm text-muted']}
								onclick={() => {
									adjusting = entry.id;
									received = (entry.amount_cents / 100).toFixed(2);
								}}
							>
								Received a different amount
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- Manage the pot: folded away until asked for -->
	<div class="flex flex-col">
		<button
			type="button"
			class="flex min-h-14 w-full press items-center gap-3 text-left"
			aria-expanded={managing}
			aria-controls="manage"
			onclick={() => (managing = !managing)}
		>
			<span class="min-w-0 flex-1">
				<span class="block font-semibold">
					{group.isTreasurer ? 'Manage the pot' : 'Hand over the pot'}
				</span>
				<span class="block text-sm text-muted">
					{group.isTreasurer
						? `${pot.pending.length === 0 ? 'Nothing to confirm' : 'Payments'}, balances, how people pay you`
						: 'You own the group: you can give the pot to someone else'}
				</span>
			</span>
			<svg
				width="18"
				height="18"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.2"
				stroke-linecap="round"
				stroke-linejoin="round"
				class={['shrink-0 text-muted transition-transform duration-200', managing && 'rotate-180']}
				aria-hidden="true"
			>
				<path d="m6 9 6 6 6-6" />
			</svg>
		</button>

		{#if managing}
			<div id="manage" class="flex flex-col gap-6 pt-3" transition:slide={fold()}>
				{#if group.isTreasurer}
					<Segmented label="Manage" options={TABS} value={tab} onchange={(v) => (tab = v as Tab)} />
				{/if}

				<!-- Recent payments, reversible -->
				{#if group.isTreasurer && tab === 'payments'}
					<section class="flex flex-col gap-2" aria-labelledby="recent">
						<h2 id="recent" class={ui.label}>Recent payments</h2>
						{#if pot.settled.length === 0}
							<p class="text-sm text-muted">
								Confirmed top-ups and pay-backs show here, to reverse one recorded by mistake.
							</p>
						{/if}
						<ul class="flex flex-col">
							{#each settled as entry (entry.id)}
								<li class="flex flex-col border-b border-line py-2 last:border-0">
									<div class="flex min-h-11 items-center gap-3">
										<span class="min-w-0 flex-1">
											<span class="block truncate font-medium">{describe(entry)}</span>
											<span class="text-sm text-muted">
												{money(entry.amount_cents)} · {when.format(new Date(entry.created_at))}
											</span>
										</span>
										{#if reversing !== entry.id}
											<button
												type="button"
												class={[ui.link, 'text-sm text-muted']}
												onclick={() => startReverse(entry.id)}
											>
												Reverse
											</button>
										{/if}
									</div>
									{#if reversing === entry.id}
										<div class="mt-1 mb-2 flex flex-col gap-3 squircle-box bg-surface2 p-4">
											<p class="text-sm leading-relaxed">
												Recorded by mistake? Reversing cancels it: balances and the pot's cash go
												back to how they were without it. It stays in the activity as reversed.
											</p>
											<label class="flex flex-col gap-1">
												<span class="text-sm text-muted">Why (optional)</span>
												<input
													class={ui.input}
													name="reverse-note"
													maxlength="200"
													placeholder="Wrong amount"
													bind:value={reverseNote}
												/>
											</label>
											<div class="flex gap-2">
												<button
													type="button"
													class={ui.secondary}
													onclick={() => (reversing = null)}
												>
													Keep it
												</button>
												<button
													type="button"
													class={ui.primary}
													disabled={busy}
													onclick={() => reverse(entry.id)}
												>
													Reverse it
												</button>
											</div>
										</div>
									{/if}
								</li>
							{/each}
						</ul>
						{#if pot.settled.length > 5}
							<button
								type="button"
								class={[ui.link, 'self-start text-sm']}
								onclick={() => (showAllSettled = !showAllSettled)}
							>
								{showAllSettled ? 'Show fewer' : `Show all ${pot.settled.length}`}
							</button>
						{/if}
					</section>
				{/if}

				{#if group.isTreasurer && tab === 'balances'}
					<!-- Balances -->
					<section class="flex flex-col gap-2" aria-labelledby="balances">
						<h2 id="balances" class={ui.label}>Balances</h2>
						<ul class="flex flex-col">
							{#each [...pot.members, ...pot.leavers] as member (member.participant_id)}
								<li class="flex flex-col border-b border-line py-2 last:border-0">
									<div class="flex min-h-11 items-center gap-3">
										<span class="min-w-0 flex-1 truncate font-medium">
											{member.display_name}
											{#if !member.active}<span class="text-sm text-muted">(left)</span>{/if}
										</span>
										<span
											class={[
												'font-semibold tabular-nums',
												member.credit_cents < 0 ? 'text-warn' : 'text-text'
											]}
										>
											{member.credit_cents < 0
												? `−${money(-member.credit_cents)}`
												: money(member.credit_cents)}
										</span>
										{#if waitingFor(member.participant_id)}
											<span class="text-sm text-muted">
												{money(waitingFor(member.participant_id)?.amount_cents ?? 0)} on its way
											</span>
										{:else if member.credit_cents > 0 && paying !== member.participant_id}
											<button
												type="button"
												class={[ui.link, 'text-sm']}
												onclick={() => startPayBack(member.participant_id, member.credit_cents)}
											>
												Pay back
											</button>
										{/if}
									</div>
									{#if paying === member.participant_id && tab === 'balances'}
										{@render payBackForm(member.display_name)}
									{/if}
								</li>
							{/each}
						</ul>
						<p class="text-sm text-muted">
							Negative means they owe the pot. "Pay back" records money you gave someone from the
							pot: it counts once they confirm it arrived.
						</p>
					</section>
				{/if}

				{#if group.isTreasurer && tab === 'settings'}
					<!-- Payment method -->
					<form class="flex flex-col gap-3" aria-labelledby="method" onsubmit={saveSettings}>
						<h2 id="method" class={ui.label}>How people pay you</h2>
						<div role="radiogroup" aria-label="Payment method" class="grid grid-cols-2 gap-2">
							{#each [{ value: 'paypal', label: 'PayPal' }, { value: 'other', label: 'Other' }] as option (option.value)}
								<label
									class={[
										'flex min-h-12 items-center justify-center gap-2 pill border text-sm font-semibold',
										method === option.value
											? 'border-accent bg-accent text-on-accent'
											: 'border-line'
									]}
								>
									<input
										type="radio"
										class="sr-only"
										name="method"
										value={option.value}
										bind:group={method}
									/>
									{option.label}
								</label>
							{/each}
						</div>
						{#if method === 'paypal'}
							<label class="flex flex-col gap-2">
								<span class="text-sm text-muted">Your PayPal.me username or link</span>
								<input
									class={ui.input}
									name="paypal"
									bind:value={handle}
									required
									placeholder="paypal.me/yourname"
									autocapitalize="off"
									spellcheck="false"
								/>
							</label>
						{/if}
						<label class="flex flex-col gap-2">
							<span class="text-sm text-muted">
								{method === 'paypal' ? 'Note for people (optional)' : 'How to pay you'}
							</span>
							<textarea
								class={[ui.input, 'min-h-24 py-3']}
								name="instructions"
								bind:value={instructions}
								maxlength="280"
								required={method === 'other'}
								placeholder={method === 'paypal'
									? 'e.g. Choose "friends and family"'
									: 'e.g. Cash in the tin by the machine, or bank transfer to …'}></textarea>
						</label>
						<button type="submit" class={ui.secondary} disabled={busy}>
							{saved ? 'Saved' : 'Save'}
						</button>
					</form>
				{/if}

				{#if !group.isTreasurer || tab === 'settings'}
					<!-- Hand over -->
					{#if others.length > 0}
						<form class="flex flex-col gap-3" aria-labelledby="handover" onsubmit={handOver}>
							<h2 id="handover" class={ui.label}>Hand over the pot</h2>
							<p class="text-sm leading-relaxed text-muted">
								The new keeper confirms top-ups and buys beans from now on, and sets up how people
								pay them (the current payment details are removed). Give them the pot's money ({pot.status
									? money(pot.status.cash_cents)
									: '…'}) too.
							</p>
							<div class="flex gap-2">
								<label class="flex-1">
									<span class="sr-only">New keeper</span>
									<Select name="successor" bind:value={successor} required>
										<option value="" disabled>Choose someone</option>
										{#each others as member (member.id)}
											<option value={member.id}>{member.display_name}</option>
										{/each}
									</Select>
								</label>
								<button
									type="submit"
									class="min-h-13 squircle border border-line px-4 font-semibold"
									disabled={busy || !successor}
								>
									Hand over
								</button>
							</div>
						</form>
					{/if}
					{#if group.isTreasurer}
						<!-- Retire the pot: back to paying each other, once it's empty -->
						<section class="flex flex-col gap-3" aria-labelledby="retire">
							<h2 id="retire" class={ui.label}>Retire the pot</h2>
							<p class="text-sm leading-relaxed text-muted">
								No more pot: people pay each other back directly instead, and balances carry over.
								Anyone can start a pot again later.
							</p>
							{#if retireBlockers.length > 0}
								<ul class="flex list-disc flex-col gap-1 pl-5 text-sm text-muted">
									{#each retireBlockers as reason (reason)}<li>{reason}</li>{/each}
								</ul>
								{#if givingBack || pot.payBacks.length > 0}
									{@render giveBackList()}
								{/if}
							{:else if retiring}
								<div
									class="flex flex-col gap-3 squircle-box bg-surface2 p-4"
									transition:slide={fold()}
								>
									<p class="text-sm leading-relaxed">
										Retire the pot? Top-ups stop, and the Pot tab becomes Settle up.
									</p>
									<div class="flex gap-2">
										<button type="button" class={ui.secondary} onclick={() => (retiring = false)}>
											Keep it
										</button>
										<button type="button" class={ui.primary} disabled={busy} onclick={retire}>
											Retire it
										</button>
									</div>
								</div>
							{:else}
								<button
									type="button"
									class={[ui.link, 'self-start text-sm']}
									onclick={() => (retiring = true)}
								>
									Retire the pot
								</button>
							{/if}
						</section>
					{/if}
				{/if}
			</div>
		{/if}
	</div>

	<p class="-mt-3 text-xs text-muted">Only you see this section.</p>
</div>
