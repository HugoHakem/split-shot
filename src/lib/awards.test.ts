import { describe, expect, it } from 'vitest';
import { AWARDS, AWARD_KEYS, clock, gap, isAwardKey } from './awards.js';

describe('awards', () => {
	it('has a title and a sentence for every award', () => {
		for (const key of AWARD_KEYS) {
			expect(AWARDS[key].title).not.toBe('');
			expect(AWARDS[key].text(1)).not.toBe('');
		}
	});

	it('recognises its keys', () => {
		expect(isAwardKey('early_bird')).toBe(true);
		expect(isAwardKey('generous')).toBe(false);
	});

	it('reads times of day and gaps', () => {
		expect(clock(540)).toBe('9:00');
		expect(clock(640)).toBe('10:40');
		expect(clock(1470)).toBe('0:30');
		expect(gap(90)).toBe('2 minutes');
		expect(gap(60)).toBe('1 minute');
		expect(gap(75600)).toBe('21 hours');
		expect(gap(100000)).toBe('1 day');
	});

	it('reads singular and plural', () => {
		expect(AWARDS.early_bird.text(1)).toBe('First coffee of the day once');
		expect(AWARDS.early_bird.text(3)).toBe('First coffee of the day 3 times');
		expect(AWARDS.coffee_deprived.text(1)).toBe('Only 1 coffee. Someone get them a cup');
	});
});
