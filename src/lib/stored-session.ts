/**
 * Whether this device holds a sign-in, read straight from storage so public
 * pages can tell without loading the Supabase client (most visitors to the
 * landing page have none). supabase-js keeps it under `sb-<project>-auth-token`.
 */
export function hasStoredSession(): boolean {
	try {
		for (let i = 0; i < localStorage.length; i++) {
			if (/^sb-.+-auth-token$/.test(localStorage.key(i) ?? '')) return true;
		}
	} catch {
		// No storage: no stored sign-in either.
	}
	return false;
}
