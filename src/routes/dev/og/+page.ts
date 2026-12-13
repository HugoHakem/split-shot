import { error } from '@sveltejs/kit';

// The link preview image, drawn at its exact size: dev server only.
// `node scripts/og-image.js` saves it as static/og-image.png.
export function load() {
	if (!import.meta.env.DEV) error(404, 'Not found');
}
