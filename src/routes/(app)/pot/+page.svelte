<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { slide } from 'svelte/transition';
	import Treasurer from './Treasurer.svelte';
	import Settle from './Settle.svelte';
	import ToConfirm from './ToConfirm.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import { coffee } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney, parseMoney, paypalLink } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { pot } from '#lib/pot.svelte.js';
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

	/** Waiting for the caller to say the money arrived: top-ups (the keeper), pay-backs to them. */
	const toConfirm = $derived([...(group.isTreasurer ? pot.pending : []), ...pot.payBacksToMe]);

	const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const fold = () => ({ duration: still() ? 0 : 220 });
</script>

<svelte:head><title>{group.hasPot ? 'Pot' : 'Balance'} · Split Shot</title></svelte:head>

{#if !group.hasPot}
	<Settle />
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
				<!-- One short line each: what the number means, then what it already counts. -->
				<span class="block">
					{credit < 0
						? 'Top up when you can.'
						: credit > 0
							? 'Left for your next coffees.'
							: 'All square.'}
				</span>
				{#if coffee.balance && coffee.balance.estimate_cents > 0}
					<span class="block">
						Counting about {money(coffee.balance.estimate_cents)} for the open bag.
					</span>
				{/if}
			</p>
		</section>

		<div class={ui.rule}></div>

		<ToConfirm entries={toConfirm} ondone={refresh} />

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
					<span class="block">PayPal opens with the amount filled in.</span>
					<span class="block">
						It counts once {group.isTreasurer ? 'you confirm' : `${treasurerName} confirms`} it arrived.
					</span>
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
