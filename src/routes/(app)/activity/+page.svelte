<script lang="ts">
	import { resolve } from '$app/paths';
	import { coffeesCsv, download, loadActivity, moneyCsv, type Activity } from '#lib/activity.js';
	import { errorMessage } from '#lib/format.js';
	import { group } from '#lib/group.svelte.js';
	import { ui } from '#lib/ui.js';

	let items = $state<Activity[] | null>(null);
	/** Where the older entries start, if there are any (a hundred at a time). */
	let next = $state<string | null>(null);
	let loadingMore = $state(false);
	let error = $state<string | null>(null);
	let exporting = $state<'money' | 'coffees' | null>(null);

	$effect(() => {
		if (!group.group) return;
		loadActivity().then(
			(page) => ((items = page.items), (next = page.next)),
			(e: unknown) => (error = errorMessage(e))
		);
	});

	async function showOlder() {
		if (!next) return;
		loadingMore = true;
		try {
			const page = await loadActivity(next);
			const seen = new Set((items ?? []).map((i) => i.id));
			items = [...(items ?? []), ...page.items.filter((i) => !seen.has(i.id))];
			next = page.next;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			loadingMore = false;
		}
	}

	/** "Today", "Yesterday", or the date. */
	function day(at: Date): string {
		const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
		const days = Math.round((start(new Date()) - start(at)) / 86_400_000);
		if (days === 0) return 'Today';
		if (days === 1) return 'Yesterday';
		return at.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
	}

	const byDay = $derived.by(() => {
		const days: { label: string; items: Activity[] }[] = [];
		for (const item of items ?? []) {
			const label = day(item.at);
			const last = days.at(-1);
			if (last?.label === label) last.items.push(item);
			else days.push({ label, items: [item] });
		}
		return days;
	});

	async function exportCsv(kind: 'money' | 'coffees') {
		exporting = kind;
		error = null;
		try {
			const content = kind === 'money' ? await moneyCsv() : await coffeesCsv();
			const slug = (group.group?.name ?? 'group').toLowerCase().replace(/[^a-z0-9]+/g, '-');
			const date = new Date().toISOString().slice(0, 10);
			download(`split-shot-${slug}-${kind}-${date}.csv`, content);
		} catch (e) {
			error = errorMessage(e);
		} finally {
			exporting = null;
		}
	}
</script>

<svelte:head><title>Activity · Split Shot</title></svelte:head>

<div class="flex flex-col gap-6 py-6">
	<div class="flex items-center gap-2">
		<a
			href={resolve('/(app)/pot')}
			class="-ml-2 flex size-11 press items-center justify-center rounded-full text-muted"
			aria-label="Back to the pot"
		>
			<svg
				width="22"
				height="22"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M15 18l-6-6 6-6" />
			</svg>
		</a>
		<h1 class="font-display text-[32px] leading-none font-bold tracking-[-0.03em]">Activity</h1>
	</div>

	{#if error}<p class={ui.error} role="alert">{error}</p>{/if}

	{#if items === null && !error}
		<p class="text-sm text-muted" aria-busy="true">Loading…</p>
	{:else if items?.length === 0}
		<p class="text-sm text-muted">Nothing yet.</p>
	{:else}
		{#each byDay as group (group.label)}
			<section class="flex flex-col" aria-label={group.label}>
				<h2 class={[ui.label, 'mb-1']}>{group.label}</h2>
				<ul class="flex flex-col">
					{#each group.items as item (item.id)}
						<li class="flex items-baseline gap-3 border-b border-line py-3 last:border-0">
							<span class="flex-1 text-[15px] leading-snug">{item.text}</span>
							<time
								class="shrink-0 text-[13px] text-muted tabular-nums"
								datetime={item.at.toISOString()}
							>
								{item.at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
							</time>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
		{#if next}
			<button
				type="button"
				class={[ui.link, 'flex min-h-11 items-center self-start text-sm']}
				disabled={loadingMore}
				onclick={showOlder}
			>
				{loadingMore ? 'Loading…' : 'Show older'}
			</button>
		{/if}
	{/if}

	<section class="flex flex-col gap-3" aria-labelledby="export">
		<div class={ui.rule}></div>
		<h2 id="export" class={ui.label}>Export</h2>
		<p class="text-sm leading-relaxed text-muted">
			Spreadsheets of everything the group has recorded, to keep or to check the sums.
		</p>
		<div class="flex gap-2">
			<button
				type="button"
				class={ui.secondary}
				disabled={exporting !== null}
				onclick={() => exportCsv('money')}
			>
				{exporting === 'money' ? 'Preparing…' : 'Money (CSV)'}
			</button>
			<button
				type="button"
				class={ui.secondary}
				disabled={exporting !== null}
				onclick={() => exportCsv('coffees')}
			>
				{exporting === 'coffees' ? 'Preparing…' : 'Coffees (CSV)'}
			</button>
		</div>
	</section>
</div>
