/**
 * Whether the browser thinks it is online. Logging, top-ups and every other
 * change need the database, so the app says so up front instead of letting a
 * tap fail. (Taps are not queued offline: money must never be guessed at.)
 */
class Connection {
	online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);

	constructor() {
		if (typeof window === 'undefined') return;
		window.addEventListener('online', () => (this.online = true));
		window.addEventListener('offline', () => (this.online = false));
	}
}

export const connection = new Connection();
