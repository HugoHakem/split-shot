<script lang="ts">
	/**
	 * What this copy of Split Shot keeps about people, and their rights. The
	 * contact and the data's location come from the host's settings (src/env.ts),
	 * since each copy is run by someone different.
	 */
	import { PUBLIC_DATA_REGION, PUBLIC_PRIVACY_CONTACT } from '$app/env/public';
	import { resolve } from '$app/paths';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';

	const contact = PUBLIC_PRIVACY_CONTACT;
	/** The email address in the contact, if there is one, for a mailto link. */
	const email = contact?.match(/[^\s<>,]+@[^\s<>,]+\.[^\s<>,]+/)?.[0];
</script>

<svelte:head>
	<title>Privacy · Split Shot</title>
	<meta name="description" content="What Split Shot keeps about you, and how to have it deleted." />
</svelte:head>

<div
	class="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(1.75rem,env(safe-area-inset-top))]"
>
	<header class="flex items-center justify-between">
		<a href={resolve('/')} class="flex min-h-11 press items-center no-underline">
			<Wordmark class="h-11 w-auto" />
		</a>
		<ThemeToggle />
	</header>

	<main class="docs flex flex-col pb-[calc(5rem+env(safe-area-inset-bottom))]">
		<h1 class="mt-10 font-display text-[40px] leading-none font-bold tracking-[-0.04em]">
			Your data
		</h1>
		<p class="mt-4 leading-relaxed text-muted">
			Split Shot keeps only what it needs to share a coffee pot fairly. No ads, no tracking, no
			cookies.
		</p>

		<section id="who">
			<h2>Who runs this copy</h2>
			{#if contact}
				<p>
					This copy of Split Shot is run by
					{#if email}
						<strong>{contact.replace(email, '').replace(/[\s,<>]+$/, '')}</strong>, reachable at
						<a
							href="mailto:{email}"
							class="font-medium text-accent-text underline underline-offset-4"
						>
							{email}
						</a>.
					{:else}
						<strong>{contact}</strong>.
					{/if}
					They decide how it's run and are the ones to ask about your data.
				</p>
			{:else}
				<p>
					This copy of Split Shot is run by whoever set it up for your group, usually the person who
					invited you. They are the ones to ask about your data.
				</p>
			{/if}
			<p>
				Split Shot is open-source software anyone can run. Its authors don't run your copy and can't
				see its data.
			</p>
		</section>

		<section id="what">
			<h2>What is kept</h2>
			<p>
				<strong>Your display name</strong>, and in each group you join:
				<strong>your coffees and milk</strong> with their time, the bags and milk bought,
				<strong>payments</strong> to and from the pot, your bean ratings and tasting notes, the day you
				last opened the app, and a log of changes (who joined, who paid, what was bought).
			</p>
			<p>
				<strong>An email address is optional.</strong> It's only used to sign you in on a new phone (the
				owner and whoever runs the pot need one). It's never shown to other members.
			</p>
			<p>No phone number, location or payment details: money changes hands outside the app.</p>
		</section>

		<section id="who-sees">
			<h2>Who can see it</h2>
			<p>
				The <strong>members of the same group</strong>, who share its purchases and balances. Other
				groups on this copy can't see it. Whoever runs this copy can reach the database to keep it
				working.
			</p>
		</section>

		<section id="where">
			<h2>Where it is stored</h2>
			<p>
				In a database at <strong>Supabase</strong>{#if PUBLIC_DATA_REGION}, in {PUBLIC_DATA_REGION}{/if}.
				The website itself is served by a hosting service, and sign-in codes are sent through an
				email service. They keep the usual short-lived server logs, including IP addresses, for
				security.
			</p>
			<p>
				<strong>On your phone</strong>, the app keeps your sign-in and a few settings (light or
				dark, the group you last opened, which bag you pour from) in the browser's storage. That's
				needed for the app to work, so there is nothing to consent to.
			</p>
		</section>

		<section id="how-long">
			<h2>How long it is kept</h2>
			<p>
				As long as you're in a group. When you <strong>leave a group</strong>, your past coffees and
				payments stay, under your name, so the group's money still adds up.
			</p>
			<p>
				A group with nobody left is deleted 30 days later. A phone that opened an invite but never
				joined has its sign-in deleted after a week.
			</p>
			<p>
				Whoever runs this copy may also keep private backups of the database, to recover from
				mistakes. Deleting your account leaves you out of the next backup; older ones keep what they
				held until they're deleted.
			</p>
		</section>

		<section id="rights">
			<h2>Your rights</h2>
			<p>
				<strong>Delete your account</strong> from your Profile. You leave every group, your sign-in and
				email are deleted, and your name in past records becomes "Former member": the coffees and payments
				stay, without your name, so other people's balances stay right.
			</p>
			<p>
				You can <strong>change your name</strong> in your Profile and download the group's records from
				the Activity page. For anything else, such as a copy of everything about you, ask whoever runs
				this copy.
			</p>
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
