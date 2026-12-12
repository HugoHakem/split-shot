<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Screen from '#lib/components/Screen.svelte';
	import { CURRENCIES, currencyLabel, errorMessage, guessCurrency } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { auth } from '#lib/session.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { shouldWelcome } from '#lib/onboarding.js';
	import { ui } from '#lib/ui.js';

	let groupName = $state('');
	let yourName = $state('');
	let currency = $state<string>(guessCurrency());
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function create(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			await auth.ensureSignedIn();
			const { data: groupId, error: rpcError } = await supabase.rpc('create_group', {
				p_name: groupName,
				p_display_name: yourName,
				p_currency: currency
			});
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
</script>

<svelte:head><title>Start a group · Split Shot</title></svelte:head>

<Screen title="Start a group" back={resolve('/')}>
	<p class="mt-4 leading-relaxed text-muted">
		You'll run the pot to begin with, and can hand it over later. Then share the invite link with
		everyone.
	</p>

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
			<select class={ui.input} name="currency" bind:value={currency}>
				{#each CURRENCIES as code (code)}
					<option value={code}>{currencyLabel(code)}</option>
				{/each}
			</select>
			<span class="text-sm text-muted">You can change it until the first purchase or top-up.</span>
		</label>

		{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

		<button type="submit" class={[ui.primary, 'mt-auto']} disabled={busy}>
			{busy ? 'Creating…' : 'Create group'}
		</button>
	</form>
</Screen>
