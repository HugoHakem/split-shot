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

/** Scroll smoothly, as a thumb would. */
async function scrollTo(page: Page, top: number, wait = 900) {
	await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'smooth' }), top);
	await page.waitForTimeout(wait);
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
	done(
		await ana.rpc('update_pot_settings', {
			p_method: 'paypal',
			p_paypal_handle: 'thirdfloorlab',
			p_instructions: ''
		})
	);

	// ── Four other members and two months of history, written directly ──
	const SWITCH = 20; // days ago the Guji was opened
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
		const beans = ago > SWITCH ? colombia : guji;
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

	await page.goto('/cup');
	await expect(page.getByRole('button', { name: 'Log a double' })).toBeVisible();
	await cdp.send('Page.startScreencast', {
		format: 'jpeg',
		quality: 92,
		maxWidth: 780,
		maxHeight: 1688
	});
	await page.waitForTimeout(1200);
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
	await scrollTo(page, 420, 1400);

	await page.getByRole('link', { name: 'Pot' }).click();
	await page.waitForTimeout(1600);
	await shot('pot');
	await scrollTo(page, 360, 1200);

	await page.getByRole('link', { name: 'League' }).click();
	await expect(page.getByText('Trophy cabinet')).toBeVisible();
	await page.waitForTimeout(1400);
	await shot('league');
	await scrollTo(page, 700, 1300);
	await scrollTo(page, 1500, 1300);
	await scrollTo(page, 99999, 1800);

	// The ending: a stream of coffee falls from the top, the screen floods with
	// coffee from the bottom up, and it settles to dark before the loop restarts.
	// (The coffee colours are the cup illustration's.)
	await page.evaluate(() => {
		const layer = (css: string) => {
			const el = document.createElement('div');
			el.style.cssText = `position: fixed; pointer-events: none; ${css}`;
			document.body.append(el);
			return el;
		};
		const flood = layer(`inset: 0; z-index: 9998;
			background: radial-gradient(circle at 50% 100%, #c7864a 0%, #9a5a28 30%, #6b3714 60%, #2e1306 100%);
			clip-path: circle(0% at 50% 100%);
			transition: clip-path 1100ms cubic-bezier(0.4, 0, 0.2, 1)`);
		const stream = layer(`top: 0; left: calc(50% - 10px); width: 20px; height: 0; z-index: 9999;
			border-radius: 0 0 10px 10px;
			background: linear-gradient(90deg, #4a230c, #9a5a28 45%, #5a2a0e);
			transition: height 520ms cubic-bezier(0.55, 0, 1, 0.45), opacity 400ms ease`);
		const dark = layer(`inset: 0; z-index: 10000; background: #160903; opacity: 0;
			transition: opacity 800ms ease`);
		requestAnimationFrame(() => {
			stream.style.height = '100%';
			setTimeout(() => (flood.style.clipPath = 'circle(150% at 50% 100%)'), 420);
			setTimeout(() => {
				stream.style.opacity = '0';
				dark.style.opacity = '1';
			}, 1450);
		});
	});
	await page.waitForTimeout(3000);

	await cdp.send('Page.stopScreencast');
	await tour.close();
	if (frames.length < 10) throw new Error('Too few frames captured.');

	// Each frame lasts until the next one; the last for a second.
	const list = frames
		.map((f, i) => {
			const next = frames[i + 1]?.at ?? f.at + 1;
			return `file '${f.file.replace('test-results/tour/', '')}'\nduration ${(next - f.at).toFixed(3)}`;
		})
		.join('\n');
	writeFileSync(
		'test-results/tour/frames.txt',
		`${list}\nfile '${frames.at(-1)?.file.replace('test-results/tour/', '')}'\n`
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
