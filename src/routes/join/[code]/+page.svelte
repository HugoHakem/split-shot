<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Screen from '#lib/components/Screen.svelte';
	import { errorMessage } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { auth } from '#lib/session.svelte.js';
	import { supabase } from '#lib/supabase.js';
	import { ui } from '#lib/ui.js';

	type Preview = {
		group_name: string;
		member_count: number;
		treasurer_name: string | null;
		current_bag: string | null;
	};

	const code = $derived(page.params.code ?? '');

	let preview = $state<Preview | null>(null);
	let status = $state<'loading' | 'ready' | 'invalid' | 'elsewhere'>('loading');
	let yourName = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	// Looking at an invite needs an account, so visitors get an anonymous one.
	// (Unused anonymous accounts are deleted after a week.)
	$effect(() => {
		const current = code;
		untrack(() => void lookUp(current));
	});

	async function lookUp(current: string) {
		status = 'loading';
		error = null;
		try {
			await auth.ensureSignedIn();
			await group.load();
			if (group.group?.invite_code === current) {
				await goto(resolve('/(app)/cup'), { replaceState: true });
				return;
			}
			const { data, error: rpcError } = await supabase.rpc('get_invite_preview', {
				p_invite_code: current
			});
			if (rpcError) throw rpcError;
			if (current !== code) return;
			preview = data[0] ?? null;
			status = !preview ? 'invalid' : group.group ? 'elsewhere' : 'ready';
		} catch (e) {
			error = errorMessage(e);
			status = 'ready';
		}
	}

	async function join(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			const { error: rpcError } = await supabase.rpc('join_group', {
				p_invite_code: code,
				p_display_name: yourName
			});
			if (rpcError) throw rpcError;
			await group.load();
			await goto(resolve('/(app)/cup'), { replaceState: true });
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Join · Split Shot</title></svelte:head>

{#if status === 'loading'}
	<Screen title="Opening invite…" back={resolve('/')}>
		<p class="mt-4 text-muted">One moment.</p>
	</Screen>
{:else if status === 'invalid'}
	<Screen title="This invite doesn't work" back={resolve('/')}>
		<p class="mt-4 leading-relaxed text-muted">
			The link may be mistyped, or the group made a new one. Ask for a fresh invite link.
		</p>
		<a href={resolve('/join')} class={[ui.secondary, 'mt-auto']}>Try another link</a>
	</Screen>
{:else if status === 'elsewhere' && preview}
	<Screen title="You're already in a group" back={resolve('/')}>
		<p class="mt-4 leading-relaxed text-muted">
			You're a member of <strong class="text-text">{group.group?.name}</strong>. To join
			<strong class="text-text">{preview.group_name}</strong>, leave your current group first (from
			your profile).
		</p>
		<a href={resolve('/(app)/cup')} class={[ui.primary, 'mt-auto']}>Open {group.group?.name}</a>
	</Screen>
{:else}
	<Screen eyebrow="You've been invited to" title={preview?.group_name ?? 'Join a group'}>
		{#if preview}
			<dl class={[ui.card, 'mt-6 grid grid-cols-2 gap-4']}>
				<div>
					<dt class={ui.label}>Members</dt>
					<dd class="mt-1 font-display text-3xl font-extrabold">{preview.member_count}</dd>
				</div>
				<div>
					<dt class={ui.label}>Runs the pot</dt>
					<dd class="mt-1 truncate text-lg font-semibold">{preview.treasurer_name ?? '—'}</dd>
				</div>
				{#if preview.current_bag}
					<div class="col-span-2">
						<dt class={ui.label}>Now brewing</dt>
						<dd class="mt-1 truncate text-lg font-semibold">{preview.current_bag}</dd>
					</div>
				{/if}
			</dl>
		{/if}

		<form class="mt-8 flex flex-1 flex-col gap-5" onsubmit={join}>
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
			{#if error}<p class={ui.error} role="alert">{error}</p>{/if}
			<button type="submit" class={[ui.primary, 'mt-auto']} disabled={busy || !preview}>
				{busy ? 'Joining…' : 'Join'}
			</button>
		</form>
	</Screen>
{/if}
