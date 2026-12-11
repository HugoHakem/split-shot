import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import type { Database } from './database.types.js';

const url = PUBLIC_SUPABASE_URL;
const key = PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** True when the Supabase settings are present (see .env.example). */
export const supabaseConfigured = Boolean(url && key);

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
		}
	}
);
