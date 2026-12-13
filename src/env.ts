import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * Settings read at build time (see .env.example). Both values are public by design:
 * the publishable key only allows what row-level security permits.
 */
export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		static: true,
		description: "Your Supabase project's API URL, e.g. https://abcd.supabase.co"
	},
	PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
		public: true,
		static: true,
		description: 'The Supabase publishable (anon) key'
	},
	// The site's own address, for link previews: their image needs a full URL. Optional.
	PUBLIC_SITE_URL: {
		public: true,
		static: true,
		description: 'Where this copy is served, e.g. "https://coffee.example.org"',
		schema: (value) => value?.trim().replace(/\/+$/, '') || undefined
	},
	// Shown on the privacy page (/privacy). Both optional.
	PUBLIC_PRIVACY_CONTACT: {
		public: true,
		static: true,
		description: 'Who runs this copy and how to reach them, e.g. "Ada Lovelace, ada@example.org"',
		schema: (value) => value?.trim() || undefined
	},
	PUBLIC_DATA_REGION: {
		public: true,
		static: true,
		description: 'Where the Supabase project stores data, e.g. "the EU (Frankfurt)"',
		schema: (value) => value?.trim() || undefined
	}
});
