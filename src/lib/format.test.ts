import { describe, expect, it } from 'vitest';
import {
	coffeesLabel,
	errorMessage,
	formatMoney,
	guessCurrency,
	initials,
	inviteCodeFrom,
	parseMoney,
	paypalHandleFrom,
	paypalLink
} from './format.js';

describe('initials', () => {
	it('uses the first and last word', () => {
		expect(initials('Hugo Hakem')).toBe('HH');
		expect(initials('  ada   de la cruz ')).toBe('AC');
	});
	it('handles one word and empty names', () => {
		expect(initials('alice')).toBe('A');
		expect(initials('   ')).toBe('?');
	});
});

describe('errorMessage', () => {
	it('passes through database messages', () => {
		expect(errorMessage({ message: 'This invite link is not valid any more.' })).toBe(
			'This invite link is not valid any more.'
		);
	});
	it('explains network failures', () => {
		expect(errorMessage(new TypeError('Failed to fetch'))).toMatch(/reach the server/);
	});
	it('has a fallback', () => {
		expect(errorMessage(null)).toMatch(/went wrong/);
	});
});

describe('inviteCodeFrom', () => {
	it('extracts the code from a link', () => {
		expect(inviteCodeFrom('https://splitshot.app/join/abc123def0')).toBe('abc123def0');
		expect(inviteCodeFrom(' http://localhost:5173/join/xyz?ref=1 ')).toBe('xyz');
	});
	it('accepts a bare code', () => {
		expect(inviteCodeFrom(' abc123def0 ')).toBe('abc123def0');
	});
});

describe('formatMoney', () => {
	it('formats cents in the group currency', () => {
		expect(formatMoney(1250, 'GBP')).toMatch(/12\.50/);
		expect(formatMoney(1250, 'GBP')).toContain('£');
		expect(formatMoney(1000, 'EUR', true)).toMatch(/10/);
		expect(formatMoney(1000, 'EUR', true)).not.toMatch(/\.00/);
	});
});

describe('parseMoney', () => {
	it('reads common ways of typing a price', () => {
		expect(parseMoney('12')).toBe(1200);
		expect(parseMoney('12.5')).toBe(1250);
		expect(parseMoney('12,50')).toBe(1250);
		expect(parseMoney('£18.50')).toBe(1850);
		expect(parseMoney('0.1')).toBe(10);
	});
	it('rejects nonsense and zero', () => {
		expect(parseMoney('')).toBeNull();
		expect(parseMoney('abc')).toBeNull();
		expect(parseMoney('0')).toBeNull();
		expect(parseMoney('1.234')).toBeNull();
	});
});

describe('paypal', () => {
	it('finds the username in what people paste', () => {
		expect(paypalHandleFrom('alice')).toBe('alice');
		expect(paypalHandleFrom(' @alice ')).toBe('alice');
		expect(paypalHandleFrom('https://www.paypal.me/Alice.M/5')).toBe('Alice.M');
		expect(paypalHandleFrom('paypal.me/alice')).toBe('alice');
	});
	it('builds a link with the amount filled in', () => {
		expect(paypalLink('alice', 1000, 'GBP')).toBe('https://paypal.me/alice/10GBP');
		expect(paypalLink('alice', 1050, 'EUR')).toBe('https://paypal.me/alice/10.50EUR');
	});
});

describe('coffeesLabel', () => {
	it('adds shots in brackets only when there were doubles', () => {
		expect(coffeesLabel(3, 3)).toBe('3 coffees');
		expect(coffeesLabel(1, 2)).toBe('1 coffee (2 shots)');
		expect(coffeesLabel(2, 3, true)).toBe('2 (3 shots)');
	});
});

describe('guessCurrency', () => {
	it('follows the browser region', () => {
		expect(guessCurrency(['en-GB'])).toBe('GBP');
		expect(guessCurrency(['fr-FR'])).toBe('EUR');
		expect(guessCurrency(['de-CH'])).toBe('CHF');
		expect(guessCurrency(['en-US'])).toBe('USD');
	});
	it('fills in a likely region for a bare language', () => {
		expect(guessCurrency(['de'])).toBe('EUR');
	});
	it('skips regions it has no currency for, then falls back to pounds', () => {
		expect(guessCurrency(['ja-JP', 'es-ES'])).toBe('EUR');
		expect(guessCurrency(['ja-JP'])).toBe('GBP');
	});
});
