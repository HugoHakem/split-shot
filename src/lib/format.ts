/** Up to two initials for an avatar: "Hugo Hakem" → "HH", "alice" → "A". */
export function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return '?';
	const first = parts[0][0];
	const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
	return (first + last).toUpperCase();
}

/** A readable message for an error from Supabase, the network or anywhere else. */
/** The database's answer when the caller is no longer a member of any group. */
export function isNotInGroup(error: unknown): boolean {
	return (
		!!error &&
		typeof error === 'object' &&
		'code' in error &&
		error.code === 'P0002' &&
		'message' in error &&
		error.message === 'You are not in a group.'
	);
}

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

/** "£12.50" for 1250 cents in GBP. Whole amounts drop the pence when `compact`. */
export function formatMoney(cents: number, currency: string, compact = false): string {
	const whole = compact && cents % 100 === 0;
	return new Intl.NumberFormat(undefined, {
		style: 'currency',
		currency,
		minimumFractionDigits: whole ? 0 : 2,
		maximumFractionDigits: whole ? 0 : 2
	}).format(cents / 100);
}

/** Cents from what someone typed as a price: "12", "12.5", "12,50", "£12.50". Null if invalid. */
export function parseMoney(input: string): number | null {
	const text = input
		.trim()
		.replace(/[^\d.,]/g, '')
		.replace(',', '.');
	if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
	const cents = Math.round(Number(text) * 100);
	return cents > 0 ? cents : null;
}

/** The PayPal.me username in what someone pasted: "alice", "@alice", "paypal.me/alice". */
export function paypalHandleFrom(input: string): string {
	const text = input.trim();
	const match = /paypal\.me\/([^/?#\s]+)/i.exec(text);
	return (match ? match[1] : text).replace(/^@/, '');
}

/** A PayPal.me link with the amount filled in, e.g. https://paypal.me/alice/10.50GBP */
export function paypalLink(handle: string, cents: number, currency: string): string {
	const amount = cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
	return `https://paypal.me/${encodeURIComponent(handle)}/${amount}${currency}`;
}

/** "3 coffees (4 shots)", or "3 coffees" when they are all singles; `short` drops the word. */
export function coffeesLabel(coffees: number, shots: number, short = false): string {
	const word = short ? '' : coffees === 1 ? ' coffee' : ' coffees';
	return shots === coffees ? `${coffees}${word}` : `${coffees}${word} (${shots} shots)`;
}

/**
 * Currencies a group can use: all with cents, as amounts are stored in
 * hundredths. The same list as internal.clean_currency in the database.
 */
export const CURRENCIES = [
	'GBP',
	'EUR',
	'USD',
	'CHF',
	'CAD',
	'AUD',
	'NZD',
	'SEK',
	'NOK',
	'DKK',
	'PLN',
	'CZK',
	'INR',
	'BRL',
	'MXN',
	'ZAR'
] as const;
export type Currency = (typeof CURRENCIES)[number];

/** "Pound sterling (£)", in the reader's language. */
export function currencyLabel(code: string): string {
	const name = new Intl.DisplayNames(undefined, { type: 'currency' }).of(code) ?? code;
	const symbol =
		new Intl.NumberFormat(undefined, {
			style: 'currency',
			currency: code,
			currencyDisplay: 'narrowSymbol'
		})
			.formatToParts(0)
			.find((p) => p.type === 'currency')?.value ?? code;
	return symbol === code ? `${name} (${code})` : `${name} (${symbol})`;
}

const EURO_REGIONS = new Set(
	'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ')
);
const REGION_CURRENCY: Record<string, Currency> = {
	GB: 'GBP',
	US: 'USD',
	CH: 'CHF',
	CA: 'CAD',
	AU: 'AUD',
	NZ: 'NZD',
	SE: 'SEK',
	NO: 'NOK',
	DK: 'DKK',
	PL: 'PLN',
	CZ: 'CZK',
	IN: 'INR',
	BR: 'BRL',
	MX: 'MXN',
	ZA: 'ZAR'
};

/** A best guess from the browser's region (en-GB → GBP, fr-FR → EUR); GBP otherwise. */
export function guessCurrency(languages: readonly string[] = navigator.languages): Currency {
	for (const tag of languages) {
		const region = new Intl.Locale(tag).maximize().region;
		if (!region) continue;
		if (EURO_REGIONS.has(region)) return 'EUR';
		if (region in REGION_CURRENCY) return REGION_CURRENCY[region];
	}
	return 'GBP';
}
