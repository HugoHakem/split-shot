import { describe, expect, it } from 'vitest';
import { errorMessage, initials, inviteCodeFrom } from './format.js';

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
