<script lang="ts">
	/**
	 * The invite as an A4 poster, to put up by the coffee machine: the wordmark,
	 * the group's name, a QR code of the invite link, the link written out, and
	 * how it works in three steps. A second sheet, the guide, says what to do in
	 * the app, to hang next to it. Always light (.paper), whatever the theme.
	 * Sized in units of its own width (cqw), so the preview on a phone and the
	 * printed sheet are the same layout; printing gives one page, edge to edge.
	 */
	import { resolve } from '$app/paths';
	import QrCode from '#lib/components/QrCode.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { group } from '#lib/group.svelte.js';
	import { ui } from '#lib/ui.js';

	const inviteUrl = $derived(
		group.group
			? new URL(resolve('/join/[code]', { code: group.group.invite_code }), location.origin).href
			: ''
	);
	/** The link without its scheme, as people would type it. */
	const shown = $derived(inviteUrl.replace(/^https?:\/\//, ''));

	const steps = $derived([
		['Tap the cup', 'for every coffee.'],
		group.hasPot ? ['Top up the pot', 'now and then.'] : ['Pay back', 'the bag’s buyer.'],
		['Each bag is split', 'by who drank what.']
	]);

	/** Which sheets to show and print. */
	let sheets = $state<'both' | 'poster' | 'guide'>('both');
	const SHEETS = [
		{ value: 'both', label: 'Both' },
		{ value: 'poster', label: 'Poster' },
		{ value: 'guide', label: 'Guide' }
	] as const;

	const keeper = $derived(group.treasurer?.display_name ?? 'whoever runs the pot');
	/** The guide: what to do in the app, each in a line or two. */
	const guide = $derived([
		{
			title: 'Every coffee',
			text: 'Tap the cup: a single or a double, from the bag in the grinder. Wrong tap? Undo.'
		},
		{ title: 'Milk', text: 'Tap Add milk as well, for a milky coffee.' },
		{
			title: 'A new bag',
			text: 'Opened one? Add it on the Shelf, with its price and who paid.'
		},
		{
			title: 'An empty bag',
			text: 'Mark it on the Shelf. Beans still in the grinder? Say so, and finish it once the grinder is empty.'
		},
		group.hasPot
			? {
					title: 'Paying',
					text: `Top up the pot when the app says you owe. ${keeper} confirms it.`
				}
			: {
					title: 'Paying',
					text: 'Pay back whoever bought the bag: the Balance tab says who, and how much.'
				},
		{ title: 'New here?', text: 'Scan the QR code on the poster, and pick a name.' }
	]);
</script>

<svelte:head><title>Poster · {group.group?.name} · Split Shot</title></svelte:head>

<div
	class="screen flex min-h-dvh flex-col items-center gap-5 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-8"
>
	<!-- Not printed: back, and print. -->
	<div class="toolbar flex w-full max-w-[210mm] items-center justify-between gap-3">
		<a href={resolve('/(app)/me')} class={[ui.link, 'flex min-h-11 items-center text-sm']}>
			← Back
		</a>
		<p class="hidden text-sm text-muted sm:block">
			A4, {sheets === 'both' ? 'two pages' : 'one page'}
		</p>
		<button
			type="button"
			class="min-h-11 pill bg-accent px-5 text-sm font-semibold text-on-accent"
			onclick={() => print()}
		>
			Print
		</button>
	</div>

	<div class="toolbar w-full max-w-[210mm]">
		<Segmented
			label="What to print"
			options={SHEETS}
			value={sheets}
			onchange={(v) => (sheets = v as typeof sheets)}
		/>
	</div>

	{#if sheets !== 'guide'}
		<article class="sheet paper bg-bg text-text" aria-label="Poster to join {group.group?.name}">
			<Wordmark class="mark" />

			<header class="title">
				<p class="eyebrow">Join our coffee</p>
				<h1>{group.group?.name}</h1>
			</header>

			<div class="code">
				<QrCode value={inviteUrl} label="QR code of the invite link" class="qr" />
				<p class="scan">Scan with your phone’s camera</p>
				<p class="link">{shown}</p>
			</div>

			<ol class="steps">
				{#each steps as [first, rest], i (first)}
					<li>
						<span class="n" aria-hidden="true">{i + 1}</span>
						<span class="block font-semibold">{first}</span>
						<span class="block">{rest}</span>
					</li>
				{/each}
			</ol>

			<p class="foot">Split Shot · shared coffee, fairly split</p>
		</article>
	{/if}

	<!-- The guide: to hang next to the poster. -->
	{#if sheets !== 'poster'}
		<article class="sheet guide paper bg-bg text-text" aria-label="How our coffee works">
			<header class="guide-head">
				<p class="eyebrow">{group.group?.name}</p>
				<h2>How our coffee works</h2>
				<p class="lede">Everything happens in Split Shot, on your phone.</p>
			</header>

			<ol class="rules">
				{#each guide as rule, i (rule.title)}
					<li>
						<span class="n" aria-hidden="true">{i + 1}</span>
						<span>
							<span class="rule-title">{rule.title}</span>
							<span class="block">{rule.text}</span>
						</span>
					</li>
				{/each}
			</ol>

			<footer class="guide-foot">
				<p>Each bag’s price is split by who drank what, so log every coffee.</p>
				<Wordmark class="mark-small" />
			</footer>
		</article>
	{/if}
</div>

<style>
	/* The sheet: A4's proportions, laid out in units of its own width. */
	.sheet {
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: min(100%, 210mm);
		aspect-ratio: 210 / 297;
		padding: 9cqw 8cqw 6cqw;
		border-radius: 2cqw;
		box-shadow:
			0 1px 2px rgb(30 14 4 / 0.12),
			0 18px 48px rgb(30 14 4 / 0.28);
		text-align: center;
		print-color-adjust: exact;
	}
	.sheet :global(.mark) {
		width: 30cqw;
	}
	.title {
		margin-top: 7cqw;
	}
	.eyebrow {
		font-size: 3.6cqw;
		font-weight: 600;
		color: var(--c-accent-text);
	}
	h1 {
		margin-top: 1cqw;
		font-family: var(--font-display);
		font-size: 9cqw;
		font-weight: 700;
		line-height: 1.05;
		letter-spacing: -0.03em;
		text-wrap: balance;
	}
	.code {
		display: flex;
		flex-direction: column;
		align-items: center;
		margin-top: 6cqw;
	}
	.code :global(.qr) {
		width: 50cqw;
	}
	.scan {
		margin-top: 3cqw;
		font-size: 3.4cqw;
		font-weight: 600;
	}
	.link {
		margin-top: 1cqw;
		font-family: ui-monospace, monospace;
		font-size: 2.4cqw;
		color: var(--c-muted);
		word-break: break-all;
	}
	.steps {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 4cqw;
		width: 100%;
		margin-top: auto;
		font-size: 2.9cqw;
		line-height: 1.35;
	}
	.steps li {
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.n {
		display: grid;
		place-items: center;
		width: 6.5cqw;
		height: 6.5cqw;
		margin-bottom: 1.6cqw;
		border-radius: 50%;
		background: var(--c-surface2);
		font-family: var(--font-display);
		font-size: 3.4cqw;
		font-weight: 700;
	}
	.foot {
		margin-top: 6cqw;
		font-size: 2.2cqw;
		color: var(--c-muted);
	}

	/* The guide: six rules, numbered, in large type to read from the machine. */
	.guide {
		align-items: stretch;
		text-align: left;
	}
	.guide-head h2 {
		margin-top: 1cqw;
		font-family: var(--font-display);
		font-size: 8cqw;
		font-weight: 700;
		line-height: 1.05;
		letter-spacing: -0.03em;
	}
	.lede {
		margin-top: 2cqw;
		font-size: 3.4cqw;
		color: var(--c-muted);
	}
	.rules {
		display: flex;
		flex-direction: column;
		gap: 4cqw;
		margin-top: 6cqw;
		font-size: 3.5cqw;
		line-height: 1.4;
	}
	.rules li {
		display: flex;
		gap: 4cqw;
		align-items: flex-start;
	}
	.rules .n {
		flex-shrink: 0;
		width: 8cqw;
		height: 8cqw;
		margin: 0;
		font-size: 4cqw;
	}
	.rule-title {
		display: block;
		font-family: var(--font-display);
		font-size: 4.4cqw;
		font-weight: 700;
		letter-spacing: -0.01em;
	}
	.guide-foot {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 6cqw;
		margin-top: auto;
		padding-top: 4cqw;
		border-top: 1px solid var(--c-line);
		font-size: 2.8cqw;
		color: var(--c-muted);
	}
	.guide-foot :global(.mark-small) {
		flex-shrink: 0;
		width: 16cqw;
	}

	@page {
		size: A4;
		margin: 0;
	}
	@media print {
		.toolbar {
			display: none;
		}
		.screen {
			display: block;
			min-height: 0;
			padding: 0;
		}
		.sheet {
			width: 210mm;
			height: 297mm;
			border-radius: 0;
			box-shadow: none;
			break-after: page;
		}
		.sheet:last-of-type {
			break-after: auto;
		}
	}
</style>
