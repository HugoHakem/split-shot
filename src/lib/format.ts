/** Up to two initials for an avatar: "Hugo Hakem" → "HH", "alice" → "A". */
export function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return '?';
	const first = parts[0][0];
	const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
	return (first + last).toUpperCase();
}

/** A readable message for an error from Supabase, the network or anywhere else. */
export function errorMessage(error: unknown): string {
	if (error instanceof TypeError && /fetch/i.test(error.message)) {
		return 'Could not reach the server. Check your connection and try again.';
	}
	if (error && typeof error === 'object' && 'message' in error) {
		const message = String(error.message).trim();
		if (message) return message;
	}
	return 'Something went wrong. Please try again.';
}

/** The invite code at the end of a pasted invite link, or the text itself. */
export function inviteCodeFrom(input: string): string {
	const text = input.trim();
	const match = /\/join\/([^/?#\s]+)/.exec(text);
	return match ? decodeURIComponent(match[1]) : text;
}
