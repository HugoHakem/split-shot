import { activeGroup, setActiveGroup } from './active-group.js';
import type { Database, Tables } from './database.types.js';
import { isNotInGroup } from './format.js';
import { auth } from './session.svelte.js';
import { supabase } from './supabase.js';

export type Group = Tables<'groups'>;
export type Participant = Tables<'participants'>;
export type MyGroup = Database['public']['Functions']['get_my_groups']['Returns'][number];

/** Stores holding one group's data, emptied when the tab switches group. */
const onSwitch: (() => void)[] = [];
export function clearOnSwitch(clear: () => void): void {
	onSwitch.push(clear);
}

/**
 * Stores that can start loading as soon as the group is known (their requests
 * need only its id), alongside the group's own row and members.
 */
const onChosen: (() => void)[] = [];
export function loadOnChoose(start: () => void): void {
	onChosen.push(start);
}

/**
 * The caller's groups (a person can be in several, as in Spliit), and the one
 * this tab is looking at: its row and its members. Every database request names
 * that group (active-group.ts), so row-level security returns only its data.
 */
class GroupState {
	/** Every group the caller is in, for the switcher. */
	mine = $state<MyGroup[]>([]);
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

	/** Whether the group keeps a pot; without one, members pay each other back. */
	get hasPot(): boolean {
		return this.group?.has_pot ?? true;
	}

	/** Can spend pot money: its keeper, or the owner when nobody keeps it (as in the database). */
	get isTreasurer(): boolean {
		const me = this.me;
		if (!me || !this.group || !this.group.has_pot) return false;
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
			const { data: mine, error } = await supabase.rpc('get_my_groups');
			if (error) throw error;
			this.mine = mine;
			// Keep this tab's group if the caller is still in it; otherwise the one
			// they joined last.
			const kept = mine.find((g) => g.group_id === activeGroup());
			const latest = [...mine].sort((a, b) => b.joined_at.localeCompare(a.joined_at))[0];
			setActiveGroup((kept ?? latest)?.group_id ?? null);
			if (!activeGroup()) {
				this.group = null;
				this.participants = [];
				this.loadedFor = userId;
				return;
			}
			for (const start of onChosen) start();
			const [groups, participants] = await Promise.all([
				supabase.from('groups').select('*').maybeSingle(),
				supabase.from('participants').select('*').order('joined_at')
			]);
			if (groups.error) throw groups.error;
			if (participants.error) throw participants.error;
			this.group = groups.data;
			this.participants = groups.data ? participants.data : [];
			this.loadedFor = userId;
			// Opening the app counts as being around (a day, written once a day), so
			// an owner who has gone quiet can be replaced. Nothing to wait for, but
			// the request only goes out once something subscribes to it.
			if (groups.data) void supabase.rpc('mark_seen').then(() => {});
		} finally {
			this.loading = false;
		}
	}

	/** Look at another of the caller's groups (or one just created or joined). */
	async use(groupId: string): Promise<void> {
		if (groupId !== activeGroup()) {
			setActiveGroup(groupId);
			for (const clear of onSwitch) clear();
		}
		await this.load();
	}

	/**
	 * The caller left, was removed, or the group is gone (seen from another
	 * screen's request): forget it, so the app falls back to another of their
	 * groups or to the start, instead of showing "You are not in a group."
	 */
	lost(error: unknown): boolean {
		if (!isNotInGroup(error)) return false;
		setActiveGroup(null);
		this.clear();
		return true;
	}

	clear(): void {
		this.mine = [];
		this.group = null;
		this.participants = [];
		this.loadedFor = null;
	}
}

export const group = new GroupState();
