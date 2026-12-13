import { expect, test, type Page } from '@playwright/test';

/** Start a group on a fresh phone and land on the cup. */
async function startGroup(page: Page, group: string, name: string) {
	await page.goto('/');
	await page.getByRole('link', { name: 'Start a group' }).first().click();
	await page.locator('input[name=group]').fill(group);
	await page.locator('input[name=name]').fill(name);
	await page.getByRole('button', { name: 'Create group' }).click();
	await skipWelcome(page);
}

/** New members see the welcome step (install to the home screen) once; go on to the cup. */
async function skipWelcome(page: Page) {
	await expect(page).toHaveURL(/\/welcome$/);
	await page.getByRole('link', { name: /go to my cup/ }).click();
	await expect(page).toHaveURL(/\/cup$/);
}

/** Add a bag of beans (or a carton of milk) paid from the pot. */
async function addSupply(
	page: Page,
	name: string,
	price: string,
	kind: 'beans' | 'milk' = 'beans'
) {
	await page.goto(kind === 'milk' ? '/shelf/new?kind=milk' : '/shelf/new');
	await page.getByRole('textbox', { name: 'Name' }).fill(name);
	await page.getByRole('textbox', { name: /Price/ }).fill(price);
	await page.getByRole('button', { name: kind === 'milk' ? 'Add milk' : 'Add bag' }).click();
	await expect(page).toHaveURL(/\/shelf$/);
}

test('start a group, add a bag, log and undo a coffee', async ({ page }) => {
	await startGroup(page, 'E2E Lab', 'Ada');
	await expect(page.getByText('No open bag of beans.')).toBeVisible();

	await addSupply(page, 'House blend', '18.00');
	await page.getByRole('link', { name: 'Cup' }).click();
	await expect(page.getByText('Tap the cup for a')).toBeVisible();

	await page.getByRole('button', { name: 'Log a double' }).click();
	await expect(page.getByText('a double', { exact: true })).toBeVisible();
	await expect(page.getByText('You owe')).toBeVisible();

	await page.getByRole('button', { name: 'Undo last coffee' }).click();
	await expect(page.getByText('a double', { exact: true })).toBeHidden();

	// The activity list records the bag, and the money export is offered.
	await page.getByRole('link', { name: 'Pot' }).click();
	await page.getByRole('link', { name: 'Activity and export' }).click();
	await expect(
		page.getByText(/You added House blend \(beans, £18\.00, from the pot\)/)
	).toBeVisible();
	await expect(page.getByRole('button', { name: 'Money (CSV)' })).toBeVisible();
});

test('milk needs a carton on the shelf, then is its own tap', async ({ page }) => {
	await startGroup(page, 'E2E Milk', 'Ben');
	await page.getByRole('button', { name: /Add milk/ }).click();
	await expect(page.getByText('No milk on the shelf.')).toBeVisible();

	await addSupply(page, 'Oat', '2.40', 'milk');
	await page.getByRole('link', { name: 'Cup' }).click();
	await page.getByRole('button', { name: 'Add milk (Oat)' }).click();
	await expect(page.getByText('1 milk')).toBeVisible();
});

test('a second person joins from the invite link', async ({ page, browser }) => {
	await startGroup(page, 'E2E Join', 'Cleo');
	await page.getByRole('link', { name: 'Profile and group' }).click();
	// Shown without the scheme (localhost:4173/join/…).
	const invite = (await page.locator('p.font-mono').textContent())?.trim() ?? '';
	const path = invite.slice(invite.indexOf('/join/'));
	expect(path).toMatch(/^\/join\/\w+$/);

	// Another phone: a separate browser context, so a separate anonymous account.
	const other = await browser.newContext();
	const phone = await other.newPage();
	await phone.goto(path);
	await phone.locator('input[name=name]').fill('Dev');
	await phone.getByRole('button', { name: 'Join', exact: true }).click();
	await skipWelcome(phone);
	await expect(phone.getByRole('button', { name: /E2E Join/ })).toBeVisible();
	await other.close();

	await page.reload();
	await expect(page.getByRole('heading', { name: /Members · 2/ })).toBeVisible();
});

test('one person, two groups, switched from the group name', async ({ page }) => {
	await startGroup(page, 'E2E First', 'Eve');
	await page.getByRole('button', { name: /switch group/ }).click();
	await page.getByRole('link', { name: 'Start a group' }).first().click();
	await page.locator('input[name=group]').fill('E2E Second');
	await page.locator('input[name=name]').fill('Eve');
	await page.getByRole('button', { name: 'Create group' }).click();
	await expect(page.getByRole('button', { name: /E2E Second/ })).toBeVisible();

	await page.getByRole('button', { name: /switch group/ }).click();
	await page.getByRole('button', { name: /E2E First/ }).click();
	await expect(page.getByRole('button', { name: 'E2E First: switch group' })).toBeVisible();
});

test('top up the pot, and the person running it confirms', async ({ page }) => {
	await startGroup(page, 'E2E Pot', 'Gil');
	await page.getByRole('link', { name: 'Pot' }).click();
	await page.getByRole('button', { name: '£10', exact: true }).click();
	await page.getByRole('button', { name: /I paid £10\b/ }).click();

	// Whoever starts a group runs its pot, so Gil confirms their own top-up.
	await expect(page.getByRole('heading', { name: 'To confirm · 1' })).toBeVisible();
	await page.getByRole('button', { name: 'Confirm', exact: true }).click();
	await expect(page.getByRole('heading', { name: /To confirm/ })).toBeHidden();
	await expect(page.getByText('Your credit')).toBeVisible();
});

test('a group without a pot settles up, and can start one', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'Start a group' }).first().click();
	await page.locator('input[name=group]').fill('E2E No pot');
	await page.locator('input[name=name]').fill('Kim');
	await page.getByText('We pay each other back').click();
	await page.getByRole('button', { name: 'Create group' }).click();
	await skipWelcome(page);

	await page.getByRole('link', { name: 'Balance', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Balance', exact: true })).toBeVisible();
	await expect(page.getByText('Nothing for you to pay or receive right now.')).toBeVisible();

	// Folded under Settings; asked once more before it starts.
	await page.getByRole('button', { name: /^Settings/ }).click();
	await page.getByRole('button', { name: 'Start a pot' }).click();
	await page.getByRole('button', { name: 'Start a pot' }).click();
	await expect(page.getByRole('heading', { name: 'Pot', exact: true })).toBeVisible();
});

test('finish a bag: its cost is split by what was drunk', async ({ page }) => {
	await startGroup(page, 'E2E Finish', 'Hal');
	await addSupply(page, 'Single origin', '20.00');
	await page.getByRole('link', { name: 'Cup' }).click();
	await page.getByRole('button', { name: 'Log a double' }).click();
	await expect(page.getByText('a double', { exact: true })).toBeVisible();

	// The bag is empty, but its last beans are in the grinder: it stays open, and
	// the shelf says no bag is left.
	await page.getByRole('link', { name: 'Shelf' }).click();
	await page.getByRole('button', { name: 'Bag is empty' }).click();
	await page.getByRole('button', { name: "They're in the grinder" }).click();
	await expect(page.getByRole('region', { name: 'In the grinder' })).toBeVisible();
	await expect(page.getByText('The last beans are in the grinder')).toBeVisible();

	// The grinder runs dry: now it's finished.
	await page.getByRole('button', { name: 'Grinder is empty' }).click();
	await page.getByRole('button', { name: 'Finish it' }).click();
	await expect(page.getByRole('heading', { name: 'Finished' })).toBeVisible();

	// Hal drank all of it, so Hal owes the whole bag.
	await page.getByRole('link', { name: 'Pot' }).click();
	await expect(page.getByText(/£20(\.00)?\b/).first()).toBeVisible();
});

test('leave a group', async ({ page }) => {
	await startGroup(page, 'E2E Leave', 'Ivy');
	await page.getByRole('link', { name: 'Profile and group' }).click();
	await page.getByRole('button', { name: 'Leave E2E Leave' }).click();
	await expect(page.getByText(/all square|You run the pot/)).toBeVisible();
	await page.getByRole('button', { name: 'Leave', exact: true }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('link', { name: 'Start a group' }).first()).toBeVisible();
});

test('the guide and a wrong address', async ({ page }) => {
	await page.goto('/guide');
	await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible();
	await page.goto('/no-such-page');
	await expect(page.getByRole('heading', { name: 'Nothing here' })).toBeVisible();
});
