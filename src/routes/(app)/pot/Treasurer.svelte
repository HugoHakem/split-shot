<script lang="ts">
	import Select from '#lib/components/Select.svelte';
	import { coffee } from '#lib/coffee.svelte.js';
	import { errorMessage, formatMoney, parseMoney, paypalHandleFrom } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { pot } from '#lib/pot.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	const currency = $derived(group.group?.currency ?? 'GBP');
	const money = (cents: number) => formatMoney(cents, currency);
	const nameOf = (id: string) =>
		group.participants.find((p) => p.id === id)?.display_name ?? 'Someone';
	const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

	let error = $state<string | null>(null);
	let busy = $state(false);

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

	// ── Pay someone back ──
	let paying = $state<string | null>(null);
	let payAmount = $state('');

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

<div class="flex flex-col gap-7 border-t border-line pt-7">
	<p class="text-sm text-muted">
		{group.isTreasurer ? 'You run the pot.' : 'You own the group.'} Only you see what's below.
	</p>

	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	{#if group.isTreasurer && !group.group?.paypal_handle && !group.group?.pot_instructions}
		<p class="squircle-box bg-surface2 px-4 py-3 text-sm leading-relaxed">
			<span class="font-semibold">Set up how people pay you</span>, at the bottom of this page, so
			they know where to send their top-ups.
		</p>
	{/if}

	{#if group.isTreasurer}
		<!-- Top-ups to confirm -->
		<section class="flex flex-col gap-2" aria-labelledby="confirm">
			<h2 id="confirm" class={ui.label}>To confirm · {pot.pending.length}</h2>
			{#if pot.pending.length === 0}
				<p class="text-sm text-muted">Nothing waiting. New top-ups show up here.</p>
			{:else}
				<p class="text-sm text-muted">Confirm once the money has arrived.</p>
				<ul class="flex flex-col">
					{#each pot.pending as entry (entry.id)}
						<li class="flex min-h-16 items-center gap-3 border-b border-line last:border-0">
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
						</li>
					{/each}
				</ul>
			{/if}
		</section>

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
							{#if member.credit_cents > 0 && paying !== member.participant_id}
								<button
									type="button"
									class={[ui.link, 'text-sm']}
									onclick={() => startPayBack(member.participant_id, member.credit_cents)}
								>
									Pay back
								</button>
							{/if}
						</div>
						{#if paying === member.participant_id}
							<form class="flex items-center gap-2 pb-2" onsubmit={payBack}>
								<label class="flex-1">
									<span class="sr-only">Amount paid back to {member.display_name}</span>
									<input
										class={ui.input}
										name="payback"
										inputmode="decimal"
										bind:value={payAmount}
									/>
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
									disabled={busy}
								>
									Paid
								</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
			<p class="text-sm text-muted">
				Negative means they owe the pot. "Pay back" records money you gave someone from the pot.
			</p>
		</section>

		<!-- Payment method -->
		<form class="flex flex-col gap-3" aria-labelledby="method" onsubmit={saveSettings}>
			<h2 id="method" class={ui.label}>How people pay you</h2>
			<div role="radiogroup" aria-label="Payment method" class="grid grid-cols-2 gap-2">
				{#each [{ value: 'paypal', label: 'PayPal' }, { value: 'other', label: 'Other' }] as option (option.value)}
					<label
						class={[
							'flex min-h-12 items-center justify-center gap-2 pill border text-sm font-semibold',
							method === option.value ? 'border-accent bg-accent text-on-accent' : 'border-line'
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
			<button type="submit" class={ui.secondary} disabled={busy}>{saved ? 'Saved' : 'Save'}</button>
		</form>
	{/if}

	<!-- Hand over -->
	{#if others.length > 0}
		<form class="flex flex-col gap-3" aria-labelledby="handover" onsubmit={handOver}>
			<h2 id="handover" class={ui.label}>Hand over the pot</h2>
			<p class="text-sm leading-relaxed text-muted">
				The new treasurer confirms top-ups and buys beans from now on, and sets up how people pay
				them (the current payment details are removed). Give them the pot's money ({pot.status
					? money(pot.status.cash_cents)
					: '…'}) too.
			</p>
			<div class="flex gap-2">
				<label class="flex-1">
					<span class="sr-only">New treasurer</span>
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
</div>
