<script lang="ts">
	/**
	 * A group without a pot: whoever buys a bag is paid back by those who drink
	 * it, Splitwise-style. The fewest payments that square everyone are worked
	 * out from finished bags (pot.suggestions). A payment waits until whoever
	 * it's for confirms it, with the amount that arrived: only that is settled.
	 * Any member can start a pot instead.
	 */
	import { slide } from 'svelte/transition';
	import { coffee } from '#lib/coffee.svelte.js';
	import {
		errorMessage,
		formatMoney,
		parseMoney,
		paypalHandleFrom,
		paypalLink
	} from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { paymentTo, pot, type Entry } from '#lib/pot.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const currency = $derived(group.group?.currency ?? 'GBP');
	const money = (cents: number) => formatMoney(cents, currency);
	const person = (id: string) => group.participants.find((p) => p.id === id);
	const nameOf = (id: string) => person(id)?.display_name ?? 'Someone';
	const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const fold = () => ({ duration: still() ? 0 : 220 });

	const meId = $derived(group.me?.id ?? '');
	const mine = $derived(pot.balances.find((b) => b.participant_id === meId));
	/** My position on finished bags, counting my waiting payments as on their way. */
	const position = $derived(
		Number(mine?.settled_cents ?? 0) +
			pot.waiting.filter((e) => e.paid_by === meId).reduce((n, e) => n + e.amount_cents, 0) -
			pot.waiting.filter((e) => paymentTo(e) === meId).reduce((n, e) => n + e.amount_cents, 0)
	);
	const estimate = $derived(Number(mine?.estimate_cents ?? 0));

	const toPay = $derived(pot.suggestions.filter((t) => t.from === meId));
	const toReceive = $derived(pot.suggestions.filter((t) => t.to === meId));
	const others = $derived(pot.suggestions.filter((t) => t.from !== meId && t.to !== meId));
	const outgoing = $derived(pot.waiting.filter((e) => e.paid_by === meId));
	const incoming = $derived(pot.waiting.filter((e) => paymentTo(e) === meId));

	let busy = $state(false);
	let error = $state<string | null>(null);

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

	// ── Paying someone back ──
	/** The payment being recorded: who to, and the amount (editable, in case it differs). */
	let paying = $state<string | null>(null);
	let payAmount = $state('');

	function startPaying(to: string, cents: number) {
		paying = to;
		payAmount = (cents / 100).toFixed(2);
	}

	async function record(to: string, viaPaypal = false) {
		const cents = parseMoney(payAmount);
		if (!cents) {
			error = 'Enter the amount you paid, for example 4.20.';
			return;
		}
		const handle = person(to)?.paypal_handle;
		// Open PayPal first, still inside the tap (so it isn't blocked), then record it as waiting.
		if (viaPaypal && handle) window.open(paypalLink(handle, cents, currency), '_blank', 'noopener');
		if (await act(() => supabase.rpc('record_payment', { p_to: to, p_amount_cents: cents }))) {
			paying = null;
		}
	}

	const cancel = (e: Entry) => act(() => supabase.rpc('cancel_payment', { p_entry: e.id }));

	// ── Payments to me ──
	let adjusting = $state<string | null>(null);
	let received = $state('');

	const confirm = (e: Entry, cents = e.amount_cents) =>
		act(() => supabase.rpc('decide_payment', { p_entry: e.id, p_received_cents: cents }));
	const notReceived = (e: Entry) => act(() => supabase.rpc('decide_payment', { p_entry: e.id }));

	async function confirmDifferent(e: Entry) {
		const cents = parseMoney(received);
		if (!cents) {
			error = 'Enter the amount that arrived, for example 4.00.';
			return;
		}
		if (await confirm(e, cents)) adjusting = null;
	}

	let reversing = $state<string | null>(null);
	async function reverse(e: Entry) {
		if (await act(() => supabase.rpc('reverse_entry', { p_entry: e.id }))) reversing = null;
	}

	// ── Getting paid by PayPal ──
	let paypalOpen = $state(false);
	let handle = $state(group.me?.paypal_handle ?? '');
	let saved = $state(false);
	async function saveHandle(event: SubmitEvent) {
		event.preventDefault();
		const value = handle.trim() ? paypalHandleFrom(handle) : '';
		if (await act(() => supabase.rpc('set_my_paypal', { p_handle: value }))) {
			handle = value;
			saved = true;
			setTimeout(() => (saved = false), 2000);
		}
	}

	// ── Starting a pot ──
	let starting = $state(false);
	const startPot = () => act(() => supabase.rpc('start_pot'));
</script>

<div class="flex flex-col gap-7 py-6">
	<header class="flex flex-col gap-1">
		<h1 class="font-display text-[34px] leading-none font-bold tracking-[-0.03em]">Settle up</h1>
		<p class="text-sm text-muted">No pot: whoever buys a bag is paid back by those who drink it.</p>
	</header>

	<!-- Where you stand -->
	<section class="flex flex-col gap-1" aria-labelledby="position">
		<h2 id="position" class={ui.label}>
			{position < 0 ? 'You owe' : position > 0 ? 'You’re owed' : 'Your balance'}
		</h2>
		<p class="font-display text-[44px] leading-[1.05] font-bold tracking-[-0.04em] tabular-nums">
			{money(Math.abs(position))}
		</p>
		<p class="text-sm leading-relaxed text-muted">
			{position === 0 ? 'All square, on the finished bags.' : 'On the finished bags.'}
			{#if estimate > 0}
				About {money(estimate)} more for the open bag, once it’s finished.
			{/if}
		</p>
	</section>

	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	<!-- What to pay, and what's coming to you -->
	{#if toPay.length > 0 || toReceive.length > 0 || outgoing.length > 0}
		<section class="flex flex-col gap-2" aria-labelledby="yours">
			<h2 id="yours" class={ui.label}>Your payments</h2>
			<ul class="flex flex-col">
				{#each toPay as t (t.to)}
					<li
						class="flex flex-col border-b border-line py-2 last:border-0"
						transition:slide={fold()}
					>
						<div class="flex min-h-12 items-center gap-3">
							<span class="min-w-0 flex-1">
								Pay <span class="font-semibold">{nameOf(t.to)}</span>
								<span class="font-semibold tabular-nums">{money(t.cents)}</span>
							</span>
							{#if paying !== t.to}
								<button
									type="button"
									class="min-h-11 pill bg-accent px-4 text-sm font-semibold text-on-accent"
									onclick={() => startPaying(t.to, t.cents)}
								>
									Pay
								</button>
							{/if}
						</div>
						{#if paying === t.to}
							<div class="flex flex-col gap-3 pb-2" transition:slide={fold()}>
								<label class="flex flex-col gap-1">
									<span class="text-sm text-muted">Amount</span>
									<input
										class={ui.input}
										name="amount"
										inputmode="decimal"
										bind:value={payAmount}
									/>
								</label>
								<div class="flex flex-wrap gap-2">
									<button type="button" class={ui.secondary} onclick={() => (paying = null)}>
										Not now
									</button>
									{#if person(t.to)?.paypal_handle}
										<button
											type="button"
											class={ui.primary}
											disabled={busy}
											onclick={() => record(t.to, true)}
										>
											Pay with PayPal
										</button>
									{/if}
									<button
										type="button"
										class={person(t.to)?.paypal_handle ? ui.secondary : ui.primary}
										disabled={busy}
										onclick={() => record(t.to)}
									>
										I paid {nameOf(t.to)}
									</button>
								</div>
								<p class="text-xs text-muted">
									It counts once {nameOf(t.to)} confirms it arrived.
								</p>
							</div>
						{/if}
					</li>
				{/each}
				{#each outgoing as e (e.id)}
					<li
						class="flex min-h-12 items-center gap-3 border-b border-line text-sm text-muted last:border-0"
						transition:slide={fold()}
					>
						<span class="min-w-0 flex-1">
							<span class="text-base font-semibold text-text">{money(e.amount_cents)}</span>
							to {nameOf(paymentTo(e))} · {when.format(new Date(e.created_at))} · waiting for {nameOf(
								paymentTo(e)
							)}
						</span>
						<button type="button" class={[ui.link, 'text-sm text-muted']} onclick={() => cancel(e)}>
							Cancel
						</button>
					</li>
				{/each}
				{#each toReceive as t (t.from)}
					<li
						class="flex min-h-12 items-center border-b border-line text-sm text-muted last:border-0"
						transition:slide={fold()}
					>
						{nameOf(t.from)} pays you&nbsp;<span class="font-semibold text-text tabular-nums">
							{money(t.cents)}
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- Payments to you, to confirm -->
	{#if incoming.length > 0}
		<section class="flex flex-col gap-2" aria-labelledby="confirm" transition:slide={fold()}>
			<h2 id="confirm" class={ui.label}>To confirm · {incoming.length}</h2>
			<p class="text-sm text-muted">Confirm once the money has arrived: only that is settled.</p>
			<ul class="flex flex-col">
				{#each incoming as e (e.id)}
					<li
						class="flex flex-col border-b border-line py-2 last:border-0"
						transition:slide={fold()}
					>
						<div class="flex min-h-12 items-center gap-3">
							<span class="min-w-0 flex-1">
								<span class="block truncate font-semibold">{nameOf(e.paid_by)}</span>
								<span class="text-sm text-muted">
									{money(e.amount_cents)} · {when.format(new Date(e.created_at))}
								</span>
							</span>
							<button
								type="button"
								class="min-h-11 pill border border-line px-3 text-sm font-semibold text-muted"
								disabled={busy}
								onclick={() => notReceived(e)}
							>
								Not received
							</button>
							<button
								type="button"
								class="min-h-11 pill bg-accent px-4 text-sm font-semibold text-on-accent"
								disabled={busy}
								onclick={() => confirm(e)}
							>
								Confirm
							</button>
						</div>
						{#if adjusting === e.id}
							<form
								class="flex items-center gap-2 pb-2"
								onsubmit={(ev) => {
									ev.preventDefault();
									void confirmDifferent(e);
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
								class={[ui.link, 'self-start text-sm text-muted']}
								onclick={() => {
									adjusting = e.id;
									received = (e.amount_cents / 100).toFixed(2);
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

	{#if toPay.length === 0 && toReceive.length === 0 && outgoing.length === 0 && incoming.length === 0}
		<p class="text-sm text-muted">Nothing for you to pay or receive right now.</p>
	{/if}

	<!-- Everyone else's payments -->
	{#if others.length > 0}
		<section class="flex flex-col gap-2" aria-labelledby="everyone">
			<h2 id="everyone" class={ui.label}>Between the others</h2>
			<ul class="flex flex-col">
				{#each others as t (`${t.from}>${t.to}`)}
					<li
						class="flex min-h-11 items-center border-b border-line text-sm text-muted last:border-0"
					>
						{nameOf(t.from)} pays {nameOf(t.to)}&nbsp;<span
							class="font-semibold text-text tabular-nums"
						>
							{money(t.cents)}
						</span>
					</li>
				{/each}
			</ul>
			<p class="text-xs text-muted">
				The fewest payments that square everyone, whoever bought what.
			</p>
		</section>
	{/if}

	<!-- Received recently: reversible -->
	{#if pot.receivedByMe.length > 0}
		<section class="flex flex-col gap-2" aria-labelledby="received">
			<h2 id="received" class={ui.label}>Received</h2>
			<ul class="flex flex-col">
				{#each pot.receivedByMe.slice(0, 5) as e (e.id)}
					<li class="flex flex-col border-b border-line py-2 last:border-0">
						<div class="flex min-h-11 items-center gap-3">
							<span class="min-w-0 flex-1 text-sm text-muted">
								<span class="font-medium text-text">{nameOf(e.paid_by)}</span>
								· {money(e.amount_cents)} · {when.format(new Date(e.created_at))}
							</span>
							{#if reversing !== e.id}
								<button
									type="button"
									class={[ui.link, 'text-sm text-muted']}
									onclick={() => (reversing = e.id)}
								>
									Reverse
								</button>
							{/if}
						</div>
						{#if reversing === e.id}
							<div
								class="mt-1 mb-2 flex flex-col gap-3 squircle-box bg-surface2 p-4"
								transition:slide={fold()}
							>
								<p class="text-sm leading-relaxed">
									Confirmed by mistake? Reversing cancels it: it stays in the activity as reversed.
								</p>
								<div class="flex gap-2">
									<button type="button" class={ui.secondary} onclick={() => (reversing = null)}>
										Keep it
									</button>
									<button
										type="button"
										class={ui.primary}
										disabled={busy}
										onclick={() => reverse(e)}
									>
										Reverse it
									</button>
								</div>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<div class={ui.rule}></div>

	<!-- How others pay you -->
	<div class="flex flex-col">
		<button
			type="button"
			class="flex min-h-12 w-full press items-center gap-3 text-left"
			aria-expanded={paypalOpen}
			onclick={() => (paypalOpen = !paypalOpen)}
		>
			<span class="min-w-0 flex-1">
				<span class="block font-semibold">Get paid by PayPal</span>
				<span class="block text-sm text-muted">
					{group.me?.paypal_handle
						? `paypal.me/${group.me.paypal_handle}`
						: 'Add your PayPal.me, so people paying you back can use it'}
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
				class={[
					'shrink-0 text-muted transition-transform duration-200',
					paypalOpen && 'rotate-180'
				]}
				aria-hidden="true"
			>
				<path d="m6 9 6 6 6-6" />
			</svg>
		</button>
		{#if paypalOpen}
			<form class="flex gap-2 pt-2" onsubmit={saveHandle} transition:slide={fold()}>
				<label class="flex-1">
					<span class="sr-only">Your PayPal.me username or link</span>
					<input
						class={ui.input}
						name="paypal"
						bind:value={handle}
						placeholder="paypal.me/yourname"
						autocapitalize="off"
						spellcheck="false"
					/>
				</label>
				<button
					type="submit"
					class="min-h-13 squircle border border-line px-4 font-semibold"
					disabled={busy}
				>
					{saved ? 'Saved' : 'Save'}
				</button>
			</form>
		{/if}
	</div>

	<!-- Start a pot instead -->
	<div class="flex flex-col gap-3">
		{#if starting}
			<div class="flex flex-col gap-3 squircle-box bg-surface2 p-4" transition:slide={fold()}>
				<p class="text-sm leading-relaxed">
					Start a pot and keep it? People then top it up instead of paying each other, and you
					confirm their top-ups and buy beans with it. Balances carry over. You can hand it over, or
					retire it once it’s empty.
				</p>
				<div class="flex gap-2">
					<button type="button" class={ui.secondary} onclick={() => (starting = false)}>
						Not now
					</button>
					<button type="button" class={ui.primary} disabled={busy} onclick={startPot}>
						Start a pot
					</button>
				</div>
			</div>
		{:else}
			<button
				type="button"
				class={[ui.link, 'self-start text-sm']}
				onclick={() => (starting = true)}
			>
				Rather keep a pot? Start one
			</button>
		{/if}
	</div>
</div>
