import type { Session } from '@supabase/supabase-js';
import { supabase, supabaseConfigured } from './supabase.js';

/** Reactive auth state shared by the whole app. */
class SessionState {
	session = $state<Session | null>(null);
	ready = $state(false);

	get userId(): string | null {
		return this.session?.user.id ?? null;
	}

	/** Load the stored session once and follow later changes. */
	async init(): Promise<void> {
		if (this.ready) return;
		if (!supabaseConfigured) {
			this.ready = true;
			return;
		}
		const { data } = await supabase.auth.getSession();
		this.session = data.session;
		supabase.auth.onAuthStateChange((_event, session) => {
			this.session = session;
		});
		this.ready = true;
	}
}

export const auth = new SessionState();
