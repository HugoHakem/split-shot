/**
 * The app tour: a short video and a few screenshots of a lived-in group, for the
 * landing page, the README and the docs. Run with `pnpm media` (local Supabase
 * running). It starts a group on a phone, fills two months of history for four
 * other members straight into the local database, then records the tour.
 *
 * Writes static/media/ (the app serves it) and copies it to docs/public/media/.
 * The video is captured frame by frame from Chrome at the phone's pixel density
 * (Playwright's own recording is limited to CSS pixels, which looks soft).
 */
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Database } from '../src/lib/database.types.js';

const GROUP = 'Third floor lab';
const OUT = 'static/media';
const DOCS_OUT = 'docs/public/media';
const TZ = 'Europe/London';

type Tables = Database['public']['Tables'];
type Log = Tables['logs']['Insert'];

/** The local stack's address and keys, as `supabase status` prints them. */
function localStack() {
	const env = execSync('pnpm exec supabase status -o env', { encoding: 'utf8' });
	const get = (key: string) => {
		const value = env.match(new RegExp(`^${key}="?([^"\\n]*)"?`, 'm'))?.[1];
		if (!value) throw new Error(`${key} missing from supabase status: is the local stack running?`);
		return value;
	};
	return {
		url: get('API_URL'),
		publishable: get('PUBLISHABLE_KEY'),
		admin: get('SERVICE_ROLE_KEY')
	};
}

/** The same "random" history every run. */
let seed = 20261212;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const chance = (p: number) => random() < p;
const between = (a: number, b: number) => a + random() * (b - a);

/** A London wall-clock time on a given day, as an ISO timestamp. */
function at(day: Date, hours: number): string {
	const offset = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, timeZoneName: 'shortOffset' })
		.formatToParts(day)
		.find((p) => p.type === 'timeZoneName')?.value;
	const shift = Number(offset?.replace('GMT', '') || 0);
	const minutes = Math.round(hours * 60);
	return new Date(
		Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, minutes - shift * 60)
	).toISOString();
}

/** Today in London, as a UTC midnight date, and the days before it. */
function daysAgo(n: number): Date {
	const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ })
		.format(new Date())
		.split('-');
	return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d) - n));
}

async function startGroup(page: Page) {
	await page.goto('/');
	await page.getByRole('link', { name: 'Start a group' }).first().click();
	await page.locator('input[name=group]').fill(GROUP);
	await page.locator('input[name=name]').fill('Ana');
	await page.getByRole('button', { name: 'Create group' }).click();
	await expect(page).toHaveURL(/\/welcome$/);
	await page.getByRole('link', { name: /go to my cup/ }).click();
	await expect(page).toHaveURL(/\/cup$/);
}

/**
 * Glide down to the very end of the page, slowly enough to read as it passes
 * (about 450 px a second, eased at both ends), then rest there for a moment.
 */
async function scrollToEnd(page: Page, rest = 1100) {
	await page.evaluate(async () => {
		const from = scrollY;
		const distance = document.documentElement.scrollHeight - innerHeight - from;
		if (distance <= 0) return;
		const duration = Math.min(4200, Math.max(900, distance / 0.45));
		const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
		await new Promise<void>((done) => {
			const start = performance.now();
			const step = (now: number) => {
				const k = Math.min(1, (now - start) / duration);
				scrollTo(0, from + distance * ease(k));
				if (k < 1) requestAnimationFrame(step);
				else done();
			};
			requestAnimationFrame(step);
		});
	});
	await page.waitForTimeout(rest);
}

test('record the app tour', async ({ browser }) => {
	const stack = localStack();
	const admin = createClient<Database>(stack.url, stack.admin, {
		auth: { persistSession: false }
	});

	// ── Ana starts the group on her phone ──
	const setup = await browser.newContext();
	const phone = await setup.newPage();
	await startGroup(phone);
	const token = await phone.evaluate(() => {
		const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
		return (JSON.parse(localStorage.getItem(key ?? '') ?? '{}') as { access_token?: string })
			.access_token;
	});
	const { data: group } = await admin
		.from('groups')
		.select('id')
		.eq('name', GROUP)
		.order('created_at', { ascending: false })
		.limit(1)
		.single();
	if (!token || !group) throw new Error('The group was not created.');
	const ana = createClient<Database>(stack.url, stack.publishable, {
		auth: { persistSession: false },
		global: { headers: { Authorization: `Bearer ${token}`, 'x-group-id': group.id } }
	});
	/** A write that must succeed. */
	const done = ({ error }: { error: unknown }) => {
		if (error) throw error instanceof Error ? error : new Error(JSON.stringify(error));
	};
	/** A read (or a write that returns something) that must succeed. */
	const ok = <T>(result: { data: T; error: unknown }): NonNullable<T> => {
		done(result);
		if (result.data === null || result.data === undefined) throw new Error('No data returned.');
		return result.data;
	};

	// The shelf, as Ana: an older bag and milk (finished below) and the ones in use.
	const supply = async (
		kind: 'beans' | 'milk',
		name: string,
		size: number,
		cents: number,
		roaster?: string,
		origin?: string
	) =>
		ok(
			await ana.rpc('add_supply', {
				p_kind: kind,
				p_name: name,
				p_size: size,
				p_price_cents: cents,
				p_roaster: roaster,
				p_origin: origin
			})
		);
	const colombia = await supply('beans', 'Colombia Huila', 1000, 2400, 'Pact', 'Colombia');
	const whole = await supply('milk', 'Whole', 2000, 180);
	const guji = await supply('beans', 'Ethiopia Guji', 1000, 2800, 'Square Mile', 'Ethiopia');
	const oat = await supply('milk', 'Oat', 2000, 380);
	// A second bag open beside the Guji, so the cup shows how to pick between them.
	const kenya = await supply('beans', 'Kenya Kiambu', 500, 1650, 'Origin', 'Kenya');
	done(
		await ana.rpc('update_pot_settings', {
			p_method: 'paypal',
			p_paypal_handle: 'thirdfloorlab',
			p_instructions: ''
		})
	);

	// ── Four other members and two months of history, written directly ──
	const SWITCH = 20; // days ago the Guji was opened
	const SECOND = 8; // and the Kenya beside it
	const SWITCH_MILK = 5; // and the oat milk
	const START = 62;
	done(
		await admin
			.from('groups')
			.update({ created_at: at(daysAgo(START + 3), 9) })
			.eq('id', group.id)
	);
	done(
		await admin
			.from('participants')
			.update({ joined_at: at(daysAgo(START + 3), 9) })
			.eq('group_id', group.id)
	);
	for (const [id, ago] of [
		[colombia, START],
		[whole, START],
		[guji, SWITCH],
		[kenya, SECOND],
		[oat, SWITCH_MILK]
	] as const)
		done(
			await admin
				.from('supplies')
				.update({ opened_at: at(daysAgo(ago), 8) })
				.eq('id', id)
		);

	const people = ok(
		await admin
			.from('participants')
			.insert(
				['Ben', 'Chloé', 'Dev', 'Eli'].map((display_name) => ({
					group_id: group.id,
					kind: 'member',
					display_name,
					joined_at: at(daysAgo(START + 2), 9)
				}))
			)
			.select('id, display_name')
	);
	const anaId = ok(
		await admin
			.from('participants')
			.select('id')
			.eq('group_id', group.id)
			.eq('display_name', 'Ana')
			.single()
	).id;
	const id = (name: string) => people.find((p) => p.display_name === name)?.id ?? '';

	const logs: Log[] = [];
	for (let ago = START; ago >= 1; ago--) {
		const day = daysAgo(ago);
		if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
		const beans = ago > SWITCH ? colombia : ago <= SECOND && chance(0.4) ? kenya : guji;
		const milk = ago > SWITCH_MILK ? whole : oat;
		const coffee = (who: string, hours: number, units: 1 | 2 = 1) =>
			logs.push({
				group_id: group.id,
				participant_id: who,
				kind: 'coffee',
				supply_id: beans,
				units,
				logged_at: at(day, hours)
			});
		const withMilk = (who: string, hours: number) =>
			logs.push({
				group_id: group.id,
				participant_id: who,
				kind: 'milk',
				supply_id: milk,
				units: 1,
				logged_at: at(day, hours + 0.02)
			});

		// Ana: in early, a second one some afternoons.
		if (chance(0.9)) coffee(anaId, between(7.6, 8.3), chance(0.3) ? 2 : 1);
		if (chance(0.3)) coffee(anaId, between(13.5, 14.5));
		// Ben: late mornings, doubles, and a second coffee hot on the heels of the first now and then.
		if (ago === 3 || chance(0.85)) {
			const first = between(10.4, 11.4);
			coffee(id('Ben'), first, chance(0.5) ? 2 : 1);
			// (and always on the third day before today, so this month has a Back-to-back)
			coffee(id('Ben'), ago === 3 || chance(0.15) ? first + between(0.05, 0.1) : between(15, 16));
		}
		// Chloé: always with milk.
		for (const hours of chance(0.4) ? [between(9, 9.6), between(14, 15)] : [between(9, 9.6)])
			if (chance(0.85)) {
				coffee(id('Chloé'), hours);
				withMilk(id('Chloé'), hours);
			}
		// Dev: away for a few weeks.
		if ((ago > 40 || ago < 9) && chance(0.6)) coffee(id('Dev'), between(9.2, 10));
		// Eli: one a day, sometimes late in the evening.
		if (chance(0.8)) coffee(id('Eli'), chance(0.15) ? between(19, 21.5) : between(12.3, 13));
	}
	done(await admin.from('logs').insert(logs));

	// The old bag and milk are done; the pot got some top-ups along the way.
	done(await ana.rpc('finish_supply', { p_supply: colombia }));
	done(await ana.rpc('finish_supply', { p_supply: whole }));
	const pot = ok(
		await admin
			.from('participants')
			.select('id')
			.eq('group_id', group.id)
			.eq('kind', 'pot')
			.single()
	).id;
	for (const [who, cents, ago] of [
		[anaId, 2000, 50],
		[id('Ben'), 2500, 45],
		[id('Chloé'), 1500, 30],
		[id('Eli'), 1000, 25],
		[id('Ben'), 2000, 12],
		[id('Chloé'), 1500, 6]
	] as const) {
		const entry = ok(
			await admin
				.from('entries')
				.insert({
					group_id: group.id,
					kind: 'top_up',
					paid_by: who,
					amount_cents: cents,
					method: 'paypal',
					status: 'confirmed',
					created_by: who,
					created_at: at(daysAgo(ago), 12),
					decided_by: anaId,
					decided_at: at(daysAgo(ago), 18)
				})
				.select('id')
				.single()
		);
		done(
			await admin
				.from('entry_shares')
				.insert({ entry_id: entry.id, participant_id: pot, shares: 1 })
		);
	}

	// What people think of the beans.
	done(
		await admin.from('bean_votes').insert([
			{ supply_id: guji, participant_id: id('Ben'), rating: 5 },
			{ supply_id: guji, participant_id: id('Chloé'), rating: 4 },
			{ supply_id: colombia, participant_id: id('Ben'), rating: 3 },
			{ supply_id: colombia, participant_id: id('Eli'), rating: 4 }
		])
	);
	// A bag's notes come first (printed on it, or added by a member); people then pick them.
	done(
		await admin.from('bag_notes').insert([
			{ supply_id: guji, note: 'chocolate', on_bag: true, added_by: anaId },
			{ supply_id: guji, note: 'blueberry jam', on_bag: true, added_by: anaId },
			{ supply_id: kenya, note: 'blackcurrant', on_bag: true, added_by: anaId },
			{ supply_id: kenya, note: 'grapefruit', on_bag: true, added_by: anaId },
			{ supply_id: guji, note: 'floral', on_bag: false, added_by: id('Eli') },
			{ supply_id: colombia, note: 'nutty', on_bag: true, added_by: anaId },
			{ supply_id: colombia, note: 'caramel', on_bag: true, added_by: anaId }
		])
	);
	done(
		await admin.from('bean_notes').insert([
			{ supply_id: guji, participant_id: id('Ben'), note: 'chocolate' },
			{ supply_id: guji, participant_id: id('Chloé'), note: 'chocolate' },
			{ supply_id: guji, participant_id: id('Chloé'), note: 'blueberry jam' },
			{ supply_id: guji, participant_id: id('Eli'), note: 'floral' },
			{ supply_id: colombia, participant_id: id('Ben'), note: 'nutty' },
			{ supply_id: colombia, participant_id: id('Eli'), note: 'caramel' }
		])
	);
	done(await ana.rpc('rate_bean_bag', { p_bag: guji, p_rating: 5 }));

	const state = await setup.storageState();
	await setup.close();

	// ── The tour, recorded ──
	rmSync('test-results/tour', { recursive: true, force: true });
	mkdirSync('test-results/tour/frames', { recursive: true });
	const tour = await browser.newContext({ storageState: state });
	const page = await tour.newPage();
	// Chrome sends a frame whenever the screen changes, with its time.
	const cdp = await tour.newCDPSession(page);
	const frames: { file: string; at: number }[] = [];
	cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
		const file = `test-results/tour/frames/${String(frames.length).padStart(5, '0')}.jpg`;
		writeFileSync(file, Buffer.from(data, 'base64'));
		frames.push({ file, at: metadata.timestamp ?? Date.now() / 1000 });
		void cdp.send('Page.screencastFrameAck', { sessionId });
	});
	const shots: string[] = [];
	const shot = async (name: string) => {
		await page.screenshot({ path: `test-results/tour/${name}.png` });
		shots.push(name);
	};

	// It opens on the loading screen (the wordmark pouring): locally the database
	// answers at once, so hold its replies back for a moment.
	const holdUntil = Date.now() + 2600;
	await page.route(`${stack.url}/**`, async (route) => {
		const wait = holdUntil - Date.now();
		if (wait > 0) await new Promise((r) => setTimeout(r, wait));
		await route.continue();
	});
	await cdp.send('Page.startScreencast', {
		format: 'jpeg',
		quality: 92,
		maxWidth: 780,
		maxHeight: 1688
	});
	await page.goto('/cup');
	await page.locator('.loading').waitFor();
	// The video starts with the wordmark's fade-in (its first frame is all but the
	// empty light screen; the one before may still be the blank page). The ending
	// fills the screen with the same light colour, so the loop closes without a cut.
	const firstFrame = frames.length;
	await page.waitForTimeout(400); // its fade-in
	await expect(page.getByRole('button', { name: 'Log a double' })).toBeVisible();
	await page.unrouteAll();
	await page.waitForTimeout(1000);
	// Two bags open: a tap on the bag's name swaps to the other one.
	await page.getByRole('button', { name: /^Beans:/ }).click();
	await page.waitForTimeout(1300);
	await page.getByRole('button', { name: 'Log a double' }).click();
	await page.waitForTimeout(3200);
	await page.getByRole('button', { name: 'Add milk (Oat)' }).click();
	await page.waitForTimeout(2800);
	await shot('cup');
	await page.waitForTimeout(600);

	await page.getByRole('link', { name: 'Shelf' }).click();
	await expect(page.getByRole('heading', { name: 'Ethiopia Guji' })).toBeVisible();
	await page.waitForTimeout(1200);
	await shot('shelf');
	await scrollToEnd(page);

	await page.getByRole('link', { name: 'Pot' }).click();
	await page.waitForTimeout(1600);
	await shot('pot');
	// It fits on the screen: a moment to read it, no scrolling.
	await page.waitForTimeout(1600);

	await page.getByRole('link', { name: 'League' }).click();
	await expect(page.getByText('Trophy cabinet')).toBeVisible();
	await page.waitForTimeout(1400);
	await shot('league');
	await scrollToEnd(page, 1300);

	// The ending: a stream of coffee falls from the top and fills the screen from
	// the bottom up, as one shape (the stream runs into the rising surface), then
	// it settles to dark before the loop restarts. (The colours are the cup's.)
	await page.evaluate(() => {
		const W = innerWidth;
		const H = innerHeight;
		const NS = 'http://www.w3.org/2000/svg';
		const svg = document.createElementNS(NS, 'svg');
		svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
		svg.style.cssText =
			'position: fixed; inset: 0; width: 100%; height: 100%; z-index: 9999; pointer-events: none';
		svg.innerHTML = `
			<defs>
				<linearGradient id="end-coffee" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${H}">
					<stop offset="0" stop-color="#4a230c" />
					<stop offset="0.45" stop-color="#7a4119" />
					<stop offset="0.8" stop-color="#9a5a28" />
					<stop offset="1" stop-color="#b9763c" />
				</linearGradient>
				<linearGradient id="end-sheen" x1="0" y1="0" x2="1" y2="0">
					<stop offset="0" stop-color="#fff" stop-opacity="0" />
					<stop offset="0.45" stop-color="#ffe2b8" stop-opacity="0.35" />
					<stop offset="1" stop-color="#fff" stop-opacity="0" />
				</linearGradient>
			</defs>
			<path id="end-pour" fill="url(#end-coffee)" />
			<rect id="end-dark" width="${W}" height="${H}" fill="#160903" opacity="0" />`;
		document.body.append(svg);
		const pour = svg.querySelector('#end-pour') as SVGPathElement;
		const dark = svg.querySelector('#end-dark') as SVGRectElement;

		const cx = W / 2;
		const FALL = 380; // the stream reaches the bottom
		const FILL = 950; // then the surface rises to the top
		const DARK = 450;
		const easeIn = (x: number) => x * x * x;
		const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

		const draw = (t: number) => {
			const half = 9 + 5 * Math.min(1, Math.max(0, (t - FALL) / FILL)); // the stream thickens a little
			if (t < FALL) {
				// Falling: a stream with a round tip.
				const tip = H * easeIn(t / FALL);
				pour.setAttribute(
					'd',
					`M${cx - half} 0 V${Math.max(0, tip - half)} A${half} ${half} 0 0 0 ${cx + half} ${Math.max(0, tip - half)} V0 Z`
				);
				return;
			}
			// Filling: the surface rises with a gentle wave, and where the stream meets
			// it the coffee heaps up into a mound, so stream and surface are one shape.
			const k = Math.min(1, (t - FALL) / FILL);
			const surface = H - (H + 60) * easeInOut(k);
			const mound = 26 * (1 - k * 0.6);
			const spread = 46;
			const wave = (x: number) => 5 * Math.sin(x / 38 + t / 140) * (1 - k);
			let d = `M${cx - half} 0 V${surface - mound} `;
			d += `C${cx - half} ${surface - mound * 0.35} ${cx - spread * 0.6} ${surface} ${cx - spread} ${surface + wave(cx - spread)} `;
			for (let x = cx - spread - 12; x > 0; x -= 12) d += `L${x} ${surface + wave(x)} `;
			d += `L0 ${surface + wave(0)} V${H} H${W} V${surface + wave(W)} `;
			for (let x = W - 12; x > cx + spread; x -= 12) d += `L${x} ${surface + wave(x)} `;
			d += `L${cx + spread} ${surface + wave(cx + spread)} `;
			d += `C${cx + spread * 0.6} ${surface} ${cx + half} ${surface - mound * 0.35} ${cx + half} ${surface - mound} V0 Z`;
			pour.setAttribute('d', d);
		};

		const start = performance.now();
		const frame = (now: number) => {
			const t = now - start;
			draw(Math.min(t, FALL + FILL));
			if (t > FALL + FILL)
				dark.setAttribute('opacity', String(Math.min(1, (t - FALL - FILL) / DARK)));
			if (t < FALL + FILL + DARK) requestAnimationFrame(frame);
		};
		requestAnimationFrame(frame);
	});
	await page.waitForTimeout(2050);

	// On the dark, the slogan is written in, light on dark, line by line. Then
	// the camera dives into its full stop until the light fills the screen: the
	// app's own background, where the loop starts again with the wordmark.
	await page.evaluate(async () => {
		const light = getComputedStyle(document.documentElement).getPropertyValue('--c-bg').trim();
		const layer = document.createElement('div');
		layer.style.cssText =
			'position: fixed; inset: 0; z-index: 10000; display: grid; place-items: center; pointer-events: none';
		const words = document.createElement('p');
		words.style.cssText = `margin: 0; font-family: var(--font-display); font-weight: 700; font-size: 46px; line-height: 1.04; letter-spacing: -0.035em; text-align: center; color: ${light}`;
		words.innerHTML =
			'<span class="end-line">Shared coffee,</span><span class="end-line">fairly split<span class="end-stop">.</span><span class="end-base"></span></span>';
		layer.append(words);
		document.body.append(layer);
		await document.fonts.ready;
		const lines = [...words.querySelectorAll<HTMLElement>('.end-line')];
		for (const line of lines) {
			// A soft edge sweeping left to right, as if written: the mask is two and a
			// half lines wide, opaque on its first part, fading over the next.
			line.style.cssText =
				'display: block; mask-image: linear-gradient(90deg, #000 40%, transparent 60%); mask-size: 250% 100%; mask-repeat: no-repeat; mask-position: 100% 0';
		}
		const base = words.querySelector<HTMLElement>('.end-base');
		if (base) base.style.cssText = 'display: inline-block; width: 0; height: 0';

		const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
		const write = (line: HTMLElement) =>
			line.animate(
				[
					{ maskPosition: '100% 0', filter: 'blur(3px)', transform: 'translateY(4px)' },
					{ maskPosition: '0% 0', filter: 'blur(0)', transform: 'none' }
				],
				{ duration: 1000, easing: 'cubic-bezier(0.45, 0.05, 0.35, 1)', fill: 'both' }
			).finished;
		await wait(250);
		void write(lines[0]);
		await wait(620);
		await write(lines[1]);
		await wait(1100);

		// Where the full stop's ink is: its glyph box from the font's own metrics,
		// placed on the line's baseline (the empty inline box after it sits on it).
		const stop = words.querySelector<HTMLElement>('.end-stop');
		if (!stop || !base) return;
		const ctx = document.createElement('canvas').getContext('2d');
		if (!ctx) return;
		ctx.font = getComputedStyle(stop).font;
		const m = ctx.measureText('.');
		const left = stop.getBoundingClientRect().left;
		const baseline = base.getBoundingClientRect().bottom;
		const cx = left + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
		const cy = baseline + (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2;
		const half = Math.min(
			(m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 2,
			(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 2
		);
		const box = words.getBoundingClientRect();
		words.style.transformOrigin = `${cx - box.left}px ${cy - box.top}px`;
		// Big enough for the dot to cover the far corner of the screen.
		const reach = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
		const end = (reach / half) * 1.15;
		// Scaled each frame (rather than as one compositor animation) so the text
		// stays sharp as it grows; exponential, so the dive feels even.
		const DIVE = 1150;
		const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
		await new Promise<void>((done) => {
			const start = performance.now();
			const step = (now: number) => {
				const k = Math.min(1, (now - start) / DIVE);
				words.style.transform = `scale(${end ** ease(k)})`;
				if (k < 1) requestAnimationFrame(step);
				else done();
			};
			requestAnimationFrame(step);
		});
		layer.style.background = light;
		words.remove();
	});
	await page.waitForTimeout(100);

	await cdp.send('Page.stopScreencast');
	await tour.close();
	if (frames.length < 10) throw new Error('Too few frames captured.');

	// Each frame lasts until the next one; the last (the light screen) briefly,
	// so the loop restarts straight into the wordmark.
	const shown = frames.slice(firstFrame);
	const list = shown
		.map((f, i) => {
			const next = shown[i + 1]?.at ?? f.at;
			// The empty light screen at either end of the loop: a beat, not a pause.
			const lasts = i === 0 || i === shown.length - 1 ? 0.25 : next - f.at;
			return `file '${f.file.replace('test-results/tour/', '')}'\nduration ${lasts.toFixed(3)}`;
		})
		.join('\n');
	writeFileSync(
		'test-results/tour/frames.txt',
		`${list}\nfile '${shown.at(-1)?.file.replace('test-results/tour/', '')}'\n`
	);

	// ── Into the formats the pages use: MP4 for every phone, WebP stills ──
	rmSync(OUT, { recursive: true, force: true });
	mkdirSync(OUT, { recursive: true });
	execFileSync('ffmpeg', [
		...[
			'-y',
			'-loglevel',
			'error',
			'-f',
			'concat',
			'-safe',
			'0',
			'-i',
			'test-results/tour/frames.txt'
		],
		...[
			'-vf',
			'fps=30,scale=780:-2',
			'-c:v',
			'libx264',
			'-pix_fmt',
			'yuv420p',
			'-crf',
			'27',
			'-preset',
			'slow'
		],
		...['-movflags', '+faststart', '-an', `${OUT}/tour.mp4`]
	]);
	for (const name of shots)
		execFileSync('ffmpeg', [
			...['-y', '-loglevel', 'error', '-i', `test-results/tour/${name}.png`],
			...['-quality', '82', `${OUT}/${name}.webp`]
		]);

	rmSync(DOCS_OUT, { recursive: true, force: true });
	mkdirSync(DOCS_OUT, { recursive: true });
	for (const file of readdirSync(OUT)) copyFileSync(`${OUT}/${file}`, `${DOCS_OUT}/${file}`);

	// Leave the local database as it was: the demo group goes.
	done(
		await admin
			.from('groups')
			.update({ deleted_at: at(daysAgo(40), 9) })
			.eq('id', group.id)
	);
});
