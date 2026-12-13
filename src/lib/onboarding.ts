/**
 * First-run help, remembered per phone: the welcome step after starting or
 * joining a group (install to the home screen).
 */
import { install } from './install.svelte.js';

export const WELCOMED = 'split-shot:welcomed';

/** After starting or joining a group: show the welcome step (once per phone, unless installed)? */
export function shouldWelcome(): boolean {
	const seen = typeof localStorage !== 'undefined' && localStorage.getItem(WELCOMED);
	return !seen && !install.installed;
}
