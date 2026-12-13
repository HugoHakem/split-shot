import type { Session } from '@supabase/supabase-js';
import { supabase, supabaseConfigured } from './supabase.js';

/** Reactive auth state shared by the whole app. */
class SessionState {
	session = $state<Session | null>(null);
	ready = $state(false);

	get userId(): string | null {
		return this.session?.user.id ?? null;
	}

	/** The confirmed email linked to the account, if any. */
	get email(): string | null {
		return this.session?.user.email || null;
	}

	/** An email change waiting for its confirmation code. */
	get pendingEmail(): string | null {
		return this.session?.user.new_email || null;
	}

	#init: Promise<void> | null = null;

	/** Load the stored session once and follow later changes. Safe to call again. */
	init(): Promise<void> {
		this.#init ??= this.#start();
		return this.#init;
	}

	async #start(): Promise<void> {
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
		// A stored session can outlive its account (deleted, or the server was reset).
		// Checked alongside loading the group rather than before it, so opening the
		// app waits for one round trip less; the account gone, the app falls back to
		// the start. Kept when the check fails only because we are offline.
		if (data.session) {
			void supabase.auth.getUser().then(async ({ error }) => {
				if (error && (error.status === 401 || error.status === 403 || error.status === 404)) {
					await supabase.auth.signOut({ scope: 'local' });
					this.session = null;
				}
			});
		}
	}

	/**
	 * Make sure there is an account, creating an anonymous one if needed.
	 * Joining through an invite link needs nothing more than this.
	 */
	async ensureSignedIn(): Promise<void> {
		await this.init();
		if (this.session) return;
		const { data, error } = await supabase.auth.signInAnonymously();
		if (error) throw error;
		this.session = data.session;
	}

	/** Email a 6-digit sign-in code to an existing account. */
	async sendSignInCode(email: string): Promise<void> {
		const { error } = await supabase.auth.signInWithOtp({
			email,
			options: { shouldCreateUser: false }
		});
		if (error) throw error;
	}

	async verifySignInCode(email: string, token: string): Promise<void> {
		const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
		if (error) throw error;
		this.session = data.session;
	}

	/** Add an email to the current (possibly anonymous) account; a code is sent to it. */
	async linkEmail(email: string): Promise<void> {
		const { error } = await supabase.auth.updateUser({ email });
		if (error) throw error;
		await this.refresh();
	}

	async verifyLinkCode(email: string, token: string): Promise<void> {
		const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email_change' });
		if (error) throw error;
		await this.refresh();
	}

	async signOut(): Promise<void> {
		await supabase.auth.signOut();
		this.session = null;
	}

	private async refresh(): Promise<void> {
		const { data } = await supabase.auth.refreshSession();
		if (data.session) this.session = data.session;
	}
}

export const auth = new SessionState();
