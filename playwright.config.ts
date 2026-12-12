import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests on a phone-sized screen, against the production build and
 * the local Supabase (`pnpm db:start`, with `.env.local` pointing at it).
 * Reduced motion, so the cup's animations don't slow the tests down.
 */
export default defineConfig({
	testMatch: '**/*.e2e.{ts,js}',
	workers: 1,
	use: {
		...devices['Pixel 7'],
		// A British phone: new groups default to pounds (from the browser's region),
		// which the money assertions expect.
		locale: 'en-GB',
		baseURL: 'http://localhost:4173',
		reducedMotion: 'reduce',
		// Locally, the installed Google Chrome; CI installs Playwright's own browser.
		channel: process.env.CI ? undefined : 'chrome'
	},
	webServer: {
		command: 'pnpm build && pnpm preview',
		port: 4173,
		reuseExistingServer: !process.env.CI
	}
});
