/**
 * Light or dark. By default the app follows the phone. The toggle saves a choice
 * only while it differs from the phone: toggling back to the phone's theme, or
 * the phone switching to match, clears it, so "follow the phone" needs no option
 * of its own. A saved choice is applied before the page draws by a small script
 * in app.html (same storage key); CSS reads `data-theme` on <html> (layout.css).
 */

export type ThemeName = 'light' | 'dark';

const KEY = 'theme';

/** The browser and status-bar colour for each theme (--c-bg). */
const BAR = { dark: '#17100C', light: '#F7F0E7' } as const;

const browser = typeof window !== 'undefined';
const media = browser ? matchMedia('(prefers-color-scheme: dark)') : null;

function systemTheme(): ThemeName {
	return media?.matches === false ? 'light' : 'dark';
}

function readSaved(): ThemeName | null {
	try {
		const saved = localStorage.getItem(KEY);
		return saved === 'light' || saved === 'dark' ? saved : null;
	} catch {
		return null;
	}
}

function save(value: ThemeName | null) {
	try {
		if (value) localStorage.setItem(KEY, value);
		else localStorage.removeItem(KEY);
	} catch {
		// Private mode without storage: the choice lasts for this visit.
	}
}

function apply(saved: ThemeName | null) {
	const root = document.documentElement;
	if (saved) root.dataset.theme = saved;
	else delete root.dataset.theme;
	// Each theme-color tag answers one system scheme; a saved choice overrides both.
	for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
		meta.content = BAR[saved ?? (meta.media.includes('light') ? 'light' : 'dark')];
	}
}

class Theme {
	system = $state<ThemeName>(systemTheme());
	saved = $state<ThemeName | null>(browser ? readSaved() : null);

	/** The theme on screen. */
	current = $derived<ThemeName>(this.saved ?? this.system);
	/** True when no choice is saved: the app follows the phone. */
	followsSystem = $derived(this.saved === null);

	constructor() {
		// The phone may have switched to match the saved choice while the app was closed.
		if (browser && this.saved === this.system) this.#set(null);
		media?.addEventListener('change', () => {
			this.system = systemTheme();
			if (this.saved === this.system) this.#set(null);
		});
	}

	/**
	 * Switch to the other theme. With an origin (the toggle's centre), the new
	 * theme spreads from there as a circle where the browser supports view
	 * transitions and motion is welcome; otherwise it changes at once.
	 */
	toggle(origin?: { x: number; y: number }) {
		const next: ThemeName = this.current === 'dark' ? 'light' : 'dark';
		const value = next === this.system ? null : next;

		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (!origin || reduce || !document.startViewTransition) {
			this.#set(value);
			return;
		}

		const root = document.documentElement;
		root.classList.add('theme-switching');
		const transition = document.startViewTransition(() => this.#set(value));
		void transition.ready.then(() => {
			const radius = Math.hypot(
				Math.max(origin.x, innerWidth - origin.x),
				Math.max(origin.y, innerHeight - origin.y)
			);
			root.animate(
				{
					clipPath: [
						`circle(0px at ${origin.x}px ${origin.y}px)`,
						`circle(${radius}px at ${origin.x}px ${origin.y}px)`
					]
				},
				{
					duration: 560,
					easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
					pseudoElement: '::view-transition-new(root)'
				}
			);
		});
		void transition.finished.finally(() => root.classList.remove('theme-switching'));
	}

	#set(value: ThemeName | null) {
		this.saved = value;
		save(value);
		apply(value);
	}
}

export const theme = new Theme();

/** Toggle the theme, spreading the new one from the centre of `element`. */
export function toggleFrom(element: Element) {
	const box = element.getBoundingClientRect();
	theme.toggle({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
}
