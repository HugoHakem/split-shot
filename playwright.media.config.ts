import { defineConfig } from '@playwright/test';

/**
 * Records the app tour and the screenshots shown on the landing page, in the
 * README and in the docs (`pnpm media`). Like the end-to-end tests, it runs
 * against the production build and the local Supabase (`pnpm db:start`), but on
 * a phone-sized screen with motion on, so the pour and the latte art play.
 */
export default defineConfig({
	testMatch: '**/*.media.ts',
	workers: 1,
	timeout: 240_000,
	use: {
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 2,
		isMobile: true,
		hasTouch: true,
		locale: 'en-GB',
		colorScheme: 'light',
		reducedMotion: 'no-preference',
		baseURL: 'http://localhost:4173',
		channel: process.env.CI ? undefined : 'chrome'
	},
	webServer: {
		command: 'pnpm build && pnpm preview',
		port: 4173,
		reuseExistingServer: !process.env.CI
	}
});
