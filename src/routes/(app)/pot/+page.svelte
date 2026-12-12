<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import Treasurer from './Treasurer.svelte';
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
	let notice = $state<string | null>(null);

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
		notice = `Recorded ${money(cents)}. ${treasurerName} will confirm it once it arrives.`;
	}

	async function topUp() {
		if (!chosen) {
			error = 'Enter an amount, for example 10.';
			return;
		}
		busy = true;
		error = null;
		notice = null;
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

	const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
</script>

<svelte:head><title>Pot · Split Shot</title></svelte:head>

<div class="flex flex-col gap-7 py-6">
	<header class="flex flex-col gap-1">
		<h1 class="font-display text-[34px] leading-none font-bold tracking-[-0.03em]">Pot</h1>
		<p class="text-sm text-muted">
			Kept by <span class="font-medium text-text">{treasurerName}</span>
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
				PayPal opens with the amount filled in. Your top-up counts once {treasurerName} confirms it arrived.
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
		{#if notice}<p class="squircle-box bg-surface2 px-4 py-3 text-sm" role="status">
				{notice}
			</p>{/if}

		<button type="button" class={ui.primary} disabled={busy || !chosen} onclick={topUp}>
			{#if paypalHandle}
				Pay {chosen ? money(chosen) : ''} with PayPal
			{:else}
				I paid {chosen ? money(chosen) : ''}
			{/if}
		</button>
	</section>

	{#if pot.myPending.length > 0}
		<section class="flex flex-col gap-2" aria-labelledby="mine">
			<h2 id="mine" class={ui.label}>Waiting for {treasurerName}</h2>
			<ul class="flex flex-col">
				{#each pot.myPending as entry (entry.id)}
					<li class="flex min-h-14 items-center gap-3 border-b border-line last:border-0">
						<span class="flex-1">
							<span class="font-semibold">{money(entry.amount_cents)}</span>
							<span class="text-sm text-muted">· {when.format(new Date(entry.created_at))}</span>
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
		</section>
	{/if}

	{#if group.isTreasurer || group.isOwner}
		<Treasurer />
	{/if}

	<a href={resolve('/(app)/activity')} class={[ui.link, 'self-center text-sm text-muted']}>
		Activity and export
	</a>
</div>
