I am trying to understand what framework to use to build web-apps (eventually packageable into proper apps later) 
I guess Astro is not the best framework for that?

You're right: Astro isn't the best fit. It's built for content-heavy sites like blogs, docs and marketing pages, where most of the page is static HTML with a few interactive "islands". You can build an app with it, but you'd be working against its design.

For app-like web apps that you want to package later, the usual choice is:

UI layer: React, Svelte or Vue, built with Vite as a single-page app. Svelte is the easiest to learn and stays small. React has the biggest ecosystem of components, libraries and examples.
Meta-framework (optional): SvelteKit or React Router/Remix if you want routing and structure. Use static or SPA mode so the output is plain files.
Packaging:
Tauri for desktop (and mobile since v2). It produces small binaries and uses the system webview, with a Rust backend.
Electron is heavier but very mature, with Node on the backend.
Capacitor wraps the app for iOS and Android.

One practical tip: stay away from server-heavy setups such as Next.js with server components or API routes if packaging is the end goal. Tauri and Capacitor want a static bundle, so anything that needs a running Node server has to be rewritten. A Vite SPA, with or without SvelteKit's static adapter, moves into Tauri with almost no changes.

A good default is Svelte (or React) + Vite + Tauri. What kind of app do you have in mind? If it's mostly a front end for Python analysis code, the setup changes a bit, for example a Python backend run as a sidecar process.

The kind of app I have in mind is a "tricount" equivalent but for coffee. User log their coffee intake and it redistribute the cost of the original coffee bean purchase. Additionally individual user can by coffee bag and make it available to it's group of people, every time rebalancing the cost. When a coffee bag is gone it can be registered as such. Additionally people can rate their coffee whether they enjoy the bag, register tasting notes etc... maybe there are other use cas I haven't thought about but this is overall the objective

That changes the picture a bit. The hardest part of this app isn't the UI framework, it's that several people share the same data. You'll need accounts, groups, a shared database and sync, and that choice matters more than React vs Svelte.

Suggested stack

Frontend: SvelteKit (or React + Vite) in SPA mode.
Backend: a backend-as-a-service, so you don't have to write a server:
Supabase: Postgres, auth and row-level security, which fits "users only see their group's data" well. It has a generous free tier.
PocketBase: a single self-hostable binary, very simple. It's a good fit if you want to run it on a cheap VPS yourself.
Packaging: start as a PWA. People can install it to their phone's home screen, with no app store needed, and that's probably all you'll ever need. If you later want store apps, wrap it with Capacitor. Tauri matters less here because this is mainly a phone app, used while standing at the coffee machine.

One design point to settle early: how is the cost split? Two options:

Settle when the bag is finished: cost per cup = bag price ÷ total cups logged from that bag. This is exact, but balances only update when a bag runs out.
Estimate as you go: assume ~15 g per cup and charge cups against the bag as they're logged, then correct everyone when the bag is marked empty. Balances stay live, with a small adjustment at the end.

Option 2 probably feels better to use.

Use cases you might add

A QR code on the coffee machine that logs a cup in one tap. This is likely the feature that decides whether people actually use the app.
"Settle up" with the fewest payments needed, the way Tricount does it.
Low-stock alerts, plus "who's buying next?" based on who owes the most.
Per-bag details (roaster, origin, roast date, brew method) linked to ratings, so the group can see which roasters it likes best.
Different cup sizes (espresso vs. a big filter mug) charged by grams rather than by cup.

Want me to sketch the data model (users, groups, bags, cups, ratings, settlements) or scaffold a starter project?

Option 1 would be the goal and we can also have an estimate given some heuristic of the coffee dose (machine are quite standard there is single shot or double shot) So the cost is effectively redistributed when the bag is retired, but estimate help having a glimpse of our coffee cost and when someone is leaving before the bag is finished, they need first to reimburse (with the estimated cost) and then can leave.

That works, and it keeps the model clean. Here's how the pieces fit together.

Core rule: count cups in shot units (single = 1, double = 2). Each bag has a price, and when it's retired:

cost per unit = bag price ÷ total units logged from that bag

Each person owes the buyer their units × cost per unit.

Live estimate: before the bag is retired, use expected units = bag weight ÷ grams per single shot (for example 250 g ÷ 8 g ≈ 31 units). That gives a running "you've used about £X so far" for each person. Later you can improve the heuristic by learning each group's real yield from past bags.

Someone leaving mid-bag: they pay their units × the estimated cost, and their share is then frozen. When the bag is retired, the remaining people split what's left:

remaining cost per unit = (price − amount already paid by leavers) ÷ units of the remaining people

For example: a £20 bag with an estimate of 31 units, so about £0.65 per unit. Alice leaves after 6 units and pays £3.87. The bag is retired at 28 units in total, so the other 22 units share £16.13, about £0.73 each. The others absorb the difference between the estimate and the real yield, which seems fair because they're the ones who stayed.

Implementation tip: treat it as a ledger. Logged cups, purchases, payments and bag retirements are immutable events, and balances are always calculated from them rather than stored. This makes corrections easy (deleting a wrongly logged cup just recalculates everything), gives you a full history for free, and fits Supabase/Postgres well.

Edge cases to decide:

A cup logged by mistake after the bag is retired: block it, or reopen the bag?
Two bags open at the same time: the user picks a bag when logging, with the most recently opened as the default.
A leaver who comes back: they simply rejoin as a new member.

Next step could be the data model (tables for groups, members, bags, cups, payments) with the settlement logic. Want me to write that up?

Backend I agree with Supabase, for fronted which should I use, which is more modern ?
Also what about deployment?

Frontend: go with SvelteKit (Svelte 5). It's the more modern of the two in design. It's compiled, has no virtual DOM, and its reactivity (runes, i.e. signals) means much less boilerplate than React hooks. It's also very pleasant for a solo side project. SvelteKit 3 came out on October 2, 2026, so start a new project on v3.
netlify

React (with React Router or TanStack Router) is the "safer" choice. It has a far bigger ecosystem, many more UI component libraries, and AI assistants write it more reliably. Svelte 5 is fairly new, and assistants sometimes mix in the old Svelte 4 syntax. For an app this size, though, Svelte's ecosystem is plenty: Supabase's JS client works the same with either.

Deployment

Frontend: build SvelteKit with adapter-static (SPA mode) and host it for free on Cloudflare Pages, Netlify or Vercel. Connect the GitHub repo and every push deploys automatically. Cloudflare Pages is my pick, with generous limits and fast delivery to European users.
Backend: hosted Supabase, free plan. One caveat: Supabase pauses free-plan projects that show low activity over a 7-day period, though you can restore the project later with no data lost. Daily coffee logging should keep it active, but holidays like Christmas might not. If it does get paused, a weekly GitHub Actions ping prevents it.
supabase
github
Domain (optional): about £10 a year if you want something nicer than *.pages.dev.
PWA: add @vite-pwa/sveltekit so people can install it to their home screen.

The total cost is £0 to start. If the app grows, Supabase Pro removes the pausing.

For the design is their some skills or thing I should give to my claude code setup?

Yes. A few additions would help a lot for this stack:

The official frontend-design plugin. This is the main one for design. It's an Anthropic-authored plugin in the claude-plugins-official marketplace, it ships a single skill, and Claude uses it automatically on frontend work. To install it, run /plugin install frontend-design@claude-plugins-official and then /reload-plugins. It works on taste (typography, hierarchy, avoiding the generic "AI app" look), not on whether the code works. Avoid the many third-party copies with the same name and stick to the official one.
dev
The Svelte MCP server (official). It gives Claude the current Svelte 5 / SvelteKit docs and an autofixer. This fixes the issue I mentioned of Claude falling back to old Svelte 4 syntax.
The Supabase MCP server (official). Claude can then read your schema, write migrations and check row-level security policies directly. Point it at a dev project rather than anything holding real data.
Playwright MCP. Claude can open the app in a browser and take screenshots, so it can check its own UI work. Set the viewport to phone size, since that's how people will use the app.
A short CLAUDE.md in the repo, for example:
Stack: SvelteKit 3 (SPA, adapter-static), Svelte 5 runes only, Supabase, PWA
Mobile-first, one-handed use, logging a cup in ≤2 taps
Balances always calculated from the event ledger, never stored
A short design brief: the mood, colours and feel you want (warm coffee tones, playful vs. minimal)

One more tip: decide on the look before coding. I can mock up the main screens here (group balance, log a cup, bag detail with tasting notes) so you can iterate on the design, then give Claude Code the result as the reference.

Yes let's try

Coffee split app screens
Claude Design
·Only you

I've made three phone screens on a canvas you can open, edit and click through. They link to each other, so in Play mode you can go home → bag → finish → back.

Home: your running estimated share, big Single and Double buttons with the bag they draw from, open bags with progress bars, and recent activity.
Bag detail: price, weight and the estimated cost per unit; who has used how many units, with Tom marked as "left · paid"; tasting notes and ratings; and the Mark bag as finished button.
Bag finished: the estimated vs final cost per unit, the exact split with Tom's share kept at his estimate, and the fewest payments needed to settle up.

The sample numbers follow the rules we agreed. A £18.50 bag was estimated at about 31 units but gave only 28, so the final cost is £0.67 per unit instead of £0.60. Tom's £1.19 is taken off before the rest is split.

For the look I went with warm off-white paper, an espresso-dark card for money, one burnt-orange accent, Space Grotesk headings and monospaced figures for amounts. I checked by reading the layout code rather than viewing it on screen, and everything fits the phone frame. The home screen is quite full, though, so a fourth item there would mean scrolling.

Once you like the direction, export the screens or take screenshots and put them in the repo as the visual reference for Claude Code.

How about a coffee leaderboard ? 
Also it doesn't feel very unique neither is appealing so far and very generic. It may also feel like a lot of information

Coffee split app screens
Claude Design
·Only you

I've added a new design direction called Crema as a separate page on the same canvas, and kept v1 on its own page so you can compare.

What changed

Home is just a cup. You see your shot count for the month in large type, then a top-down coffee cup that you tap to log a shot, with a Single/Double switch below it. The only other thing on the screen is the current bag. Balances and history are off the home screen.
League (new). This month's leader gets a big card with a fun title ("Human espresso machine"), the rest of the group is ranked below with bars, and there are three awards: Most generous (bought the most bags), Best taste (their bags are rated highest) and Early bird (first shot of the day).
Bag shows a drawn coffee bag with a level gauge and one big line, "~12 shots left". It has tap-to-rate stars and tasting-note chips.
Bag empty comes down to a single message: "You owe Marta £5.99", with a Mark as paid button. The full split is hidden behind a link.

The look is a dark espresso background with one crema accent and Bricolage Grotesque for the big numbers. It's meant to feel like an object you use rather than a finance app.

The Home, Bag and Bag empty screens work in Play mode: tapping the cup adds shots, and stars, chips, Mark as paid and the split link all respond. I checked the sizes by reading the layout code rather than rendering it; everything fits the phone frame.

If you want to push the League further, you could add streaks or a monthly reset with a winner's badge.

Crema page

I like that better. Maybe we can imagine having a dark/light version
For the centered button, it would be nice to make it feel like actual coffee crema with animation when clicking on it

Coffee split app screens
Claude Design
·Only you

The Crema page now has a dark row and a light row, and the cup on the home screen behaves more like real crema.

The crema

When idle: the crema is a tiger-striped gradient from pale to dark, with a soft swirl that slowly rotates. A few tiny bubbles catch the light, and the surface rises and falls very slightly.
When you tap it: a dark espresso bloom opens from the centre and then fades. A thin ring ripples out to the rim, and the crema starts dark and goes back to its golden colour over about a second. A "+2" or "+1" floats up above the cup and the count goes up.
If the phone is set to reduce motion, the animation turns off.

Dark and light

The light row has foamy off-white backgrounds, a white porcelain cup and a deeper caramel accent so text on it stays readable. Everything else is the same as the dark version.
Every screen also has a theme option in its Tweaks panel, so you can switch any single board between dark and light.

To try the animation, play the Cup board in either row and tap the cup a few times. Two things to know: the animation is built with plain CSS, so it's easy to give Claude Code as-is. And I couldn't watch it run from here, so I've only checked the code; tell me if the timing feels too slow or too busy.

Crema page