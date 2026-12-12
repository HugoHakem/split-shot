import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import { activeGroup } from './active-group.js';
import type { Database } from './database.types.js';

const url = PUBLIC_SUPABASE_URL;
const key = PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** True when the Supabase settings are present (see .env.example). */
export const supabaseConfigured = Boolean(url && key);

/** Database requests name the group this tab is looking at (active-group.ts). */
const withGroup: typeof fetch = (input, init) => {
	const group = activeGroup();
	const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
	if (!group || !url.includes('/rest/v1/')) return fetch(input, init);
	const headers = new Headers(init?.headers);
	headers.set('x-group-id', group);
	return fetch(input, { ...init, headers });
};

/**
 * The single browser client. Sessions persist in local storage so people stay
 * signed in between visits; row-level security in the database decides what
 * each user can read and write.
 */
export const supabase = createClient<Database>(
	url || 'http://localhost:54321',
	key || 'missing-key',
	{
		auth: {
			persistSession: true,
			autoRefreshToken: true,
			detectSessionInUrl: true,
			flowType: 'pkce'
		},
		global: { fetch: withGroup }
	}
);
