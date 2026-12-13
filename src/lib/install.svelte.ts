/**
 * Installing the app to the home screen. Android (Chrome) offers its own
 * prompt, which we keep to show at the right moment; iOS has none, so the app
 * explains Share → Add to Home Screen. Already installed: nothing to do.
 */
interface InstallPrompt extends Event {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

class Install {
	/** The browser's install prompt, when it offers one (Android, desktop Chrome). */
	prompt = $state<InstallPrompt | null>(null);
	installed = $state(false);

	constructor() {
		if (typeof window === 'undefined') return;
		this.installed =
			window.matchMedia('(display-mode: standalone)').matches ||
			// iOS Safari's own flag for a home-screen app.
			(navigator as Navigator & { standalone?: boolean }).standalone === true;
		window.addEventListener('beforeinstallprompt', (event) => {
			event.preventDefault();
			this.prompt = event as InstallPrompt;
		});
		window.addEventListener('appinstalled', () => {
			this.installed = true;
			this.prompt = null;
		});
	}

	/** iPhone or iPad, where installing goes through the Share menu. */
	get ios(): boolean {
		if (typeof navigator === 'undefined') return false;
		return (
			/iphone|ipad|ipod/i.test(navigator.userAgent) ||
			// iPadOS presents itself as a Mac with a touch screen.
			(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
		);
	}

	async install(): Promise<void> {
		if (!this.prompt) return;
		await this.prompt.prompt();
		const { outcome } = await this.prompt.userChoice;
		if (outcome === 'accepted') this.installed = true;
		this.prompt = null;
	}
}

export const install = new Install();
