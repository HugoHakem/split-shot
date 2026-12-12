/**
 * The League's awards: their names, what each is for, and how a winner's
 * figure reads. The database decides the winners (internal.awards); the value
 * of each is described there.
 */

export const AWARD_KEYS = [
	'top_shot',
	'early_bird',
	'night_owl',
	'snooze_button',
	'double_trouble',
	'latte_lover',
	'back_to_back',
	'one_and_done',
	'coffee_deprived',
	'comeback_kid'
] as const;

export type AwardKey = (typeof AWARD_KEYS)[number];

export function isAwardKey(key: string): key is AwardKey {
	return (AWARD_KEYS as readonly string[]).includes(key);
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** 75 → "1:15", 640 → "10:40"; past midnight wraps round, 1470 → "0:30". */
export function clock(minutes: number): string {
	const m = Math.round(minutes) % 1440;
	return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

/** 90 → "2 minutes", 7200 → "2 hours", 100000 → "1 day". */
export function gap(seconds: number): string {
	const minutes = Math.round(seconds / 60);
	if (minutes < 60) return plural(minutes, 'minute');
	const hours = Math.round(seconds / 3600);
	if (hours < 24) return plural(hours, 'hour');
	return plural(Math.round(seconds / 86400), 'day');
}

export const AWARDS: Record<AwardKey, { title: string; text: (value: number) => string }> = {
	top_shot: { title: 'Top shot', text: (n) => `Most coffees: ${n}` },
	early_bird: {
		title: 'Early bird',
		text: (n) => `First coffee of the day ${n === 1 ? 'once' : `${n} times`}`
	},
	night_owl: { title: 'Night owl', text: (n) => `A coffee at ${clock(n)}` },
	snooze_button: {
		title: 'Snooze button',
		text: (n) => `First coffee around ${clock(n)}, on average`
	},
	double_trouble: { title: 'Double trouble', text: (n) => plural(n, 'double') },
	latte_lover: { title: 'Latte lover', text: (n) => plural(n, 'milk') },
	back_to_back: { title: 'Back-to-back', text: (n) => `Two coffees ${gap(n)} apart` },
	one_and_done: { title: 'One and done', text: (n) => `Just the one, ${plural(n, 'day')}` },
	coffee_deprived: {
		title: 'Coffee deprived',
		text: (n) => `Only ${plural(n, 'coffee')}. Someone get them a cup`
	},
	comeback_kid: {
		title: 'Comeback kid',
		text: (n) => `Back after ${plural(n, 'day')} without coffee`
	}
};
