// Saves the link preview image (Open Graph) as static/og-image.png, from the
// dev-only page src/routes/dev/og. Start the dev server first (pnpm dev), then:
//   node scripts/og-image.js [http://localhost:5173]
import { chromium } from '@playwright/test';

const origin = process.argv[2] ?? 'http://localhost:5173';
// The installed Chrome, as the e2e tests use locally (playwright.config.ts).
const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });
const page = await browser.newPage({
	viewport: { width: 1200, height: 630 },
	colorScheme: 'light'
});
await page.goto(new URL('/dev/og', origin).href);
await page.locator('.card .slogan').waitFor();
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'static/og-image.png' });
await browser.close();
console.log('static/og-image.png');
