<script lang="ts">
	/**
	 * Money waiting for the caller to say it arrived: top-ups to the pot (its
	 * keeper), pay-backs from the pot, payments from another member. Confirm,
	 * confirm a different amount (only what arrived counts), or say it never came.
	 * The same on the Pot page and the Balance page, right after the balance.
	 */
	import { slide } from 'svelte/transition';
	import { errorMessage, formatMoney, parseMoney } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import type { Entry } from '#lib/pot.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	interface Props {
		entries: Entry[];
		/** Reload what changed once one is decided. */
		ondone: () => Promise<unknown>;
	}

	let { entries, ondone }: Props = $props();

	const money = (cents: number) => formatMoney(cents, group.group?.currency ?? 'GBP');
	const nameOf = (id: string) =>
		group.participants.find((p) => p.id === id)?.display_name ?? 'Someone';
	const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
	const fold = () => ({
		duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220
	});

	/** Who it's from, in a few words. */
	function from(e: Entry): string {
		if (e.kind === 'top_up') return `${nameOf(e.paid_by)} topped up`;
		if (e.kind === 'refund') return 'Paid back from the pot';
		return `${nameOf(e.paid_by)} paid you`;
	}

	let busy = $state(false);
	let error = $state<string | null>(null);
	let adjusting = $state<string | null>(null);
	let received = $state('');

	/** Confirm with the amount that arrived, or (null) say it never came. */
	async function decide(e: Entry, cents: number | null) {
		busy = true;
		error = null;
		const { error: rpcError } =
			e.kind === 'top_up'
				? await supabase.rpc('decide_top_up', {
						p_entry: e.id,
						p_confirm: cents !== null,
						p_received_cents: cents ?? undefined
					})
				: await supabase.rpc('decide_payment', {
						p_entry: e.id,
						p_received_cents: cents ?? undefined
					});
		busy = false;
		if (rpcError) {
			error = errorMessage(rpcError);
			return false;
		}
		adjusting = null;
		await ondone();
		return true;
	}

	function confirmDifferent(event: SubmitEvent, e: Entry) {
		event.preventDefault();
		const cents = parseMoney(received);
		if (!cents) {
			error = 'Enter the amount that arrived, for example 8.00.';
			return;
		}
		void decide(e, cents);
	}
</script>

{#if entries.length > 0}
	<section class="flex flex-col gap-2" aria-labelledby="confirm" transition:slide={fold()}>
		<h2 id="confirm" class={ui.label}>To confirm · {entries.length}</h2>
		<p class="text-sm text-muted">Check the money has arrived first.</p>
		{#if error}<p class={ui.error} role="alert">{error}</p>{/if}
		<ul class="flex flex-col">
			{#each entries as e (e.id)}
				<li class="flex flex-col border-b border-line last:border-0" transition:slide={fold()}>
					<div class="flex min-h-16 items-center gap-3">
						<span class="min-w-0 flex-1">
							<span class="block truncate font-semibold">{from(e)}</span>
							<span class="text-sm text-muted">
								{money(e.amount_cents)} · {when.format(new Date(e.created_at))}
							</span>
						</span>
						<button
							type="button"
							class="min-h-11 pill border border-line px-3 text-sm font-semibold text-muted"
							disabled={busy}
							onclick={() => decide(e, null)}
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
							onsubmit={(event) => confirmDifferent(event, e)}
							transition:slide={fold()}
						>
							<label class="flex-1">
								<span class="sr-only">Amount that arrived</span>
								<input class={ui.input} name="received" inputmode="decimal" bind:value={received} />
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
