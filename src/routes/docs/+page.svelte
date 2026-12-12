<script lang="ts">
	import { resolve } from '$app/paths';
	import Logo from '#lib/components/Logo.svelte';
	import { ui } from '#lib/ui.js';

	const REPO = 'https://github.com/HugoHakem/coffee-tracker';

	const SECTIONS = [
		{ id: 'start', title: 'Getting started' },
		{ id: 'cup', title: 'Logging coffee' },
		{ id: 'shelf', title: 'The shelf' },
		{ id: 'pot', title: 'The pot' },
		{ id: 'roles', title: 'Who does what' },
		{ id: 'privacy', title: 'Your data' },
		{ id: 'code', title: 'Open source' }
	];
</script>

<svelte:head>
	<title>Docs · Split Shot</title>
	<meta name="description" content="How Split Shot works: logging coffee, the shelf, the pot." />
</svelte:head>

<div class="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(1.75rem,env(safe-area-inset-top))]">
	<header class="flex items-center justify-between">
		<a href={resolve('/')} class="flex min-h-11 press items-center gap-2.5 text-text no-underline">
			<Logo class="size-8" />
			<span class="font-display text-[22px] leading-none font-bold tracking-[-0.035em]">
				Split Shot
			</span>
		</a>
		<a
			href={REPO}
			class="-mr-3 flex min-h-11 press items-center gap-1.5 px-3 text-[15px] font-medium text-muted no-underline"
		>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
				<path
					d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.7 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"
				/>
			</svg>
			GitHub
		</a>
	</header>

	<main class="docs flex flex-col pb-16">
		<h1 class="mt-10 font-display text-[40px] leading-none font-bold tracking-[-0.04em]">
			How it works
		</h1>
		<p class="mt-4 leading-relaxed text-muted">
			Split Shot keeps a lab's shared coffee fair. Everyone taps the cup for each coffee they make.
			Beans and milk are bought from a shared pot, and when a bag runs out its price is split by
			what each person actually drank.
		</p>

		<nav aria-label="On this page" class="mt-6 flex flex-wrap gap-2">
			{#each SECTIONS as section (section.id)}
				<a
					href="#{section.id}"
					class="flex min-h-11 press items-center pill bg-surface px-4 text-sm font-medium text-text no-underline"
				>
					{section.title}
				</a>
			{/each}
		</nav>

		<section id="start">
			<h2>Getting started</h2>
			<p>
				One person <strong>starts a group</strong> for the lab and shares its invite link. Everyone else
				opens the link and picks a name: no account or password is needed.
			</p>
			<p>
				<strong>New phone?</strong> Open the invite link again and pick your name from the list. If you
				added an email to your profile, you can also sign in with a 6-digit code sent to it.
			</p>
		</section>

		<section id="cup">
			<h2>Logging coffee</h2>
			<p>
				Tap the <strong>cup</strong> each time you make a coffee. Choose <strong>Single</strong> or
				<strong>Double</strong> first: a double uses twice the beans, so it counts twice.
			</p>
			<p>
				Tap <strong>Milk</strong> when you add milk, before or after the coffee. Milk is counted on its
				own, one portion per tap.
			</p>
			<p>
				Made a mistake? <strong>Undo</strong> removes your latest tap of the day. When two bags of beans
				(or two milks) are open, pick which one you're using under the cup; your phone remembers your
				choice.
			</p>
		</section>

		<section id="shelf">
			<h2>The shelf</h2>
			<p>
				The shelf lists the beans and milk in use. Whoever buys some <strong>adds it</strong> with its price,
				and says whether it was paid with pot money or out of their own pocket. If they paid, the
				price comes back to them as credit.
			</p>
			<p>
				When a bag is empty or the milk is finished, mark it on the shelf. Its price is then
				<strong>split by what each person logged</strong> from it: if you had a quarter of the shots,
				you pay a quarter of the bag. Until then, the app shows an estimate.
			</p>
		</section>

		<section id="pot">
			<h2>The pot</h2>
			<p>
				The pot is the group's coffee money, kept by one person. Your <strong>balance</strong> is what you
				put in, minus what you drank. When it goes below zero, <strong>top up</strong>: pay the person
				who keeps the pot (by PayPal or however your group agrees) and record it in the app. It
				counts once they confirm they received it.
			</p>
			<p>
				Balances are always worked out from the full history, never typed in. A correction is a new
				entry that cancels the old one, so nothing is ever silently changed.
			</p>
		</section>

		<section id="roles">
			<h2>Who does what</h2>
			<p>
				The <strong>owner</strong> started the group (or was handed it). They can make a new invite link,
				remove members, and hand ownership to someone else at any time, from the profile page.
				Before leaving, an owner chooses who takes over.
			</p>
			<p>
				The person who <strong>runs the pot</strong> confirms top-ups, buys supplies with pot money and
				pays people back. They can hand the pot to someone else too.
			</p>
		</section>

		<section id="privacy">
			<h2>Your data</h2>
			<p>
				Split Shot stores your display name, your taps, and the group's purchases and payments. An
				email is optional and only used to sign you in. Only members of your group can see your
				group. Leaving a group keeps the history (so the money still adds up) but you no longer
				appear as a member; a group with nobody left is deleted after 30 days.
			</p>
		</section>

		<section id="code">
			<h2>Open source</h2>
			<p>
				Split Shot is free and open source. The code, the database rules and the plan behind them
				are on GitHub, where you can report a problem, suggest an idea, or run your own copy.
			</p>
			<a href={REPO} class={[ui.secondary, 'mt-2 gap-2 no-underline']}>View the code on GitHub</a>
		</section>
	</main>
</div>

<style>
	.docs section {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-top: 2.75rem;
		scroll-margin-top: 1.5rem;
	}
	.docs h2 {
		font-family: var(--font-display);
		font-size: 1.5rem;
		font-weight: 700;
		letter-spacing: -0.03em;
	}
	.docs p {
		line-height: 1.65;
		color: var(--c-muted);
	}
	.docs strong {
		font-weight: 600;
		color: var(--c-text);
	}
</style>
