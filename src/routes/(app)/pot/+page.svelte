<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { slide } from 'svelte/transition';
	import Treasurer from './Treasurer.svelte';
	import Settle from './Settle.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import { coffee } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney, parseMoney, paypalLink } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { pot, type Entry } from '#lib/pot.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const AMOUNTS = [500, 1000, 2000];

	const currency = $derived(group.group?.currency ?? 'GBP');
	const money = (cents: number) => formatMoney(cents, currency, true);
	const credit = $derived(coffee.balance?.credit_cents ?? 0);
	const treasurerName = $derived(group.treasurer?.display_name ?? 'whoever runs the pot');
	const paypalHandle = $derived(
		group.group?.pot_method === 'paypal' ? group.group.paypal_handle : null
	);

	let amount = $state(1000);
	let custom = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	const chosen = $derived(custom ? parseMoney(custom) : amount);
	const amountOptions = $derived(AMOUNTS.map((a) => ({ value: a, label: money(a) })));

	// Fresh numbers every time the page opens (others may have topped up meanwhile).
	onMount(() => {
		pot.load().catch((e: unknown) => (error = errorMessage(e)));
	});

	async function refresh() {
		await Promise.all([pot.load(), coffee.load()]);
	}

	async function record(cents: number) {
		const { error: rpcError } = await supabase.rpc('request_top_up', { p_amount_cents: cents });
		if (rpcError) throw new Error(rpcError.message);
		await refresh();
	}

	async function topUp() {
		if (!chosen) {
			error = 'Enter an amount, for example 10.';
			return;
		}
		busy = true;
		error = null;
		try {
			if (paypalHandle) {
				// Open PayPal first (still inside the tap, so it isn't blocked), then record it as pending.
				window.open(paypalLink(paypalHandle, chosen, currency), '_blank', 'noopener');
			}
			await record(chosen);
			custom = '';
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	async function cancel(id: string) {
		error = null;
		const { error: rpcError } = await supabase.rpc('cancel_top_up', { p_entry: id });
		if (rpcError) error = errorMessage(rpcError);
		else await refresh();
	}

	// ── Pay-backs from the pot, to confirm once the money has arrived ──
	const nameOf = (id: string) =>
		group.participants.find((p) => p.id === id)?.display_name ?? 'The keeper';
	let adjusting = $state<string | null>(null);
	let received = $state('');

	async function decide(e: Entry, cents?: number) {
		error = null;
		busy = true;
		const { error: rpcError } = await supabase.rpc('decide_payment', {
			p_entry: e.id,
			p_received_cents: cents
		});
		busy = false;
		if (rpcError) {
			error = errorMessage(rpcError);
			return false;
		}
		await refresh();
		return true;
	}

	async function confirmDifferent(e: Entry) {
		const cents = parseMoney(received);
		if (!cents) {
			error = 'Enter the amount that arrived, for example 4.00.';
			return;
		}
		if (await decide(e, cents)) adjusting = null;
	}

	const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const fold = () => ({ duration: still() ? 0 : 220 });
</script>

<svelte:head><title>Pot · Split Shot</title></svelte:head>

{#if !group.hasPot}
	<Settle />
	<a
		href={resolve('/(app)/activity')}
		class={[ui.link, '-mt-2 block text-center text-sm text-muted']}
	>
		Activity and export
	</a>
{:else}
	<div class="flex flex-col gap-7 py-6">
		<header class="flex flex-col gap-1">
			<h1 class="font-display text-[34px] leading-none font-bold tracking-[-0.03em]">Pot</h1>
			<p class="text-sm text-muted">
				Kept by <span class="font-medium text-text">
					{group.isTreasurer ? 'you' : treasurerName}
				</span>
				{#if pot.status}· holds {money(pot.status.cash_cents)}{/if}
			</p>
		</header>

		<!-- Your balance -->
		<section class="flex flex-col gap-1" aria-labelledby="balance">
			<h2 id="balance" class={ui.label}>
				{credit < 0 ? 'You owe the pot' : credit > 0 ? 'Your credit' : 'Your balance'}
			</h2>
			<p class="font-display text-[52px] leading-[1.05] font-bold tracking-[-0.04em] tabular-nums">
				{money(Math.abs(credit))}
			</p>
			<p class="text-sm leading-relaxed text-muted">
				{#if credit < 0}
					Top up when you can.
				{:else if credit > 0}
					Credit left for your next coffees.
				{:else}
					All square.
				{/if}
				{#if coffee.balance && coffee.balance.estimate_cents > 0}
					About {money(coffee.balance.estimate_cents)} of it is for the open bag. It's settled once the
					bag is finished.
				{/if}
			</p>
		</section>

		{#if pot.payBacksToMe.length > 0}
			<!-- Pay-backs to you: they count once you say the money arrived -->
			<section class="flex flex-col gap-2" aria-labelledby="payback" transition:slide={fold()}>
				<h2 id="payback" class={ui.label}>Paid back to you</h2>
				<p class="text-sm text-muted">Confirm once the money has arrived.</p>
				<ul class="flex flex-col">
					{#each pot.payBacksToMe as e (e.id)}
						<li class="flex flex-col border-b border-line last:border-0" transition:slide={fold()}>
							<div class="flex min-h-16 items-center gap-3">
								<span class="min-w-0 flex-1">
									<span class="block truncate font-semibold">
										{e.created_by === group.me?.id ? 'You' : nameOf(e.created_by)}, from the pot
									</span>
									<span class="text-sm text-muted">
										{money(e.amount_cents)} · {when.format(new Date(e.created_at))}
									</span>
								</span>
								<button
									type="button"
									class="min-h-11 pill border border-line px-3 text-sm font-semibold text-muted"
									disabled={busy}
									onclick={() => decide(e)}
								>
									Not received
								</button>
								<button
									type="button"
									class="min-h-11 pill bg-accent px-4 text-sm font-semibold text-on-accent"
									disabled={busy}
									onclick={() => decide(e, e.amount_cents)}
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
									class={[ui.link, 'self-start pb-2 text-sm text-muted']}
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

		<div class={ui.rule}></div>

		<!-- Top up -->
		<section class="flex flex-col gap-4" aria-labelledby="topup">
			<h2 id="topup" class={ui.label}>Top up</h2>
			<Segmented
				label="Amount"
				options={amountOptions}
				value={custom ? null : amount}
				onchange={(v) => ((amount = Number(v)), (custom = ''))}
			>
				<label>
					<span class="sr-only">Other amount</span>
					<input
						class={[
							'min-h-11 w-full pill bg-transparent px-2 text-center text-sm text-text placeholder:text-muted focus:bg-raised focus:outline-none',
							custom && 'bg-raised font-semibold'
						]}
						name="amount"
						inputmode="decimal"
						placeholder="Other"
						bind:value={custom}
					/>
				</label>
			</Segmented>

			{#if paypalHandle}
				<p class="text-sm leading-relaxed text-muted">
					PayPal opens with the amount filled in. Your top-up counts once {treasurerName} confirms it
					arrived.
				</p>
			{:else}
				<div class="text-sm leading-relaxed">
					<p class="whitespace-pre-line text-muted">
						{group.group?.pot_instructions ||
							`Pay ${treasurerName} the way your group agreed (cash, bank transfer…), then record it here.`}
					</p>
				</div>
			{/if}

			{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

			<button type="button" class={ui.primary} disabled={busy || !chosen} onclick={topUp}>
				{#if paypalHandle}
					Pay {chosen ? money(chosen) : ''} with PayPal
				{:else}
					I paid {chosen ? money(chosen) : ''}
				{/if}
			</button>

			<!-- Your top-ups waiting to be confirmed: each slides in under the button as you record it. -->
			{#if pot.myPending.length > 0}
				<ul class="flex flex-col" aria-label="Your top-ups waiting" transition:slide={fold()}>
					{#each pot.myPending as entry (entry.id)}
						<li
							class="flex min-h-14 items-center gap-3 border-b border-line last:border-0"
							transition:slide={fold()}
						>
							<span class="min-w-0 flex-1 text-sm text-muted">
								<span class="text-base font-semibold text-text">{money(entry.amount_cents)}</span>
								· {when.format(new Date(entry.created_at))} · waiting for {group.isTreasurer
									? 'you to confirm it'
									: treasurerName}
							</span>
							<button
								type="button"
								class={[ui.link, 'text-sm text-muted']}
								onclick={() => cancel(entry.id)}
							>
								Cancel
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		{#if group.isTreasurer || group.isOwner}
			<Treasurer />
		{/if}

		<a href={resolve('/(app)/activity')} class={[ui.link, 'self-center text-sm text-muted']}>
			Activity and export
		</a>
	</div>
{/if}
