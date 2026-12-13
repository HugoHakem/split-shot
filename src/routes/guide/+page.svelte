<script lang="ts">
	import { resolve } from '$app/paths';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { DOCS_URL, REPO_URL } from '#lib/links.js';
	import { ui } from '#lib/ui.js';

	// Self-hosting, configuration, upgrading, architecture and contributing: the
	// developer docs site (docs/, published to GitHub Pages).
	const REPO = REPO_URL;
	const DEV_DOCS = DOCS_URL;
</script>

<svelte:head>
	<title>Guide · Split Shot</title>
	<meta name="description" content="How Split Shot works: logging coffee, the shelf, the pot." />
</svelte:head>

<div
	class="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(1.75rem,env(safe-area-inset-top))]"
>
	<header class="flex items-center justify-between">
		<a href={resolve('/')} class="flex min-h-11 press items-center no-underline">
			<Wordmark class="h-11 w-auto" />
		</a>
		<div class="flex items-center">
			<ThemeToggle />
			<!-- eslint-disable svelte/no-navigation-without-resolve -- external URL (#lib/links) -->
			<a
				href={DEV_DOCS}
				class="-mr-3 flex min-h-11 press items-center px-3 text-[15px] font-medium text-muted no-underline"
			>
				Developer docs
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		</div>
	</header>

	<main class="docs flex flex-col pb-[calc(5rem+env(safe-area-inset-bottom))]">
		<h1 class="mt-10 font-display text-[40px] leading-none font-bold tracking-[-0.04em]">
			How it works
		</h1>
		<p class="mt-4 leading-relaxed text-muted">
			Split Shot keeps a shared coffee pot fair, for a lab, an office, a flat or a club. Everyone
			taps the cup for each coffee they make. Beans and milk are bought from a shared pot, and when
			a bag runs out its price is split by what each person actually drank.
		</p>

		<section id="start">
			<h2>Getting started</h2>
			<p>
				One person <strong>starts a group</strong> and shares its invite link. Everyone else opens
				the link and picks a name: no account or password is needed. To put it up by the machine,
				print the <strong>poster</strong> from your Profile: its QR code joins the group, and a short
				guide to hang beside it says what to do.
			</p>
			<p>
				You can be in <strong>several groups</strong>, say your office and a tea club, and switch
				between them by tapping the group's name at the top.
			</p>
			<p>
				<strong>New phone?</strong> Open the invite link again and pick your name from the list. If you
				added an email to your profile, sign in with a 6-digit code sent to it instead: the invite link
				alone can no longer take your place.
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
				The shelf lists the beans and milk in use. Whoever buys some <strong>adds it</strong> with its
				price, and says whether it was paid with pot money or out of their own pocket. If they paid, the
				price comes back to them as credit.
			</p>
			<p>
				When a bag is empty or the milk is finished, mark it on the shelf. Its price is then
				<strong>split by what each person logged</strong> from it: if you had a quarter of the shots,
				you pay a quarter of the bag. Until then, the app shows an estimate. Marked it by mistake? You
				can reopen it within a day; after that, ask whoever runs the pot.
			</p>
			<p>
				Pour beans into a grinder's tank? An empty bag isn't finished yet: mark it <strong>
					in the grinder
				</strong>, and coffees keep counting against it until the grinder is empty. Then finish it,
				or say so when you add the next bag. When the only beans left are in the grinder, the shelf
				says it's time for a new bag.
			</p>
			<p>
				<strong>Rate the beans</strong> and say what you taste: tap the
				<strong>tasting notes</strong>
				printed on the bag, or add your own while it has fewer than five. Finished bags keep them, so
				the next buy is easier to choose.
			</p>
		</section>

		<section id="pot">
			<h2>The pot</h2>
			<p>
				The pot is the group's coffee money, kept by one person. Your <strong>balance</strong> is
				what you put in, minus what you drank. When it goes below zero, <strong>top up</strong>: pay
				the person who keeps the pot (by PayPal or however your group agrees) and record it in the
				app. It counts once they confirm they received it.
			</p>
			<p>
				Balances are always worked out from the full history, never typed in. A correction is a new
				entry that cancels the old one, so nothing is ever silently changed.
			</p>
		</section>

		<section id="league">
			<h2>The League</h2>
			<p>
				Each month crowns a <strong>top shot</strong>, the one with the most coffees, and hands out
				a few playful awards: <strong>early bird</strong>, <strong>night owl</strong>,
				<strong>snooze button</strong>,
				<strong>double trouble</strong>, <strong>latte lover</strong>,
				<strong>back-to-back</strong>,
				<strong>one and done</strong>, <strong>coffee deprived</strong> and
				<strong>comeback kid</strong>. Awards start once two people have had a coffee that month.
			</p>
			<p>
				When a month ends, its winners go into the <strong>trophy cabinet</strong>, so everyone
				keeps what they won.
			</p>
		</section>

		<section id="roles">
			<h2>Who does what</h2>
			<p>
				The <strong>owner</strong> started the group (or was handed it). They can make a new invite link,
				remove members, and hand ownership to someone else at any time, from the profile page. Before
				leaving, an owner chooses who takes over. Someone who left, or was removed, can come back with
				the invite link (or the owner brings them back) and picks up where they left off.
			</p>
			<p>
				The person who <strong>runs the pot</strong> confirms top-ups (with the amount that actually arrived),
				buys supplies with pot money and pays people back (a pay-back counts once whoever receives it
				confirms it arrived). They can hand the pot to someone else, or retire it once it's empty: the
				app shows whom to give the leftover money to.
			</p>
			<p>
				<strong>No pot?</strong> A group can also pay each other back, like Splitwise: whoever buys a
				bag is paid back by those who drink it. The Balance tab shows the fewest payments that square
				everyone, from finished bags, and a payment counts once whoever receives it confirms the amount
				that arrived. Anyone can start a pot later.
			</p>
			<p>
				<strong>Owner gone quiet?</strong> If the owner hasn't opened Split Shot for 30 days, the person
				who runs the pot can take over as owner from their profile page. If the owner ran the pot too,
				any member can take over both.
			</p>
		</section>

		<section id="privacy">
			<h2>Your data</h2>
			<p>
				Split Shot stores your display name, the last day you opened it, your taps, and the group's
				purchases and payments. An email is optional and only used to sign you in. Only the members
				of a group can see it. Leaving a group keeps the history (so the money still adds up) but
				you no longer appear as a member; a group with nobody left is deleted after 30 days. You can
				delete your account from your Profile. No cookies, no tracking.
			</p>
			<a href={resolve('/privacy')} class={[ui.link, 'self-start']}>Privacy details</a>
		</section>

		<section id="code">
			<h2>Open source</h2>
			<p>
				Split Shot is free and open source, under the AGPL-3.0. The developer docs explain how to
				run your own copy, how it is built, and how to contribute, report a problem or suggest an
				idea.
			</p>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external URL (#lib/links) -->
			<a href={DEV_DOCS} class={[ui.secondary, 'mt-2 no-underline']}>Developer docs</a>
			<p class="text-center text-sm">
				Useful to your group? Consider
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external URL (#lib/links) -->
				<a href={REPO} class="font-medium text-accent-text underline underline-offset-4">
					giving it a star
				</a>.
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
