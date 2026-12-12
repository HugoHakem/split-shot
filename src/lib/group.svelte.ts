import type { Tables } from './database.types.js';
import { isNotInGroup } from './format.js';
import { auth } from './session.svelte.js';
import { supabase } from './supabase.js';

export type Group = Tables<'groups'>;
export type Participant = Tables<'participants'>;

/**
 * The caller's group and its members. Row-level security only returns the
 * group the signed-in user currently belongs to, so "no row" means "no group".
 */
class GroupState {
	group = $state<Group | null>(null);
	participants = $state<Participant[]>([]);
	/** The user id the data was loaded for; null until the first load. */
	loadedFor = $state<string | null>(null);
	loading = $state(false);

	get loaded(): boolean {
		return this.loadedFor !== null && this.loadedFor === auth.userId;
	}

	/** Active members, in the order they joined. */
	get members(): Participant[] {
		return this.participants.filter((p) => p.kind === 'member' && !p.left_at);
	}

	get me(): Participant | null {
		return this.members.find((p) => p.user_id === auth.userId) ?? null;
	}

	get isOwner(): boolean {
		return this.me?.role === 'owner';
	}

	/** Can spend pot money: the treasurer, or the owner when nobody runs the pot (as in the database). */
	get isTreasurer(): boolean {
		const me = this.me;
		if (!me || !this.group) return false;
		return this.group.treasurer_id ? me.id === this.group.treasurer_id : me.role === 'owner';
	}

	get treasurer(): Participant | null {
		return this.participants.find((p) => p.id === this.group?.treasurer_id) ?? null;
	}

	async load(): Promise<void> {
		const userId = auth.userId;
		if (!userId) {
			this.clear();
			return;
		}
		this.loading = true;
		try {
			const [groups, participants] = await Promise.all([
				supabase.from('groups').select('*').maybeSingle(),
				supabase.from('participants').select('*').order('joined_at')
			]);
			if (groups.error) throw groups.error;
			if (participants.error) throw participants.error;
			this.group = groups.data;
			this.participants = groups.data ? participants.data : [];
			this.loadedFor = userId;
		} finally {
			this.loading = false;
		}
	}

	/**
	 * The caller left, was removed, or the group is gone (seen from another
	 * screen's request): forget it, so the app layout sends them back to the start
	 * instead of showing the database's "You are not in a group."
	 */
	lost(error: unknown): boolean {
		if (!isNotInGroup(error)) return false;
		this.clear();
		return true;
	}

	clear(): void {
		this.group = null;
		this.participants = [];
		this.loadedFor = null;
	}
}

export const group = new GroupState();
