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
				await goto(resolve('/(app)/cup'), { replace: true });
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
			await goto(resolve('/(app)/cup'), { replace: true });
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	// ── "I'm already in this group" (new phone) ──
	type Member = { participant_id: string; display_name: string; reclaimable: boolean };
	let returning = $state(false);
	let members = $state<Member[]>([]);
	let chosen = $state<string | null>(null);

	async function showMembers() {
		returning = true;
		error = null;
		const { data, error: rpcError } = await supabase.rpc('get_invite_members', {
			p_invite_code: code
		});
		if (rpcError) error = errorMessage(rpcError);
		else members = data;
	}

	async function reclaim(event: SubmitEvent) {
		event.preventDefault();
		if (!chosen) return;
		busy = true;
		error = null;
		try {
			const { error: rpcError } = await supabase.rpc('reclaim_member', {
				p_invite_code: code,
				p_participant: chosen
			});
			if (rpcError) throw rpcError;
			await group.load();
			await goto(resolve('/(app)/cup'), { replace: true });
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

		{#if !returning}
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
				<div class="mt-auto flex flex-col items-center gap-2">
					<button type="submit" class={ui.primary} disabled={busy || !preview}>
						{busy ? 'Joining…' : 'Join'}
					</button>
					<button type="button" class={[ui.link, 'text-sm']} onclick={showMembers}>
						Already in this group on another phone?
					</button>
				</div>
			</form>
		{:else}
			<form class="mt-8 flex flex-1 flex-col gap-5" onsubmit={reclaim}>
				<fieldset class="flex flex-col gap-2">
					<legend class={[ui.label, 'mb-2']}>Who are you?</legend>
					{#each members as member (member.participant_id)}
						<label
							class={[
								'flex min-h-14 items-center gap-3 rounded-2xl border px-4',
								chosen === member.participant_id ? 'border-accent bg-surface2' : 'border-line',
								!member.reclaimable && 'opacity-50'
							]}
						>
							<input
								type="radio"
								name="member"
								value={member.participant_id}
								bind:group={chosen}
								disabled={!member.reclaimable}
								class="accent-(--c-accent)"
							/>
							<span class="flex-1 font-medium">{member.display_name}</span>
							{#if !member.reclaimable}
								<span class="text-right text-xs text-muted">signs in with email</span>
							{/if}
						</label>
					{/each}
				</fieldset>
				<p class="text-sm leading-relaxed text-muted">
					This phone takes over your name and history; your old phone is signed out of the group.
					{#if members.some((m) => !m.reclaimable)}
						Running the group or the pot?
						<a href={resolve('/signin')} class={ui.link}>Sign in with email</a>.
					{/if}
				</p>
				{#if error}<p class={ui.error} role="alert">{error}</p>{/if}
				<div class="mt-auto flex flex-col items-center gap-2">
					<button type="submit" class={ui.primary} disabled={busy || !chosen}>
						{busy ? 'One moment…' : "That's me"}
					</button>
					<button
						type="button"
						class={[ui.link, 'text-sm']}
						onclick={() => ((returning = false), (chosen = null), (error = null))}
					>
						I'm new here
					</button>
				</div>
			</form>
		{/if}
	</Screen>
{/if}
