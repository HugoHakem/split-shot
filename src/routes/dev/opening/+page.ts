import { error } from '@sveltejs/kit';

// A tool for working on the landing page's opening: dev server only.
export function load() {
	if (!import.meta.env.DEV) error(404, 'Not found');
}
