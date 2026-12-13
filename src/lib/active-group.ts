/**
 * Which of the caller's groups this tab is looking at. Every request to the
 * database names it in the `x-group-id` header (see supabase.ts), and the
 * database scopes reads and writes to it. Each tab keeps its own choice; the
 * last one is remembered on the device for the next visit.
 */
const KEY = 'split-shot:group';

let current: string | null = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);

export function activeGroup(): string | null {
	return current;
}

export function setActiveGroup(id: string | null): void {
	current = id;
	if (typeof localStorage === 'undefined') return;
	if (id) localStorage.setItem(KEY, id);
	else localStorage.removeItem(KEY);
}
