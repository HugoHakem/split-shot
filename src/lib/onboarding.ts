/**
 * First-run help, remembered per phone: the welcome step after starting or
 * joining a group (install to the home screen), and the hint on the cup until
 * the first coffee is logged.
 */
import { install } from './install.svelte.js';

export const WELCOMED = 'split-shot:welcomed';
export const TAPPED = 'split-shot:tapped';

/** After starting or joining a group: show the welcome step (once per phone, unless installed)? */
export function shouldWelcome(): boolean {
	const seen = typeof localStorage !== 'undefined' && localStorage.getItem(WELCOMED);
	return !seen && !install.installed;
}
