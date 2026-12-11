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
	}
});
