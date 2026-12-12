<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Screen from '#lib/components/Screen.svelte';
	import { inviteCodeFrom } from '#lib/format.js';
	import { ui } from '#lib/ui.js';

	let invite = $state('');

	function open(event: SubmitEvent) {
		event.preventDefault();
		const code = inviteCodeFrom(invite);
		if (code) void goto(resolve('/join/[code]', { code }));
	}
</script>

<svelte:head><title>Join a group · Split Shot</title></svelte:head>

<Screen title="Join a group" back={resolve('/')}>
	<p class="mt-4 leading-relaxed text-muted">
		Open the invite link you were sent, or paste it here. Ask whoever runs your group's coffee for
		one.
	</p>
	<form class="mt-8 flex flex-1 flex-col gap-5" onsubmit={open}>
		<label class="flex flex-col gap-2">
			<span class={ui.label}>Invite link or code</span>
			<input
				class={ui.input}
				name="invite"
				bind:value={invite}
				required
				placeholder="https://…/join/…"
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
			/>
		</label>
		<button type="submit" class={[ui.primary, 'mt-auto']}>Continue</button>
	</form>
</Screen>
