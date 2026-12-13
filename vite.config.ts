import tailwindcss from '@tailwindcss/vite';
import { withPwa } from '@vite-pwa/sveltekit';
import adapter from '@sveltejs/adapter-static';
import { defineConfig } from 'vitest/config';

// Static single-page app: every route is rendered in the browser. `200.html` is the
// fallback page served for the app's routes (see static/_redirects).
const FALLBACK = '200.html';

export default defineConfig({
	plugins: [
		tailwindcss(),
		withPwa(
			{
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				adapter: adapter({ fallback: FALLBACK })
			},
			{
				strategies: 'generateSW',
				registerType: 'autoUpdate',
				kit: { spa: true, adapterFallback: FALLBACK },
				manifest: {
					name: 'Split Shot',
					short_name: 'Split Shot',
					description:
						'Shared coffee, fairly split: log shots, top up a shared pot, split each bag by what everyone drank.',
					theme_color: '#17100C',
					background_color: '#17100C',
					display: 'standalone',
					start_url: '/',
					scope: '/',
					id: '/',
					orientation: 'portrait',
					categories: ['food', 'productivity'],
					// PNGs for installers that need them (Android, iOS); the maskable one
					// shrinks the cup into Android's safe zone so round masks keep the handle.
					icons: [
						{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
						{ src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
						{
							src: '/icon-maskable-512.png',
							sizes: '512x512',
							type: 'image/png',
							purpose: 'maskable'
						},
						{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
					],
					shortcuts: [
						{ name: 'Log a coffee', url: '/cup' },
						// The same list for every group, so the second one has to fit with or without a pot.
						{ name: 'Your balance', url: '/pot' }
					]
				},
				generateSW: {
					globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
					globIgnores: [
						// The landing page's tour and stills (static/media): loaded only when someone looks.
						'**/media/**',
						// The link preview image is for other sites, never shown in the app.
						'**/og-image.png',
						// Font files for other alphabets: still fetched when a name needs them, just
						// not downloaded ahead by everyone (Latin, with accents, is kept).
						'**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2'
					],
					// Never cache Supabase API calls: balances must always be fresh.
					navigateFallbackDenylist: [/^\/auth\//]
				}
			}
		)
	],
	test: {
		expect: { requireAssertions: true },
		include: ['src/**/*.{test,spec}.{js,ts}', 'supabase/tests/**/*.test.ts'],
		exclude: ['src/**/*.svelte.{test,spec}.{js,ts}', '**/*.e2e.ts'],
		environment: 'node'
	}
});
